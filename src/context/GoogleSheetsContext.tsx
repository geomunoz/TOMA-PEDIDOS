import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { User } from 'firebase/auth';
import {
  subscribeFirebaseAuth,
  subscribeTokenState,
  googleSignIn,
  logout,
  getAccessToken,
  hasAccessToken,
  clearAccessToken,
} from '../services/googleAuth';
import {
  SheetConfig,
  getSavedSheetConfig,
  saveSheetConfig,
  upsertOrdersToSheet,
  upsertSingleOrderToSheet,
  cancelOrderInSheet,
  isNonOrderTabTitle,
  createBakerySpreadsheet,
  fetchClientesDirectory,
  fetchPedidosFromGoogleSheets,
  resolvePedidosTarget,
  matchClienteByIdNumber,
  ClientDirectoryRecord,
  GoogleApiError,
} from '../services/googleSheets';
import {
  isUserBootstrappedAdmin,
  loadSheetsTargetSetting,
  saveSheetsTargetSetting,
  markOrderSheetsSyncInFirestore,
} from '../services/firebaseDb';
import { Order } from '../types/order';
import { AlertTriangle, X, FileSpreadsheet } from 'lucide-react';

interface ConfirmActionState {
  title: string;
  description: string;
  targetDetail: string;
  confirmLabel: string;
  onConfirm: () => Promise<void>;
}

interface GoogleSheetsContextValue {
  user: User | null;
  isAuthReady: boolean;
  isFirestoreConnected: boolean;
  isAdminGoogleUser: boolean;
  hasSheetsAccess: boolean;
  needsAuth: boolean;
  isLoggingIn: boolean;
  authError: string | null;
  sheetConfig: SheetConfig | null;
  isSyncing: boolean;
  syncStatusMessage: string | null;
  syncError: string | null;
  handleLogin: () => Promise<boolean>;
  handleLogout: () => Promise<void>;
  updateSheetConfig: (config: SheetConfig | null) => void;
  requestCreateSpreadsheet: (
    title: string,
    orders: Order[],
    onSuccess?: (config: SheetConfig) => void
  ) => void;
  requestSyncAllOrders: (orders: Order[], onSuccess?: () => void) => void;
  syncMasterOrdersToSheets: (orders: Order[]) => Promise<boolean>;
  autoMirrorOrderToSheets: (order: Order) => Promise<boolean>;
  requestAppendOrder: (order: Order, onSuccess?: () => void) => void;
  cancelOrderInTargetSheet: (params: {
    spreadsheetId?: string;
    spreadsheetTitle?: string;
    sheetTitle?: string;
    order: Order;
    reason: string;
    cancelledBy: string;
    cancelledAt: string;
  }) => Promise<boolean>;
  requestCustomConfirmation: (action: ConfirmActionState) => void;
  handleApiError: (err: unknown) => string;
  clearMessages: () => void;
  clientesDirectory: ClientDirectoryRecord[];
  clientesLoaded: boolean;
  isLoadingClientes: boolean;
  clientesError: string | null;
  clientesSourceLabel: string | null;
  loadClientesDirectory: (force?: boolean) => Promise<ClientDirectoryRecord[]>;
  findClienteByIdNumber: (idNumber: string) => ClientDirectoryRecord | null;
  pedidosFromSheets: Order[];
  pedidosLoaded: boolean;
  isLoadingPedidos: boolean;
  pedidosError: string | null;
  pedidosSourceLabel: string | null;
  loadPedidosFromSheets: (force?: boolean) => Promise<Order[]>;
}

const GoogleSheetsContext = createContext<GoogleSheetsContextValue | null>(null);

export const useGoogleSheets = (): GoogleSheetsContextValue => {
  const ctx = useContext(GoogleSheetsContext);
  if (!ctx) {
    throw new Error('useGoogleSheets debe usarse dentro de GoogleSheetsProvider');
  }
  return ctx;
};

