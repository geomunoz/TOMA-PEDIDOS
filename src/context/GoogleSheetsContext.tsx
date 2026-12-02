import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { User } from 'firebase/auth';
import {
  initAuth,
  googleSignIn,
  logout,
  getAccessToken,
  clearAccessToken,
} from '../services/googleAuth';
import {
  SheetConfig,
  getSavedSheetConfig,
  saveSheetConfig,
  syncAllOrdersToSheet,
  appendOrderToSheet,
  createBakerySpreadsheet,
  fetchClientesDirectory,
  fetchPedidosFromGoogleSheets,
  resolvePedidosTarget,
  matchClienteByIdNumber,
  ClientDirectoryRecord,
  GoogleApiError,
} from '../services/googleSheets';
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
  requestAppendOrder: (order: Order, onSuccess?: () => void) => void;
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
  const [needsAuth, setNeedsAuth] = useState<boolean>(true);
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

  useEffect(() => {
    const unsubscribe = initAuth(
      (authUser) => {
        setUser(authUser);
        setNeedsAuth(false);
        setAuthError(null);
      },
      () => {
        setNeedsAuth(true);
      }
    );
    return () => unsubscribe();
  }, []);

  const clearMessages = useCallback(() => {
    setSyncStatusMessage(null);
    setSyncError(null);
    setAuthError(null);
  }, []);

  const handleApiError = useCallback((err: unknown): string => {
    if (err instanceof GoogleApiError && err.status === 401) {
      clearAccessToken();
      setNeedsAuth(true);
      return 'Tu sesión de Google expiró. Por favor vuelve a iniciar sesión con Google.';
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
        setNeedsAuth(false);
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
    setNeedsAuth(true);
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
    if (!needsAuth && !clientesLoaded && !isLoadingClientes && !clientesError) {
      loadClientesDirectory();
    }
  }, [needsAuth, clientesLoaded, isLoadingClientes, clientesError, loadClientesDirectory]);

  const findClienteByIdNumber = useCallback(
    (idNumber: string): ClientDirectoryRecord | null => {
      return matchClienteByIdNumber(clientesDirectory, idNumber);
    },
    [clientesDirectory]
  );

  const updateSheetConfig = useCallback((config: SheetConfig | null) => {
    setSheetConfig(config);
    saveSheetConfig(config);
  }, []);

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

  const requestCreateSpreadsheet = useCallback(
    (title: string, orders: Order[], onSuccess?: (config: SheetConfig) => void) => {
      setConfirmState({
        title: 'Crear nueva hoja de cálculo en Google Sheets',
        description: `Se creará una nueva hoja llamada "${title}" en tu cuenta de Google Drive y se cargarán ${orders.length} pedido(s) actual(es) en la pestaña "Pedidos".`,
        targetDetail: `Nuevo archivo: ${title} (${orders.length} pedido(s))`,
        confirmLabel: 'Confirmar y Crear Hoja',
        onConfirm: async () => {
          const token = await getAccessToken();
          if (!token) {
            setNeedsAuth(true);
            throw new Error('Debes iniciar sesión con Google primero.');
          }
          const meta = await createBakerySpreadsheet(token, title, orders);
          const newConfig: SheetConfig = {
            spreadsheetId: meta.spreadsheetId,
            spreadsheetTitle: meta.title,
            spreadsheetUrl: meta.spreadsheetUrl,
            sheetTitle: meta.sheets[0]?.title || 'Pedidos',
          };
          updateSheetConfig(newConfig);
          setSyncStatusMessage(
            `Hoja "${newConfig.spreadsheetTitle}" creada y sincronizada con ${orders.length} pedido(s).`
          );
          if (onSuccess) onSuccess(newConfig);
        },
      });
    },
    [updateSheetConfig]
  );

  const requestSyncAllOrders = useCallback(
    (orders: Order[], onSuccess?: () => void) => {
      if (!sheetConfig) {
        setSyncError('Primero selecciona o crea una hoja de Google Sheets en la pestaña Google Sheets.');
        return;
      }

      setConfirmState({
        title: 'Actualizar hoja de cálculo en Google Sheets',
        description: `Esta acción reemplazará el contenido actual de la pestaña "${sheetConfig.sheetTitle}" con los ${orders.length} pedido(s) registrados en La Viña Dulce.`,
        targetDetail: `${sheetConfig.spreadsheetTitle} · Pestaña: ${sheetConfig.sheetTitle}`,
        confirmLabel: 'Confirmar y Actualizar Hoja',
        onConfirm: async () => {
          const token = await getAccessToken();
          if (!token) {
            setNeedsAuth(true);
            throw new Error('Debes iniciar sesión con Google primero.');
          }
          await syncAllOrdersToSheet(
            token,
            sheetConfig.spreadsheetId,
            sheetConfig.sheetTitle,
            orders
          );
          setSyncStatusMessage(
            `Se actualizaron ${orders.length} pedido(s) en "${sheetConfig.spreadsheetTitle}" (${sheetConfig.sheetTitle}).`
          );
          if (onSuccess) onSuccess();
        },
      });
    },
    [sheetConfig]
  );

  const requestAppendOrder = useCallback(
    (order: Order, onSuccess?: () => void) => {
      const targetDesc = sheetConfig
        ? `${sheetConfig.spreadsheetTitle} · Pestaña: ${sheetConfig.sheetTitle}`
        : 'Base de Datos Pedidos · Pestaña: Pedidos';
      const tabLabel = sheetConfig?.sheetTitle || 'Pedidos';

      setConfirmState({
        title: 'Agregar Nota de Pedido a Google Sheets',
        description: `Se añadirá una nueva fila con la Nota de Pedido Nº ${order.orderNumber} (${order.customer.name}) al final de la pestaña "${tabLabel}".`,
        targetDetail: targetDesc,
        confirmLabel: 'Confirmar y Enviar Pedido',
        onConfirm: async () => {
          const token = await getAccessToken();
          if (!token) {
            setNeedsAuth(true);
            throw new Error('Debes iniciar sesión con Google primero.');
          }
          const resolved = await resolvePedidosTarget(token, sheetConfig);
          if (!sheetConfig) {
            updateSheetConfig(resolved);
          }
          await appendOrderToSheet(
            token,
            resolved.spreadsheetId,
            resolved.sheetTitle,
            order
          );
          setPedidosLoaded(false);
          setSyncStatusMessage(
            `Nota Nº ${order.orderNumber} agregada a "${resolved.spreadsheetTitle}" (${resolved.sheetTitle}).`
          );
          if (onSuccess) onSuccess();
        },
      });
    },
    [sheetConfig, updateSheetConfig]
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
        requestAppendOrder,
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

      {/* Mandatory Explicit User Confirmation Modal for Workspace Mutations */}
      {confirmState && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-[#1f1e1c]/55 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-md w-full border border-[#e3e0d8] shadow-2xl p-6 space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-[#ece9e2] pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#fef7ec] border border-[#f3dfc1] text-[#9a5b13] flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <h3 className="font-serif-title text-lg font-bold text-[#1f1e1c] leading-snug">
                  {confirmState.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => !isSyncing && setConfirmState(null)}
                className="p-1 rounded-lg text-[#78716c] hover:text-[#1f1e1c] hover:bg-[#ece9e2] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-[#44403c] leading-relaxed">
              {confirmState.description}
            </p>

            <div className="p-3 bg-[#faf8f5] rounded-xl border border-[#e3e0d8] flex items-center gap-2.5 text-xs text-[#1f1e1c]">
              <FileSpreadsheet className="w-4 h-4 text-[#3a6b5c] shrink-0" />
              <span className="font-medium break-all">{confirmState.targetDetail}</span>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#ece9e2]">
              <button
                type="button"
                disabled={isSyncing}
                onClick={() => setConfirmState(null)}
                className="px-4 py-2 text-xs font-semibold text-[#44403c] bg-[#faf8f5] hover:bg-[#f1eee8] border border-[#d6d1c7] rounded-xl transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={isSyncing}
                onClick={executeConfirmedAction}
                className="px-4 py-2 text-xs font-bold text-white bg-[#3a6b5c] hover:bg-[#2d5649] rounded-xl transition-colors cursor-pointer disabled:opacity-50"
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