export const GoogleSheetsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [isAuthReady, setIsAuthReady] = useState<boolean>(false);
  const [hasSheetsAccess, setHasSheetsAccess] = useState<boolean>(() => hasAccessToken());
  const [isLoggingIn, setIsLoggingIn] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [sheetConfig, setSheetConfig] = useState<SheetConfig | null>(() => getSavedSheetConfig());

  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [syncStatusMessage, setSyncStatusMessage] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [confirmState, setConfirmState] = useState<ConfirmActionState | null>(null);

  const [clientesDirectory, setClientesDirectory] = useState<ClientDirectoryRecord[]>([]);
  const [clientesLoaded, setClientesLoaded] = useState<boolean>(false);
  const [isLoadingClientes, setIsLoadingClientes] = useState<boolean>(false);
  const [clientesError, setClientesError] = useState<string | null>(null);
  const [clientesSourceLabel, setClientesSourceLabel] = useState<string | null>(null);

  const [pedidosFromSheets, setPedidosFromSheets] = useState<Order[]>([]);
  const [pedidosLoaded, setPedidosLoaded] = useState<boolean>(false);
  const [isLoadingPedidos, setIsLoadingPedidos] = useState<boolean>(false);
  const [pedidosError, setPedidosError] = useState<string | null>(null);
  const [pedidosSourceLabel, setPedidosSourceLabel] = useState<string | null>(null);

  const isFirestoreConnected = Boolean(user && user.emailVerified);
  const isAdminGoogleUser = isUserBootstrappedAdmin(user);
  const needsAuth = !hasSheetsAccess;

  useEffect(() => {
    const unsubAuth = subscribeFirebaseAuth((authUser, hasTok) => {
      setUser(authUser);
      setHasSheetsAccess(hasTok);
      setIsAuthReady(true);
      setAuthError(null);
    });
    const unsubToken = subscribeTokenState((hasTok) => {
      setHasSheetsAccess(hasTok);
    });
    return () => {
      unsubAuth();
      unsubToken();
    };
  }, []);

  // Load shared sheet target config from Firestore when admin connects
  useEffect(() => {
    if (!isAdminGoogleUser) return;
    let active = true;
    loadSheetsTargetSetting().then((remoteCfg) => {
      if (!active || !remoteCfg) return;
      setSheetConfig((prev) => {
        if (
          prev &&
          prev.spreadsheetId === remoteCfg.spreadsheetId &&
          prev.sheetTitle === remoteCfg.sheetTitle
        ) {
          return prev;
        }
        saveSheetConfig(remoteCfg);
        return remoteCfg;
      });
    });
    return () => {
      active = false;
    };
  }, [isAdminGoogleUser]);

  const updateSheetConfig = useCallback(
    (config: SheetConfig | null) => {
      setSheetConfig(config);
      saveSheetConfig(config);
      if (config && user && isUserBootstrappedAdmin(user)) {
        saveSheetsTargetSetting(config, user).catch(() => {
          // Non-blocking remote settings mirror
        });
      }
    },
    [user]
  );

  // Auto-resolve "Base de Datos Pedidos -> Pedidos" as soon as Google Sheets access is active
  useEffect(() => {
    if (!hasSheetsAccess || sheetConfig) return;
    let active = true;
    getAccessToken().then(async (token) => {
      if (!active || !token) return;
      try {
        const resolved = await resolvePedidosTarget(token, null);
        if (active) updateSheetConfig(resolved);
      } catch {
        // User may pick/create a sheet manually in the panel
      }
    });
    return () => {
      active = false;
    };
  }, [hasSheetsAccess, sheetConfig, updateSheetConfig]);

  const clearMessages = useCallback(() => {
    setSyncStatusMessage(null);
    setSyncError(null);
    setAuthError(null);
  }, []);

  const handleApiError = useCallback((err: unknown): string => {
    if (err instanceof GoogleApiError && err.status === 401) {
      clearAccessToken();
      return 'Tu sesión de Google Sheets expiró. Vuelve a conectar tu cuenta Google para continuar sincronizando.';
    }
    if (err instanceof Error) {
      return err.message;
    }
    return 'Ocurrió un error al comunicarse con Google Sheets.';
  }, []);

  const handleLogin = useCallback(async (): Promise<boolean> => {
    setIsLoggingIn(true);
    setAuthError(null);
    try {
      const result = await googleSignIn();
      if (result) {
        setUser(result.user);
        setHasSheetsAccess(true);
        setIsAuthReady(true);
        return true;
      }
      return false;
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : 'No se pudo completar el inicio de sesión con Google.';
      setAuthError(msg);
      return false;
    } finally {
      setIsLoggingIn(false);
    }
  }, []);

  const handleLogout = useCallback(async () => {
    await logout();
    setUser(null);
    setHasSheetsAccess(false);
    setSyncStatusMessage(null);
    setSyncError(null);
    setClientesDirectory([]);
    setClientesLoaded(false);
    setClientesError(null);
    setClientesSourceLabel(null);
    setPedidosFromSheets([]);
    setPedidosLoaded(false);
    setPedidosError(null);
    setPedidosSourceLabel(null);
  }, []);

  const loadClientesDirectory = useCallback(
    async (force = false): Promise<ClientDirectoryRecord[]> => {
      if (clientesLoaded && !force) {
        return clientesDirectory;
      }
      const token = await getAccessToken();
      if (!token) {
        return [];
      }
      setIsLoadingClientes(true);
      setClientesError(null);
      try {
        const result = await fetchClientesDirectory(token, sheetConfig?.spreadsheetId);
        setClientesDirectory(result.clients);
        setClientesLoaded(true);
        setClientesSourceLabel(`${result.spreadsheetTitle} · ${result.sheetTitle}`);
        return result.clients;
      } catch (err: unknown) {
        const msg = handleApiError(err);
        setClientesError(msg);
        return [];
      } finally {
        setIsLoadingClientes(false);
      }
    },
    [clientesLoaded, clientesDirectory, sheetConfig?.spreadsheetId, handleApiError]
  );

  useEffect(() => {
    if (hasSheetsAccess && !clientesLoaded && !isLoadingClientes && !clientesError) {
      loadClientesDirectory();
    }
  }, [hasSheetsAccess, clientesLoaded, isLoadingClientes, clientesError, loadClientesDirectory]);

  const findClienteByIdNumber = useCallback(
    (idNumber: string): ClientDirectoryRecord | null => {
      return matchClienteByIdNumber(clientesDirectory, idNumber);
    },
    [clientesDirectory]
  );

  const loadPedidosFromSheets = useCallback(
    async (force = false): Promise<Order[]> => {
      if (pedidosLoaded && !force) {
        return pedidosFromSheets;
      }
      const token = await getAccessToken();
      if (!token) {
        return [];
      }
      setIsLoadingPedidos(true);
      setPedidosError(null);
      try {
        const result = await fetchPedidosFromGoogleSheets(token, sheetConfig);
        setPedidosFromSheets(result.orders);
        setPedidosLoaded(true);
        setPedidosSourceLabel(`${result.config.spreadsheetTitle} · ${result.config.sheetTitle}`);
        if (
          !sheetConfig ||
          sheetConfig.spreadsheetId !== result.config.spreadsheetId ||
          sheetConfig.sheetTitle !== result.config.sheetTitle
        ) {
          updateSheetConfig(result.config);
        }
        return result.orders;
      } catch (err: unknown) {
        const msg = handleApiError(err);
        setPedidosError(msg);
        return [];
      } finally {
        setIsLoadingPedidos(false);
      }
    },
    [pedidosLoaded, pedidosFromSheets, sheetConfig, updateSheetConfig, handleApiError]
  );

  const requestCustomConfirmation = useCallback((action: ConfirmActionState) => {
    setConfirmState(action);
  }, []);

  const autoMirrorOrderToSheets = useCallback(
    async (order: Order): Promise<boolean> => {
      const token = await getAccessToken();
      if (!token) {
        return false;
      }

      try {
        const target =
          sheetConfig && !isNonOrderTabTitle(sheetConfig.sheetTitle)
            ? sheetConfig
            : await resolvePedidosTarget(token, sheetConfig);

        if (
          !sheetConfig ||
          sheetConfig.spreadsheetId !== target.spreadsheetId ||
          sheetConfig.sheetTitle !== target.sheetTitle
        ) {
          updateSheetConfig(target);
        }

        await upsertSingleOrderToSheet(token, target.spreadsheetId, target.sheetTitle, order);
        setPedidosLoaded(false);

        if (isFirestoreConnected && order.id) {
          await markOrderSheetsSyncInFirestore(order.id, true).catch(() => {});
        }
        return true;
      } catch (err: unknown) {
        const msg = handleApiError(err);
        if (isFirestoreConnected && order.id) {
          await markOrderSheetsSyncInFirestore(order.id, false, msg).catch(() => {});
        }
        return false;
      }
    },
    [sheetConfig, updateSheetConfig, isFirestoreConnected, handleApiError]
  );

  const syncMasterOrdersToSheets = useCallback(
    async (orders: Order[]): Promise<boolean> => {
      setIsSyncing(true);
      setSyncError(null);
      setSyncStatusMessage(null);
      try {
        const token = await getAccessToken();
        if (!token) {
          throw new Error('Primero conecta tu cuenta Google para sincronizar con Sheets.');
        }

        const target =
          sheetConfig && !isNonOrderTabTitle(sheetConfig.sheetTitle)
            ? sheetConfig
            : await resolvePedidosTarget(token, sheetConfig);

        if (
          !sheetConfig ||
          sheetConfig.spreadsheetId !== target.spreadsheetId ||
          sheetConfig.sheetTitle !== target.sheetTitle
        ) {
          updateSheetConfig(target);
        }

        const res = await upsertOrdersToSheet(
          token,
          target.spreadsheetId,
          target.sheetTitle,
          orders
        );
        setPedidosLoaded(false);

        if (isFirestoreConnected) {
          await Promise.all(
            orders
              .filter((o) => !o.sheetsSynced)
              .map((o) => markOrderSheetsSyncInFirestore(o.id, true).catch(() => {}))
          );
        }

        setSyncStatusMessage(
          `Respaldo completado en "${target.spreadsheetTitle}" (${target.sheetTitle}): ${res.addedCount} nuevo(s), ${res.updatedCount} actualizado(s), ${res.unchangedCount} al día. No se borró ni duplicó ningún pedido.`
        );
        return true;
      } catch (err: unknown) {
        setSyncError(handleApiError(err));
        return false;
      } finally {
        setIsSyncing(false);
      }
    },
    [sheetConfig, updateSheetConfig, isFirestoreConnected, handleApiError]
  );

  const requestCreateSpreadsheet = useCallback(
    (title: string, orders: Order[], onSuccess?: (config: SheetConfig) => void) => {
      setConfirmState({
        title: 'Crear nueva hoja de cálculo en Google Sheets',
        description: `Se creará una nueva hoja llamada "${title}" en tu cuenta de Google Drive y se cargarán ${orders.length} pedido(s) de la base de datos en la pestaña "Pedidos".`,
        targetDetail: `Nuevo archivo: ${title} (${orders.length} pedido(s))`,
        confirmLabel: 'Confirmar y Crear Hoja',
        onConfirm: async () => {
          const token = await getAccessToken();
          if (!token) {
            throw new Error('Debes conectar tu cuenta de Google primero.');
          }
          const meta = await createBakerySpreadsheet(token, title, orders);
          const newConfig: SheetConfig = {
            spreadsheetId: meta.spreadsheetId,
            spreadsheetTitle: meta.title,
            spreadsheetUrl: meta.spreadsheetUrl,
            sheetTitle: meta.sheets[0]?.title || 'Pedidos',
          };
          updateSheetConfig(newConfig);
          if (isFirestoreConnected) {
            await Promise.all(
              orders.map((o) => markOrderSheetsSyncInFirestore(o.id, true).catch(() => {}))
            );
          }
          setSyncStatusMessage(
            `Hoja "${newConfig.spreadsheetTitle}" creada y respaldada con ${orders.length} pedido(s).`
          );
          if (onSuccess) onSuccess(newConfig);
        },
      });
    },
    [updateSheetConfig, isFirestoreConnected]
  );

  const requestSyncAllOrders = useCallback(
    (orders: Order[], onSuccess?: () => void) => {
      syncMasterOrdersToSheets(orders).then((ok) => {
        if (ok && onSuccess) onSuccess();
      });
    },
    [syncMasterOrdersToSheets]
  );

  const requestAppendOrder = useCallback(
    (order: Order, onSuccess?: () => void) => {
      setIsSyncing(true);
      setSyncError(null);
      autoMirrorOrderToSheets(order)
        .then((ok) => {
          if (ok) {
            setSyncStatusMessage(
              `Nota Nº ${order.orderNumber} respaldada en Google Sheets.`
            );
            if (onSuccess) onSuccess();
          } else {
            setSyncError('No se pudo respaldar en Google Sheets. Verifica tu conexión Google.');
          }
        })
        .finally(() => setIsSyncing(false));
    },
    [autoMirrorOrderToSheets]
  );

  const cancelOrderInTargetSheet = useCallback(
    async (params: {
      spreadsheetId?: string;
      spreadsheetTitle?: string;
      sheetTitle?: string;
      order: Order;
      reason: string;
      cancelledBy: string;
      cancelledAt: string;
    }): Promise<boolean> => {
      const targetSpreadsheetId = params.spreadsheetId || sheetConfig?.spreadsheetId;
      const targetSpreadsheetTitle =
        params.spreadsheetTitle || sheetConfig?.spreadsheetTitle || 'Base de Datos Pedidos';
      const targetSheetTitle = params.sheetTitle || sheetConfig?.sheetTitle || 'Pedidos';

      if (isNonOrderTabTitle(targetSheetTitle)) {
        setSyncError(
          `La pestaña "${targetSheetTitle}" no es una pestaña de pedidos. Selecciona la pestaña "Pedidos" antes de anular.`
        );
        return false;
      }

      setIsSyncing(true);
      setSyncError(null);
      setSyncStatusMessage(null);
      try {
        const token = await getAccessToken();
        if (!token) {
          throw new Error('Debes conectar tu cuenta de Google primero para actualizar Google Sheets.');
        }

        const resolved = targetSpreadsheetId
          ? {
              spreadsheetId: targetSpreadsheetId,
              spreadsheetTitle: targetSpreadsheetTitle,
              spreadsheetUrl:
                sheetConfig?.spreadsheetUrl ||
                `https://docs.google.com/spreadsheets/d/${targetSpreadsheetId}/edit`,
              sheetTitle: targetSheetTitle,
            }
          : await resolvePedidosTarget(token, sheetConfig);

        await cancelOrderInSheet(token, resolved.spreadsheetId, resolved.sheetTitle, {
          order: params.order,
          reason: params.reason,
          cancelledBy: params.cancelledBy,
          cancelledAt: params.cancelledAt,
        });

        setPedidosLoaded(false);
        const vendedorInfo = params.order.vendedor
          ? ` (Registrado por: ${params.order.vendedor})`
          : '';
        setSyncStatusMessage(
          `Pedido Nº ${params.order.orderNumber} marcado como ANULADO en la base de datos y en "${resolved.spreadsheetTitle}"${vendedorInfo}.`
        );
        return true;
      } catch (err: unknown) {
        setSyncError(handleApiError(err));
        return false;
      } finally {
        setIsSyncing(false);
      }
    },
    [sheetConfig, handleApiError]
  );

  const executeConfirmedAction = async () => {
    if (!confirmState) return;
    setIsSyncing(true);
    setSyncError(null);
    setSyncStatusMessage(null);
    try {
      await confirmState.onConfirm();
      setConfirmState(null);
    } catch (err: unknown) {
      setSyncError(handleApiError(err));
      setConfirmState(null);
    } finally {
      setIsSyncing(false);
    }
  };

  return (
    <GoogleSheetsContext.Provider
      value={{
        user,
        isAuthReady,
        isFirestoreConnected,
        isAdminGoogleUser,
        hasSheetsAccess,
        needsAuth,
        isLoggingIn,
        authError,
        sheetConfig,
        isSyncing,
        syncStatusMessage,
        syncError,
        handleLogin,
        handleLogout,
        updateSheetConfig,
        requestCreateSpreadsheet,
        requestSyncAllOrders,
        syncMasterOrdersToSheets,
        autoMirrorOrderToSheets,
        requestAppendOrder,
        cancelOrderInTargetSheet,
        requestCustomConfirmation,
        handleApiError,
        clearMessages,
        clientesDirectory,
        clientesLoaded,
        isLoadingClientes,
        clientesError,
        clientesSourceLabel,
        loadClientesDirectory,
        findClienteByIdNumber,
        pedidosFromSheets,
        pedidosLoaded,
        isLoadingPedidos,
        pedidosError,
        pedidosSourceLabel,
        loadPedidosFromSheets,
      }}
    >
      {children}

      {confirmState && (
        <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-[#1a1826]/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white/95 backdrop-blur-lg rounded-t-3xl sm:rounded-2xl max-w-md w-full border border-[#cfcbe0] shadow-2xl p-5 sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto pb-safe">
            <div className="flex items-start justify-between gap-3 border-b border-[#e7e5f2] pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#fef7ec] border border-[#f3dfc1] text-[#9a5b13] flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <h3 className="font-serif-title text-lg font-bold text-[#1a1826] leading-snug">
                  {confirmState.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => !isSyncing && setConfirmState(null)}
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-[#3e3a52] hover:text-[#1a1826] hover:bg-[#e7e5f2] transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs sm:text-sm text-[#3e3a52] leading-relaxed">
              {confirmState.description}
            </p>

            <div className="p-3 bg-[#f7f6fc] rounded-xl border border-[#cfcbe0] flex items-center gap-2.5 text-xs text-[#1a1826]">
              <FileSpreadsheet className="w-4 h-4 text-[#186053] shrink-0" />
              <span className="font-medium break-all">{confirmState.targetDetail}</span>
            </div>

            <div className="grid grid-cols-2 sm:flex sm:items-center sm:justify-end gap-2.5 pt-2 border-t border-[#e7e5f2]">
              <button
                type="button"
                disabled={isSyncing}
                onClick={() => setConfirmState(null)}
                className="min-h-[44px] px-4 py-2 text-xs font-semibold text-[#1a1826] bg-[#f7f6fc] hover:bg-[#eeecf7] border border-[#cfcbe0] rounded-xl transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={isSyncing}
                onClick={executeConfirmedAction}
                className="min-h-[44px] px-4 py-2 text-xs font-bold text-white bg-[#186053] hover:bg-[#124b40] rounded-xl transition-colors cursor-pointer disabled:opacity-50"
              >
                {isSyncing ? 'Procesando...' : confirmState.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </GoogleSheetsContext.Provider>
  );
};
