import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Order } from '../types/order';
import { STATUS_LABELS } from '../data/constants';
import { useGoogleSheets } from '../context/GoogleSheetsContext';
import { GoogleSignInButton } from './GoogleSignInButton';
import { SalesAnalyticsPanel } from './SalesAnalyticsPanel';
import { getAccessToken } from '../services/googleAuth';
import {
  DriveSpreadsheetItem,
  SpreadsheetMetadata,
  listUserSpreadsheets,
  getSpreadsheetMetadata,
  readSheetValues,
  parseOrdersFromSheetRows,
  extractSpreadsheetId,
  isNonOrderTabTitle,
} from '../services/googleSheets';
import {
  FileSpreadsheet,
  RefreshCw,
  Plus,
  ExternalLink,
  UploadCloud,
  DownloadCloud,
  LogOut,
  CheckCircle2,
  AlertCircle,
  Search,
  Table2,
  FolderOpen,
  Ban,
  BarChart3,
  X,
  UserCheck,
  Calendar,
  Database,
  Trash2,
  ChevronDown,
  ChevronUp,
  ShieldCheck,
  Pencil,
} from 'lucide-react';

interface GoogleSheetsPanelProps {
  orders: Order[];
  onImportOrders: (imported: Order[]) => Promise<void> | void;
  onEditOrder?: (order: Order) => void;
  onCancelOrder?: (
    order: Order,
    reason: string,
    cancelledBy: string,
    cancelledAt: string
  ) => Promise<void> | void;
  onResetDatabase?: () => Promise<number>;
  currentUserName?: string;
}

function toLocalDateStr(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatShortDate(dateStr: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
  const [, m, d] = dateStr.split('-');
  return `${d}/${m}`;
}

const CANCEL_REASON_PRESETS = [
  'Cliente solicitó cancelación del pedido',
  'Error de digitación / duplicado',
  'Cambio de fecha u hora no disponible',
  'Falta de confirmación de anticipo',
];

export const GoogleSheetsPanel: React.FC<GoogleSheetsPanelProps> = ({
  orders,
  onImportOrders,
  onEditOrder,
  onCancelOrder,
  onResetDatabase,
  currentUserName,
}) => {
  const {
    user,
    isFirestoreConnected,
    hasSheetsAccess,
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
    syncMasterOrdersToSheets,
    requestCustomConfirmation,
    handleApiError,
    clearMessages,
  } = useGoogleSheets();

  const [driveFiles, setDriveFiles] = useState<DriveSpreadsheetItem[]>([]);
  const [driveSearch, setDriveSearch] = useState<string>('');
  const [isLoadingFiles, setIsLoadingFiles] = useState<boolean>(false);

  const [manualIdInput, setManualIdInput] = useState<string>('');
  const [newSheetTitle, setNewSheetTitle] = useState<string>('La Viña Dulce - Pedidos');

  const [activeMetadata, setActiveMetadata] = useState<SpreadsheetMetadata | null>(null);
  const [sheetRows, setSheetRows] = useState<string[][]>([]);
  const [isLoadingSheet, setIsLoadingSheet] = useState<boolean>(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [localSuccess, setLocalSuccess] = useState<string | null>(null);
  const [showSheetSetup, setShowSheetSetup] = useState<boolean>(false);

  // Cancellation modal state
  const [isCancelModalOpen, setIsCancelModalOpen] = useState<boolean>(false);
  const [cancelOrderNumber, setCancelOrderNumber] = useState<string>('');
  const [cancelReason, setCancelReason] = useState<string>('');
  const [cancelValidationError, setCancelValidationError] = useState<string | null>(null);
  const [isCancelling, setIsCancelling] = useState<boolean>(false);

  // Reset DB modal state
  const [isResetModalOpen, setIsResetModalOpen] = useState<boolean>(false);
  const [resetConfirmText, setResetConfirmText] = useState<string>('');
  const [isResettingDb, setIsResettingDb] = useState<boolean>(false);

  // Selected day in 5-day chart
  const [selectedDayIndex, setSelectedDayIndex] = useState<number>(0);

  const loadDriveFiles = useCallback(async () => {
    const token = await getAccessToken();
    if (!token) return;
    setIsLoadingFiles(true);
    setLocalError(null);
    try {
      const files = await listUserSpreadsheets(token);
      setDriveFiles(files);
    } catch (err: unknown) {
      setLocalError(handleApiError(err));
    } finally {
      setIsLoadingFiles(false);
    }
  }, [handleApiError]);

  const loadSelectedSheet = useCallback(
    async (spreadsheetId: string, preferredTab?: string) => {
      const token = await getAccessToken();
      if (!token) return;
      setIsLoadingSheet(true);
      setLocalError(null);
      try {
        const meta = await getSpreadsheetMetadata(token, spreadsheetId);
        setActiveMetadata(meta);

        const gridTabs = meta.sheets.filter((s) => s.sheetType !== 'OBJECT');
        const selectableTabs = gridTabs.length > 0 ? gridTabs : meta.sheets;
        const exactPedidos = selectableTabs.find(
          (s) => s.title.trim().toLowerCase() === 'pedidos'
        );
        const chosenTab =
          (preferredTab && selectableTabs.some((s) => s.title === preferredTab)
            ? preferredTab
            : exactPedidos?.title || selectableTabs[0]?.title) || '';

        if (chosenTab) {
          updateSheetConfig({
            spreadsheetId: meta.spreadsheetId,
            spreadsheetTitle: meta.title,
            spreadsheetUrl: meta.spreadsheetUrl,
            sheetTitle: chosenTab,
          });
          const rows = await readSheetValues(token, meta.spreadsheetId, chosenTab);
          setSheetRows(rows);
        } else {
          setSheetRows([]);
        }
      } catch (err: unknown) {
        setLocalError(handleApiError(err));
      } finally {
        setIsLoadingSheet(false);
      }
    },
    [handleApiError, updateSheetConfig]
  );

  useEffect(() => {
    if (hasSheetsAccess && showSheetSetup) {
      loadDriveFiles();
      if (sheetConfig?.spreadsheetId) {
        loadSelectedSheet(sheetConfig.spreadsheetId, sheetConfig.sheetTitle);
      }
    }
  }, [
    hasSheetsAccess,
    showSheetSetup,
    loadDriveFiles,
    loadSelectedSheet,
    sheetConfig?.spreadsheetId,
    sheetConfig?.sheetTitle,
  ]);

  const handleSelectTab = async (tabTitle: string) => {
    if (!activeMetadata) return;
    const token = await getAccessToken();
    if (!token) return;

    setIsLoadingSheet(true);
    setLocalError(null);
    try {
      updateSheetConfig({
        spreadsheetId: activeMetadata.spreadsheetId,
        spreadsheetTitle: activeMetadata.title,
        spreadsheetUrl: activeMetadata.spreadsheetUrl,
        sheetTitle: tabTitle,
      });
      const rows = await readSheetValues(token, activeMetadata.spreadsheetId, tabTitle);
      setSheetRows(rows);
    } catch (err: unknown) {
      setLocalError(handleApiError(err));
    } finally {
      setIsLoadingSheet(false);
    }
  };

  const handleOpenManualSpreadsheet = (e: React.FormEvent) => {
    e.preventDefault();
    const id = extractSpreadsheetId(manualIdInput);
    if (!id) return;
    loadSelectedSheet(id);
    setManualIdInput('');
  };

  const isOrderTabActive =
    Boolean(sheetConfig?.sheetTitle) && !isNonOrderTabTitle(sheetConfig?.sheetTitle || '');

  const syncedCount = useMemo(
    () => orders.filter((o) => o.sheetsSynced).length,
    [orders]
  );
  const pendingCount = orders.length - syncedCount;

  // 5-day upcoming forecast (today + 4 days) directly from Master Cloud Database
  const fiveDayForecast = useMemo(() => {
    const weekdayFmt = new Intl.DateTimeFormat('es-EC', { weekday: 'short' });
    const days: Array<{
      dateStr: string;
      dayLabel: string;
      shortDate: string;
      activeOrders: Order[];
      cancelledCount: number;
      totalCakes: number;
      totalPortions: number;
    }> = [];

    for (let offset = 0; offset < 5; offset++) {
      const d = new Date();
      d.setDate(d.getDate() + offset);
      const dateStr = toLocalDateStr(d);
      const rawWeekday = weekdayFmt.format(d).replace('.', '');
      const capWeekday = rawWeekday.charAt(0).toUpperCase() + rawWeekday.slice(1);
      const dayLabel = offset === 0 ? 'Hoy' : offset === 1 ? 'Mañana' : capWeekday;

      const dayOrders = orders.filter((o) => o.deliveryDate === dateStr);
      const activeOrders = dayOrders.filter((o) => o.status !== 'cancelado');
      const cancelledCount = dayOrders.length - activeOrders.length;
      const totalCakes = activeOrders.reduce(
        (sum, o) => sum + Math.max(1, Number(o.cake.cakeCount) || 1),
        0
      );
      const totalPortions = activeOrders.reduce(
        (sum, o) => sum + Math.max(0, Number(o.cake.portions) || 0),
        0
      );

      days.push({
        dateStr,
        dayLabel,
        shortDate: formatShortDate(dateStr),
        activeOrders,
        cancelledCount,
        totalCakes,
        totalPortions,
      });
    }

    const maxCount = Math.max(1, ...days.map((day) => day.activeOrders.length));
    const totalOrders5d = days.reduce((s, day) => s + day.activeOrders.length, 0);
    const totalCakes5d = days.reduce((s, day) => s + day.totalCakes, 0);

    return { days, maxCount, totalOrders5d, totalCakes5d };
  }, [orders]);

  const activeOrderOptionsForCancel = useMemo(
    () =>
      orders
        .filter((o) => o.status !== 'cancelado')
        .sort((a, b) => (a.deliveryDate || '').localeCompare(b.deliveryDate || '')),
    [orders]
  );

  const selectedOrderToCancel = useMemo(
    () => orders.find((o) => o.orderNumber.trim() === cancelOrderNumber.trim()) || null,
    [orders, cancelOrderNumber]
  );

  const openCancelModal = (preselectedOrder?: Order) => {
    clearMessages();
    setLocalError(null);
    setCancelValidationError(null);
    setCancelReason('');
    if (preselectedOrder) {
      setCancelOrderNumber(preselectedOrder.orderNumber);
    } else if (activeOrderOptionsForCancel.length > 0) {
      setCancelOrderNumber(activeOrderOptionsForCancel[0].orderNumber);
    } else {
      setCancelOrderNumber('');
    }
    setIsCancelModalOpen(true);
  };

  const handleConfirmCancelOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrderToCancel) {
      setCancelValidationError('Selecciona un pedido válido para anular.');
      return;
    }
    if (!cancelReason.trim() || cancelReason.trim().length < 4) {
      setCancelValidationError('Por favor escribe el motivo o justificación de la anulación.');
      return;
    }

    const cancelledBy =
      currentUserName || user?.displayName || user?.email || 'Administrador';
    const cancelledAt = new Date().toISOString().replace('T', ' ').slice(0, 16);

    setIsCancelling(true);
    try {
      if (onCancelOrder) {
        await onCancelOrder(
          selectedOrderToCancel,
          cancelReason.trim(),
          cancelledBy,
          cancelledAt
        );
      }
      setLocalSuccess(
        `Pedido Nº ${selectedOrderToCancel.orderNumber} anulado con constancia de ${
          selectedOrderToCancel.vendedor || 'vendedor'
        } y motivo registrado.`
      );
      setIsCancelModalOpen(false);
      setCancelReason('');
      if (showSheetSetup && activeMetadata && hasSheetsAccess) {
        await loadSelectedSheet(activeMetadata.spreadsheetId, sheetConfig?.sheetTitle);
      }
    } catch (err: unknown) {
      setCancelValidationError(handleApiError(err));
    } finally {
      setIsCancelling(false);
    }
  };

  const handleImportFromSheet = () => {
    const parsed = parseOrdersFromSheetRows(sheetRows);
    if (parsed.length === 0) {
      setLocalError(
        'La pestaña actual no contiene pedidos con el formato de columnas de La Viña Dulce.'
      );
      return;
    }

    requestCustomConfirmation({
      title: 'Importar pedidos históricos a Base de Datos',
      description: `Se encontraron ${parsed.length} pedido(s) en "${sheetConfig?.sheetTitle}". Solo se agregarán los números de pedido que aún no existan en la Base de Datos en la Nube.`,
      targetDetail: `${sheetConfig?.spreadsheetTitle} · ${parsed.length} pedido(s) detectado(s)`,
      confirmLabel: 'Confirmar Importación',
      onConfirm: async () => {
        await onImportOrders(parsed);
        setLocalSuccess(`Se procesaron ${parsed.length} pedido(s) hacia la Base de Datos.`);
        setTimeout(() => setLocalSuccess(null), 5000);
      },
    });
  };

  const handleConfirmResetDatabase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onResetDatabase) return;
    if (resetConfirmText.trim().toUpperCase() !== 'CERO') {
      return;
    }

    setIsResettingDb(true);
    setLocalError(null);
    try {
      const deletedCount = await onResetDatabase();
      setIsResetModalOpen(false);
      setResetConfirmText('');
      setLocalSuccess(
        `Base de datos reiniciada desde cero (${deletedCount} registro(s) de prueba eliminados). Listo para comenzar en 0 pedidos.`
      );
    } catch (err: unknown) {
      setLocalError(handleApiError(err));
    } finally {
      setIsResettingDb(false);
    }
  };

  const filteredDriveFiles = driveFiles.filter((f) =>
    f.name.toLowerCase().includes(driveSearch.toLowerCase())
  );

  // Unconnected state -> Clear Gate to activate Cloud Firestore + Auto-Sheets
  if (!isFirestoreConnected) {
    return (
      <div className="max-w-3xl mx-auto">
        <div className="bg-white/92 backdrop-blur-md rounded-2xl border border-[#dcd9ea] p-6 sm:p-8 space-y-6 shadow-xs">
          <div className="flex items-start gap-4 border-b border-[#e7e5f2] pb-5">
            <div className="w-12 h-12 rounded-xl bg-[#ecf7f4] border border-[#bfe2d8] text-[#217868] flex items-center justify-center shrink-0">
              <Database className="w-6 h-6" />
            </div>
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#186053] bg-[#ecf7f4] px-2.5 py-0.5 rounded border border-[#bfe2d8]">
                Base de Datos en Tiempo Real + Google Sheets
              </span>
              <h2 className="font-serif-title text-2xl font-bold text-[#1a1826] mt-1">
                Conectar Base de Datos en la Nube
              </h2>
              <p className="text-xs sm:text-sm text-[#544f69] mt-1">
                Inicia sesión con tu cuenta de Google autorizada para activar la base de datos única en tiempo real (desde 0 pedidos) con respaldo automático en Google Sheets.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="p-3.5 bg-[#f7f6fc] rounded-xl border border-[#dcd9ea] space-y-1">
              <span className="font-bold text-[#1a1826] block">1. Una sola base maestra</span>
              <span className="text-[#544f69] block">
                Los pedidos viven en la nube en tiempo real: todos los roles ven los mismos datos al instante.
              </span>
            </div>
            <div className="p-3.5 bg-[#f7f6fc] rounded-xl border border-[#dcd9ea] space-y-1">
              <span className="font-bold text-[#1a1826] block">2. Respaldo automático en Sheets</span>
              <span className="text-[#544f69] block">
                Crear, actualizar estados o anular pedidos actualiza automáticamente la fila correcta por Nº de Pedido.
              </span>
            </div>
            <div className="p-3.5 bg-[#f7f6fc] rounded-xl border border-[#dcd9ea] space-y-1">
              <span className="font-bold text-[#1a1826] block">3. Cero duplicados ni pérdidas</span>
              <span className="text-[#544f69] block">
                Nunca borra pedidos existentes ni depende del almacenamiento local de un solo navegador.
              </span>
            </div>
          </div>

          {authError && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-center gap-2 text-xs text-rose-800">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{authError}</span>
            </div>
          )}

          <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#f7f6fc] p-4 rounded-xl border border-[#dcd9ea]">
            <div className="text-xs text-[#544f69]">
              <strong className="text-[#1a1826] block">Acceso verificado con Google</strong>
              La base de datos permanece conectada y protegida por usuario verificado.
            </div>
            <GoogleSignInButton onClick={handleLogin} isLoading={isLoggingIn} />
          </div>
        </div>
      </div>
    );
  }

  const selectedForecastDay = fiveDayForecast.days[selectedDayIndex] || fiveDayForecast.days[0];

  return (
    <div className="max-w-6xl mx-auto space-y-5 sm:space-y-6">
      {/* Unified Database & Auto-Sheets Header */}
      <div className="bg-white/92 backdrop-blur-md rounded-2xl border border-[#dcd9ea] p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            {user?.photoURL ? (
              <img
                src={user.photoURL}
                alt={user.displayName || 'Google User'}
                referrerPolicy="no-referrer"
                className="w-11 h-11 rounded-full border border-[#dcd9ea] object-cover shrink-0"
              />
            ) : (
              <div className="w-11 h-11 rounded-full bg-[#ecf7f4] border border-[#bfe2d8] text-[#186053] flex items-center justify-center font-bold shrink-0">
                {(user?.displayName || user?.email || 'G')[0].toUpperCase()}
              </div>
            )}
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="font-serif-title text-xl font-bold text-[#1a1826]">
                  Base de Datos & Respaldo Sheets
                </h2>
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#186053] bg-[#ecf7f4] border border-[#bfe2d8] px-2 py-0.5 rounded">
                  <ShieldCheck className="w-3 h-3" />
                  Nube Activa
                </span>
                {hasSheetsAccess ? (
                  <span className="text-[11px] font-semibold text-[#6d28a6] bg-[#f4effc] border border-[#dfd2f4] px-2 py-0.5 rounded">
                    Respaldo Sheets Automático ✓
                  </span>
                ) : (
                  <span className="text-[11px] font-semibold text-[#9a5b13] bg-[#fef7ec] border border-[#f3dfc1] px-2 py-0.5 rounded">
                    Sheets en pausa (solo sesión)
                  </span>
                )}
              </div>
              <p className="text-xs text-[#544f69] mt-0.5">
                Cuenta conectada:{' '}
                <strong className="text-[#1a1826]">{user?.displayName || user?.email}</strong>
                {sheetConfig ? ` · Destino Sheets: ${sheetConfig.spreadsheetTitle} (${sheetConfig.sheetTitle})` : ''}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!hasSheetsAccess && (
              <GoogleSignInButton onClick={handleLogin} isLoading={isLoggingIn} />
            )}
            <button
              type="button"
              onClick={handleLogout}
              className="flex items-center gap-1.5 min-h-[40px] px-3 py-2 text-xs font-semibold text-[#3e3a52] bg-[#f7f6fc] hover:bg-[#eeecf7] border border-[#cfcbe0] rounded-xl transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Cerrar sesión Google</span>
            </button>
          </div>
        </div>

        {/* 3 Clear Architecture Summary Pills */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-[#e7e5f2] text-xs">
          <div className="p-3.5 bg-[#f7f6fc] rounded-xl border border-[#dcd9ea] flex items-center justify-between gap-2">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#544f69] block">
                Base Maestra (Nube)
              </span>
              <span className="text-lg font-mono font-bold text-[#1a1826]">
                {orders.length} {orders.length === 1 ? 'pedido' : 'pedidos'}
              </span>
            </div>
            <Database className="w-5 h-5 text-[#6d28a6]" />
          </div>

          <div className="p-3.5 bg-[#ecf7f4] rounded-xl border border-[#bfe2d8] flex items-center justify-between gap-2">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#186053] block">
                Respaldo en Sheets
              </span>
              <span className="text-lg font-mono font-bold text-[#186053]">
                {syncedCount}/{orders.length} respaldado(s)
              </span>
            </div>
            <FileSpreadsheet className="w-5 h-5 text-[#186053]" />
          </div>

          <div className="p-3.5 bg-[#f7f6fc] rounded-xl border border-[#dcd9ea] flex items-center justify-between gap-2">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#544f69] block">
                Pendientes de Respaldo
              </span>
              <span
                className={`text-lg font-mono font-bold ${
                  pendingCount > 0 ? 'text-[#9a5b13]' : 'text-[#186053]'
                }`}
              >
                {pendingCount === 0 ? 'Todo al día ✓' : `${pendingCount} por subir/actualizar`}
              </span>
            </div>
            <CheckCircle2
              className={`w-5 h-5 ${pendingCount > 0 ? 'text-[#9a5b13]' : 'text-[#186053]'}`}
            />
          </div>
        </div>

        {/* Action Buttons Row */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isSyncing || !hasSheetsAccess || orders.length === 0}
              onClick={() => syncMasterOrdersToSheets(orders)}
              className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 text-xs font-bold text-white bg-[#186053] hover:bg-[#124b40] rounded-xl transition-colors cursor-pointer disabled:opacity-50"
              title="Sube pedidos nuevos y actualiza estados/anulaciones en Google Sheets sin duplicar ni borrar"
            >
              <UploadCloud className="w-4 h-4" />
              <span>
                {isSyncing
                  ? 'Sincronizando...'
                  : pendingCount > 0
                    ? `Sincronizar Todo a Sheets (${pendingCount} pendiente${pendingCount === 1 ? '' : 's'})`
                    : 'Respaldar / Verificar en Sheets'}
              </span>
            </button>

            <button
              type="button"
              disabled={activeOrderOptionsForCancel.length === 0}
              onClick={() => openCancelModal()}
              className="inline-flex items-center gap-1.5 min-h-[42px] px-3.5 py-2 text-xs font-bold text-rose-800 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-xl transition-colors cursor-pointer disabled:opacity-50"
            >
              <Ban className="w-4 h-4" />
              <span>Anular Pedido</span>
            </button>

            {sheetConfig?.spreadsheetUrl && (
              <a
                href={sheetConfig.spreadsheetUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 min-h-[42px] px-3.5 py-2 text-xs font-semibold text-[#186053] bg-white hover:bg-[#ecf7f4] border border-[#bfe2d8] rounded-xl transition-colors"
              >
                <span>Abrir Hoja en Sheets</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>

          {onResetDatabase && (
            <button
              type="button"
              onClick={() => {
                setResetConfirmText('');
                setIsResetModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-2 text-xs font-semibold text-[#544f69] hover:text-rose-800 bg-[#f7f6fc] hover:bg-rose-50 border border-[#cfcbe0] hover:border-rose-200 rounded-xl transition-colors cursor-pointer"
              title="Reiniciar la base de datos en la nube para empezar desde 0 pedidos"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Empezar desde Cero</span>
            </button>
          )}
        </div>

        {/* Status / Error notifications */}
        {(syncStatusMessage || localSuccess) && (
          <div className="p-3 bg-[#ecf7f4] border border-[#bfe2d8] rounded-xl flex items-center justify-between gap-2 text-xs text-[#186053] font-medium">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{syncStatusMessage || localSuccess}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                clearMessages();
                setLocalSuccess(null);
              }}
              className="text-[11px] underline cursor-pointer shrink-0"
            >
              Ocultar
            </button>
          </div>
        )}

        {(syncError || localError) && (
          <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-center justify-between gap-2 text-xs text-rose-800">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{syncError || localError}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                clearMessages();
                setLocalError(null);
              }}
              className="text-[11px] underline cursor-pointer shrink-0"
            >
              Ocultar
            </button>
          </div>
        )}
      </div>

      {/* 5-Day Upcoming Orders Chart */}
      <div className="bg-white/92 backdrop-blur-md rounded-2xl border border-[#dcd9ea] p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#e7e5f2] pb-3.5">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#f4effc] border border-[#dfd2f4] text-[#6d28a6] flex items-center justify-center shrink-0">
              <BarChart3 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-serif-title text-lg font-bold text-[#1a1826]">
                Pedidos de los Próximos 5 Días
              </h3>
              <p className="text-xs text-[#544f69]">
                Conteo en vivo de pedidos activos programados (excluye anulados). Toca una barra para ver el detalle.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div className="px-3 py-1.5 rounded-lg bg-[#f4effc] border border-[#dfd2f4] text-[#6d28a6] font-semibold">
              Total 5 días: <span className="font-mono font-bold">{fiveDayForecast.totalOrders5d}</span> pedido(s)
            </div>
            <div className="px-3 py-1.5 rounded-lg bg-[#ecf7f4] border border-[#bfe2d8] text-[#186053] font-semibold">
              Pasteles: <span className="font-mono font-bold">{fiveDayForecast.totalCakes5d}</span>
            </div>
          </div>
        </div>

        <div className="relative pt-4 pb-1">
          <div className="grid grid-cols-5 gap-2 sm:gap-5 items-end h-44 sm:h-48 px-1 sm:px-3 border-b border-[#dcd9ea]">
            {fiveDayForecast.days.map((day, idx) => {
              const count = day.activeOrders.length;
              const heightPct =
                count === 0
                  ? 4
                  : Math.max(14, Math.round((count / fiveDayForecast.maxCount) * 100));
              const isSelected = selectedDayIndex === idx;
              const isToday = idx === 0;

              return (
                <button
                  key={day.dateStr}
                  type="button"
                  onClick={() => setSelectedDayIndex(idx)}
                  className={`group flex flex-col items-center justify-end h-full pb-2 rounded-t-xl transition-all cursor-pointer focus:outline-none ${
                    isSelected ? 'bg-[#f7f6fc]/80' : 'hover:bg-[#f7f6fc]/40'
                  }`}
                  title={`${day.dayLabel} (${day.shortDate}): ${count} pedido(s)`}
                >
                  <span
                    className={`font-mono text-xs sm:text-sm font-bold mb-1.5 tabular-nums ${
                      count === 0
                        ? 'text-[#9b95ad]'
                        : isToday
                          ? 'text-[#186053]'
                          : 'text-[#6d28a6]'
                    }`}
                  >
                    {count}
                  </span>

                  <div className="w-full max-w-[54px] h-[112px] sm:h-[124px] flex items-end justify-center px-1">
                    <div
                      style={{ height: `${heightPct}%` }}
                      className={`w-full rounded-t-lg transition-all duration-300 ${
                        count === 0
                          ? 'bg-[#e7e5f2]'
                          : isToday
                            ? 'bg-gradient-to-t from-[#186053] to-[#217868] shadow-xs'
                            : 'bg-gradient-to-t from-[#6d28a6] to-[#8b42c9] shadow-xs'
                      } ${isSelected ? 'ring-2 ring-offset-2 ring-[#6d28a6]/40' : ''}`}
                    />
                  </div>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-5 gap-2 sm:gap-5 px-1 sm:px-3 pt-2.5 text-center">
            {fiveDayForecast.days.map((day, idx) => {
              const isSelected = selectedDayIndex === idx;
              return (
                <button
                  key={`lbl-${day.dateStr}`}
                  type="button"
                  onClick={() => setSelectedDayIndex(idx)}
                  className={`py-1 rounded-lg transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#f4effc] text-[#6d28a6]'
                      : 'text-[#3e3a52] hover:bg-[#f7f6fc]'
                  }`}
                >
                  <span className="block text-[11px] sm:text-xs font-bold leading-tight">
                    {day.dayLabel}
                  </span>
                  <span className="block text-[10px] sm:text-[11px] font-mono text-[#6d6882]">
                    {day.shortDate}
                  </span>
                  {day.cancelledCount > 0 && (
                    <span className="inline-block mt-0.5 px-1.5 py-0.2 text-[9px] font-semibold bg-rose-50 text-rose-700 border border-rose-200 rounded">
                      {day.cancelledCount} anul.
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {selectedForecastDay && (
          <div className="p-3 bg-[#f7f6fc] border border-[#dcd9ea] rounded-xl flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-[#1a1826]">
              <Calendar className="w-4 h-4 text-[#6d28a6] shrink-0" />
              <span>
                <strong>
                  {selectedForecastDay.dayLabel} ({selectedForecastDay.shortDate})
                </strong>
                :{' '}
                <span className="font-mono font-bold text-[#6d28a6]">
                  {selectedForecastDay.activeOrders.length}
                </span>{' '}
                {selectedForecastDay.activeOrders.length === 1 ? 'pedido activo' : 'pedidos activos'}
                {' · '}
                <span className="font-mono font-bold text-[#186053]">
                  {selectedForecastDay.totalCakes}
                </span>{' '}
                {selectedForecastDay.totalCakes === 1 ? 'pastel' : 'pasteles'}
                {' · '}
                <span className="font-mono font-bold">
                  {selectedForecastDay.totalPortions}
                </span>{' '}
                porciones
                {selectedForecastDay.cancelledCount > 0 && (
                  <span className="text-rose-700 font-semibold ml-1.5">
                    ({selectedForecastDay.cancelledCount} anulado{selectedForecastDay.cancelledCount === 1 ? '' : 's'})
                  </span>
                )}
              </span>
            </div>

            {selectedForecastDay.activeOrders.length > 0 && (
              <span className="text-[11px] text-[#544f69] truncate max-w-full sm:max-w-md">
                Clientes:{' '}
                {selectedForecastDay.activeOrders
                  .slice(0, 4)
                  .map((o) => `${o.customer.name} (${o.deliveryTime || '--:--'})`)
                  .join(', ')}
                {selectedForecastDay.activeOrders.length > 4
                  ? ` +${selectedForecastDay.activeOrders.length - 4} más`
                  : ''}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Sales Breakdown by Mold, Date and Occasion */}
      <SalesAnalyticsPanel orders={orders} />

      {/* Live Master Cloud Orders Table */}
      <div className="bg-white/92 backdrop-blur-md rounded-2xl border border-[#dcd9ea] p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e7e5f2] pb-3.5">
          <div>
            <h3 className="font-serif-title text-lg font-bold text-[#1a1826]">
              Registro General de Pedidos (Base en la Nube)
            </h3>
            <p className="text-xs text-[#544f69]">
              Control unificado de todos los pedidos con vendedor, estado en taller, respaldo en Sheets y constancia de anulaciones.
            </p>
          </div>
          <span className="text-xs font-mono font-bold text-[#6d28a6] bg-[#f4effc] border border-[#dfd2f4] px-3 py-1 rounded-lg">
            {orders.length} registro(s)
          </span>
        </div>

        {orders.length === 0 ? (
          <div className="p-8 text-center bg-[#f7f6fc] border border-[#dcd9ea] rounded-xl space-y-2">
            <Database className="w-8 h-8 text-[#9b95ad] mx-auto" />
            <h4 className="font-serif-title text-base font-bold text-[#1a1826]">
              Base de Datos en Cero (0 pedidos)
            </h4>
            <p className="text-xs text-[#544f69] max-w-md mx-auto">
              Todo está listo para comenzar en limpio. Crea tu primer pedido real desde la pestaña Personalizar; se guardará aquí y se respaldará automáticamente en Google Sheets.
            </p>
          </div>
        ) : (
          <div className="border border-[#dcd9ea] bg-white rounded-xl overflow-hidden">
            <div className="max-h-96 overflow-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-[#f7f6fc] border-b border-[#dcd9ea] sticky top-0 z-10 text-[#1a1826]">
                  <tr>
                    <th className="px-3 py-2.5 font-bold whitespace-nowrap">Nº Pedido</th>
                    <th className="px-3 py-2.5 font-bold whitespace-nowrap">Cliente</th>
                    <th className="px-3 py-2.5 font-bold whitespace-nowrap">Entrega</th>
                    <th className="px-3 py-2.5 font-bold whitespace-nowrap">Vendedor</th>
                    <th className="px-3 py-2.5 font-bold whitespace-nowrap">Estado</th>
                    <th className="px-3 py-2.5 font-bold whitespace-nowrap text-right">Total / Abono</th>
                    <th className="px-3 py-2.5 font-bold whitespace-nowrap">Respaldo Sheets</th>
                    <th className="px-3 py-2.5 font-bold whitespace-nowrap text-right">Acción</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e7e5f2]">
                  {orders.map((ord) => {
                    const isCancelled = ord.status === 'cancelado';
                    const statusMeta = STATUS_LABELS[ord.status] || {
                      label: ord.status,
                      colorClass: 'text-stone-700 bg-stone-100 border-stone-200',
                    };
                    return (
                      <tr
                        key={ord.id}
                        className={isCancelled ? 'bg-rose-50/50' : 'hover:bg-[#f7f6fc]/70'}
                      >
                        <td className="px-3 py-2.5 font-mono font-bold text-[#6d28a6] whitespace-nowrap">
                          Nº {ord.orderNumber}
                        </td>
                        <td className="px-3 py-2.5 font-medium text-[#1a1826]">
                          <div>{ord.customer.name}</div>
                          {ord.customer.phone && (
                            <span className="text-[10px] font-mono text-[#6d6882]">
                              {ord.customer.phone}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 font-mono whitespace-nowrap text-[#3e3a52]">
                          {ord.deliveryDate} · {ord.deliveryTime}
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap text-[#3e3a52]">
                          {ord.vendedor || '—'}
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap">
                          <span
                            className={`inline-block px-2 py-0.5 rounded border text-[11px] font-bold ${statusMeta.colorClass}`}
                          >
                            {statusMeta.label}
                          </span>
                          {isCancelled && ord.cancellationReason && (
                            <span className="block text-[10px] text-rose-800 max-w-[200px] truncate mt-0.5" title={ord.cancellationReason}>
                              Motivo: {ord.cancellationReason}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-right whitespace-nowrap">
                          <span className="font-bold text-[#1a1826]">
                            ${ord.financials.totalValue.toFixed(2)}
                          </span>
                          <span className="block text-[10px] text-[#186053]">
                            Abono: ${ord.financials.depositPaid.toFixed(2)}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap">
                          {ord.sheetsSynced ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#186053] bg-[#ecf7f4] px-2 py-0.5 rounded border border-[#bfe2d8]">
                              <CheckCircle2 className="w-3 h-3" />
                              En Sheets
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#9a5b13] bg-[#fef7ec] px-2 py-0.5 rounded border border-[#f3dfc1]">
                              Pendiente
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-right whitespace-nowrap">
                          {isCancelled ? (
                            <span className="text-[10px] font-semibold text-rose-700">
                              Anulado por {ord.cancelledBy || 'Admin'}
                            </span>
                          ) : (
                            <div className="inline-flex items-center gap-1.5">
                              {onEditOrder && (
                                <button
                                  type="button"
                                  onClick={() => onEditOrder(ord)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-[#6d28a6] bg-[#f4effc] hover:bg-[#e8dbfb] border border-[#dfd2f4] rounded-md transition-colors cursor-pointer"
                                  title={
                                    ord.historial_cambios && ord.historial_cambios.length > 0
                                      ? `${ord.historial_cambios.length} cambio(s) registrados`
                                      : 'Editar pedido'
                                  }
                                >
                                  <Pencil className="w-3 h-3" />
                                  <span>Editar</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => openCancelModal(ord)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-rose-800 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-md transition-colors cursor-pointer"
                              >
                                <Ban className="w-3 h-3" />
                                <span>Anular</span>
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Collapsible Advanced Google Sheets Configuration & Preview */}
      <div className="bg-white/92 backdrop-blur-md rounded-2xl border border-[#dcd9ea] shadow-xs overflow-hidden">
        <button
          type="button"
          onClick={() => setShowSheetSetup((prev) => !prev)}
          className="w-full p-5 flex items-center justify-between gap-3 text-left hover:bg-[#f7f6fc]/60 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#ecf7f4] border border-[#bfe2d8] text-[#186053] flex items-center justify-center shrink-0">
              <Table2 className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-serif-title text-base font-bold text-[#1a1826]">
                Configuración de Hoja de Google Drive y Vista Previa
              </h3>
              <p className="text-xs text-[#544f69]">
                Cambiar archivo destino, crear una nueva hoja limpia, inspeccionar filas en Sheets o importar pedidos antiguos.
              </p>
            </div>
          </div>
          {showSheetSetup ? (
            <ChevronUp className="w-5 h-5 text-[#544f69] shrink-0" />
          ) : (
            <ChevronDown className="w-5 h-5 text-[#544f69] shrink-0" />
          )}
        </button>

        {showSheetSetup && (
          <div className="p-5 pt-0 border-t border-[#e7e5f2] space-y-5">
            {!hasSheetsAccess ? (
              <div className="mt-4 p-4 bg-[#f7f6fc] border border-[#dcd9ea] rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <span className="text-[#3e3a52]">
                  Conecta permisos de Google Drive / Sheets para explorar tus hojas o crear una nueva hoja de cálculo.
                </span>
                <GoogleSignInButton onClick={handleLogin} isLoading={isLoggingIn} />
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-4">
                {/* Left Column */}
                <div className="lg:col-span-5 space-y-4">
                  <div className="p-4 bg-[#f7f6fc] rounded-xl border border-[#dcd9ea] space-y-3">
                    <h4 className="font-bold text-xs uppercase tracking-wider text-[#1a1826] flex items-center gap-1.5">
                      <Plus className="w-4 h-4 text-[#6d28a6]" />
                      <span>Crear Nueva Hoja Limpia en Drive</span>
                    </h4>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={newSheetTitle}
                        onChange={(e) => setNewSheetTitle(e.target.value)}
                        placeholder="Nombre de la hoja..."
                        className="flex-1 min-h-[40px] px-3 py-2 text-xs bg-white border border-[#cfcbe0] rounded-xl focus:outline-none focus:border-[#6d28a6]"
                      />
                      <button
                        type="button"
                        disabled={isSyncing || !newSheetTitle.trim()}
                        onClick={() =>
                          requestCreateSpreadsheet(newSheetTitle.trim(), orders, (createdCfg) => {
                            loadDriveFiles();
                            loadSelectedSheet(createdCfg.spreadsheetId, createdCfg.sheetTitle);
                          })
                        }
                        className="min-h-[40px] px-4 py-2 bg-[#6d28a6] hover:bg-[#561e85] text-white text-xs font-bold rounded-xl transition-colors cursor-pointer shrink-0 disabled:opacity-50"
                      >
                        Crear Hoja
                      </button>
                    </div>
                  </div>

                  <form
                    onSubmit={handleOpenManualSpreadsheet}
                    className="p-4 bg-[#f7f6fc] rounded-xl border border-[#dcd9ea] space-y-2.5"
                  >
                    <h4 className="font-bold text-xs uppercase tracking-wider text-[#1a1826] flex items-center gap-1.5">
                      <FolderOpen className="w-4 h-4 text-[#186053]" />
                      <span>Abrir por Enlace o ID</span>
                    </h4>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={manualIdInput}
                        onChange={(e) => setManualIdInput(e.target.value)}
                        placeholder="Pega la URL de Google Sheets..."
                        className="flex-1 min-h-[40px] px-3 py-2 text-xs bg-white border border-[#cfcbe0] rounded-xl focus:outline-none focus:border-[#186053]"
                      />
                      <button
                        type="submit"
                        disabled={!manualIdInput.trim() || isLoadingSheet}
                        className="min-h-[40px] px-4 py-2 bg-[#186053] hover:bg-[#124b40] text-white text-xs font-bold rounded-xl transition-colors cursor-pointer shrink-0 disabled:opacity-50"
                      >
                        Abrir
                      </button>
                    </div>
                  </form>

                  <div className="p-4 bg-[#f7f6fc] rounded-xl border border-[#dcd9ea] space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="font-bold text-xs uppercase tracking-wider text-[#1a1826]">
                        Tus Hojas en Drive
                      </h4>
                      <button
                        type="button"
                        onClick={loadDriveFiles}
                        disabled={isLoadingFiles}
                        className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-[#3e3a52] bg-white border border-[#cfcbe0] rounded-lg cursor-pointer"
                      >
                        <RefreshCw className={`w-3 h-3 ${isLoadingFiles ? 'animate-spin' : ''}`} />
                        <span>Actualizar</span>
                      </button>
                    </div>

                    <div className="relative">
                      <input
                        type="text"
                        value={driveSearch}
                        onChange={(e) => setDriveSearch(e.target.value)}
                        placeholder="Filtrar hojas..."
                        className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-[#cfcbe0] rounded-lg focus:outline-none"
                      />
                      <Search className="w-3.5 h-3.5 text-[#6d6882] absolute left-2.5 top-2" />
                    </div>

                    <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
                      {isLoadingFiles && driveFiles.length === 0 ? (
                        <p className="text-xs text-[#6d6882] py-4 text-center">Cargando...</p>
                      ) : filteredDriveFiles.length === 0 ? (
                        <p className="text-xs text-[#6d6882] py-4 text-center">
                          No se encontraron hojas.
                        </p>
                      ) : (
                        filteredDriveFiles.map((file) => {
                          const isActive = sheetConfig?.spreadsheetId === file.id;
                          return (
                            <button
                              key={file.id}
                              type="button"
                              onClick={() => loadSelectedSheet(file.id)}
                              className={`w-full text-left p-2.5 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-2 ${
                                isActive
                                  ? 'bg-[#ecf7f4] border-[#217868]'
                                  : 'bg-white border-[#dcd9ea] hover:border-[#cfcbe0]'
                              }`}
                            >
                              <span className="text-xs font-bold text-[#1a1826] truncate">
                                {file.name}
                              </span>
                              <FileSpreadsheet
                                className={`w-4 h-4 shrink-0 ${
                                  isActive ? 'text-[#186053]' : 'text-[#6d6882]'
                                }`}
                              />
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>
                </div>

                {/* Right Column: Raw Sheet Preview */}
                <div className="lg:col-span-7 space-y-4">
                  {!activeMetadata ? (
                    <div className="p-8 bg-[#f7f6fc] rounded-xl border border-[#dcd9ea] text-center text-xs text-[#544f69]">
                      Selecciona una hoja a la izquierda para previsualizar sus pestañas y filas.
                    </div>
                  ) : (
                    <div className="p-4 bg-[#f7f6fc] rounded-xl border border-[#dcd9ea] space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="text-[10px] font-bold uppercase text-[#6d28a6]">
                            Hoja Destino Seleccionada
                          </span>
                          <h4 className="font-bold text-sm text-[#1a1826]">
                            {activeMetadata.title}
                          </h4>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={isSyncing || sheetRows.length < 2 || !isOrderTabActive}
                            onClick={handleImportFromSheet}
                            className="flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#3e3a52] bg-white border border-[#cfcbe0] rounded-lg cursor-pointer disabled:opacity-50"
                            title="Importar filas existentes desde esta pestaña hacia la Base de Datos en la Nube"
                          >
                            <DownloadCloud className="w-3.5 h-3.5 text-[#217868]" />
                            <span>Importar a Base de Datos</span>
                          </button>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {activeMetadata.sheets.map((tab) => {
                          const isCurrentTab = sheetConfig?.sheetTitle === tab.title;
                          return (
                            <button
                              key={tab.sheetId}
                              type="button"
                              onClick={() => handleSelectTab(tab.title)}
                              className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                                isCurrentTab
                                  ? 'bg-[#6d28a6] text-white'
                                  : 'bg-white text-[#3e3a52] border border-[#dcd9ea]'
                              }`}
                            >
                              {tab.title}
                            </button>
                          );
                        })}
                      </div>

                      <div className="border border-[#dcd9ea] bg-white rounded-xl overflow-hidden">
                        <div className="max-h-72 overflow-auto">
                          {isLoadingSheet ? (
                            <div className="p-6 text-center text-xs text-[#6d6882]">
                              Cargando hoja...
                            </div>
                          ) : sheetRows.length === 0 ? (
                            <div className="p-6 text-center text-xs text-[#6d6882]">
                              Esta pestaña está vacía.
                            </div>
                          ) : (
                            <table className="w-full text-left border-collapse text-xs">
                              <thead className="bg-[#f7f6fc] border-b border-[#dcd9ea] sticky top-0">
                                <tr>
                                  {sheetRows[0].map((headerCell, idx) => (
                                    <th
                                      key={idx}
                                      className="px-3 py-2 font-bold text-[#1a1826] whitespace-nowrap border-r border-[#e7e5f2] last:border-r-0"
                                    >
                                      {headerCell || `Col ${idx + 1}`}
                                    </th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-[#e7e5f2]">
                                {sheetRows.slice(1).map((row, rIdx) => (
                                  <tr key={rIdx} className="hover:bg-[#f7f6fc]/70">
                                    {sheetRows[0].map((_, cIdx) => (
                                      <td
                                        key={cIdx}
                                        className="px-3 py-2 whitespace-nowrap border-r border-[#e7e5f2] last:border-r-0 max-w-[200px] truncate text-[#3e3a52]"
                                      >
                                        {row[cIdx] || ''}
                                      </td>
                                    ))}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Modal: Anular Pedido con Constancia de Vendedor y Justificación */}
      {isCancelModalOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-[#1a1826]/60 backdrop-blur-xs animate-in fade-in duration-150"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cancel-order-modal-title"
        >
          <form
            onSubmit={handleConfirmCancelOrder}
            className="bg-white/95 backdrop-blur-lg rounded-t-3xl sm:rounded-2xl max-w-lg w-full border border-[#cfcbe0] shadow-2xl p-5 sm:p-6 space-y-4 max-h-[92vh] overflow-y-auto pb-safe"
          >
            <div className="w-10 h-1 bg-[#cfcbe0] rounded-full mx-auto sm:hidden" />

            <div className="flex items-start justify-between gap-3 border-b border-[#e7e5f2] pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 flex items-center justify-center shrink-0">
                  <Ban className="w-5 h-5" />
                </div>
                <div>
                  <h3
                    id="cancel-order-modal-title"
                    className="font-serif-title text-lg font-bold text-[#1a1826] leading-snug"
                  >
                    Anular Pedido (Con Constancia)
                  </h3>
                  <p className="text-[11px] text-[#544f69]">
                    No elimina el registro: guarda el estado Anulado, vendedor y motivo.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={isCancelling}
                onClick={() => setIsCancelModalOpen(false)}
                aria-label="Cerrar ventana"
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-[#3e3a52] hover:text-[#1a1826] hover:bg-[#e7e5f2] transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="cancel-order-select"
                className="block text-xs font-bold uppercase tracking-wider text-[#3e3a52]"
              >
                Seleccionar Pedido a Anular *
              </label>
              <select
                id="cancel-order-select"
                value={cancelOrderNumber}
                onChange={(e) => {
                  setCancelOrderNumber(e.target.value);
                  setCancelValidationError(null);
                }}
                className="w-full min-h-[42px] px-3 py-2 text-xs sm:text-sm font-medium bg-[#f7f6fc] border border-[#cfcbe0] rounded-xl text-[#1a1826] focus:ring-2 focus:ring-[#6d28a6]/25 focus:border-[#6d28a6] focus:outline-none"
              >
                {activeOrderOptionsForCancel.length === 0 ? (
                  <option value="">No hay pedidos activos disponibles</option>
                ) : (
                  activeOrderOptionsForCancel.map((ord) => (
                    <option key={ord.orderNumber} value={ord.orderNumber}>
                      Nº {ord.orderNumber} — {ord.customer.name} ({ord.deliveryDate || 'Sin fecha'}
                      {ord.vendedor ? ` · Vendedor: ${ord.vendedor}` : ''})
                    </option>
                  ))
                )}
              </select>
            </div>

            {selectedOrderToCancel && (
              <div className="p-3.5 bg-[#f7f6fc] border border-[#dcd9ea] rounded-xl space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2 border-b border-[#e7e5f2] pb-2">
                  <span className="font-mono font-bold text-[#6d28a6]">
                    Nº {selectedOrderToCancel.orderNumber}
                  </span>
                  <span className="font-mono text-[#3e3a52]">
                    Entrega: {selectedOrderToCancel.deliveryDate} {selectedOrderToCancel.deliveryTime}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <span className="text-[10px] font-bold uppercase text-[#544f69] block">
                      Cliente:
                    </span>
                    <span className="font-bold text-[#1a1826]">
                      {selectedOrderToCancel.customer.name}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold uppercase text-[#544f69] block">
                      Vendedor que registró:
                    </span>
                    <span className="inline-flex items-center gap-1 font-bold text-[#186053]">
                      <UserCheck className="w-3.5 h-3.5 shrink-0" />
                      <span>{selectedOrderToCancel.vendedor || 'No registrado'}</span>
                    </span>
                  </div>
                </div>
                <div className="text-[11px] text-[#3e3a52] pt-0.5">
                  Total: <strong className="font-mono">${selectedOrderToCancel.financials.totalValue.toFixed(2)}</strong>
                  {' · '}Abono: <strong className="font-mono">${selectedOrderToCancel.financials.depositPaid.toFixed(2)}</strong>
                  {' · '}Pasteles: <strong className="font-mono">{selectedOrderToCancel.cake.cakeCount}</strong>
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <span className="block text-[11px] font-bold uppercase tracking-wider text-[#544f69]">
                Motivos frecuentes (opcional):
              </span>
              <div className="flex flex-wrap gap-1.5">
                {CANCEL_REASON_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setCancelReason(preset);
                      setCancelValidationError(null);
                    }}
                    className={`px-2.5 py-1 text-[11px] rounded-lg border transition-colors cursor-pointer ${
                      cancelReason === preset
                        ? 'bg-[#f4effc] border-[#6d28a6] text-[#6d28a6] font-semibold'
                        : 'bg-white border-[#dcd9ea] text-[#3e3a52] hover:bg-[#f7f6fc]'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="cancel-reason-textarea"
                className="block text-xs font-bold uppercase tracking-wider text-[#1a1826]"
              >
                Justificación / Motivo de Anulación *
              </label>
              <textarea
                id="cancel-reason-textarea"
                rows={3}
                required
                value={cancelReason}
                onChange={(e) => {
                  setCancelReason(e.target.value);
                  setCancelValidationError(null);
                }}
                placeholder="Explica claramente por qué se anula este pedido..."
                className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-white border border-[#cfcbe0] rounded-xl text-[#1a1826] focus:ring-2 focus:ring-rose-500/25 focus:border-rose-500 focus:outline-none leading-relaxed"
              />
            </div>

            <div className="p-2.5 bg-[#ecf7f4] border border-[#bfe2d8] rounded-xl text-[11px] text-[#186053]">
              Quedará constancia en la Base de Datos y Google Sheets de que el pedido fue realizado por{' '}
              <strong>{selectedOrderToCancel?.vendedor || 'el vendedor registrado'}</strong>, con estado{' '}
              <strong>Anulado</strong> y justificado por{' '}
              <strong>{currentUserName || user?.displayName || 'Administrador'}</strong>.
            </div>

            {cancelValidationError && (
              <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 font-medium">
                {cancelValidationError}
              </div>
            )}

            <div className="grid grid-cols-2 sm:flex sm:items-center sm:justify-end gap-2.5 pt-2 border-t border-[#e7e5f2]">
              <button
                type="button"
                disabled={isCancelling}
                onClick={() => setIsCancelModalOpen(false)}
                className="min-h-[44px] px-4 py-2 text-xs font-semibold text-[#1a1826] bg-[#f7f6fc] hover:bg-[#eeecf7] border border-[#cfcbe0] rounded-xl transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isCancelling || !selectedOrderToCancel}
                className="min-h-[44px] px-4 py-2 text-xs font-bold text-white bg-rose-700 hover:bg-rose-800 rounded-xl transition-colors cursor-pointer disabled:opacity-50"
              >
                {isCancelling ? 'Anulando...' : 'Confirmar Anulación'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Empezar desde Cero (Reiniciar Base de Datos) */}
      {isResetModalOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-[#1a1826]/60 backdrop-blur-xs animate-in fade-in duration-150"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleConfirmResetDatabase}
            className="bg-white/95 backdrop-blur-lg rounded-t-3xl sm:rounded-2xl max-w-md w-full border border-[#cfcbe0] shadow-2xl p-5 sm:p-6 space-y-4 pb-safe"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#e7e5f2] pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 flex items-center justify-center shrink-0">
                  <Trash2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-serif-title text-lg font-bold text-[#1a1826]">
                    Empezar desde Cero
                  </h3>
                  <p className="text-[11px] text-[#544f69]">
                    Reinicia la base de datos en la nube a 0 pedidos.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={isResettingDb}
                onClick={() => setIsResetModalOpen(false)}
                className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl text-[#3e3a52] hover:bg-[#e7e5f2] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-[#3e3a52] leading-relaxed">
              Esta acción eliminará los <strong>{orders.length}</strong> pedido(s) actual(es) de la Base de Datos en la Nube para que puedas comenzar desde el pedido <strong>Nº 000000001</strong>. Tu historial previo en Google Sheets no se borra automáticamente.
            </p>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-[#1a1826]">
                Escribe <span className="font-mono text-rose-700">CERO</span> para confirmar:
              </label>
              <input
                type="text"
                value={resetConfirmText}
                onChange={(e) => setResetConfirmText(e.target.value)}
                placeholder="CERO"
                className="w-full px-3 py-2 text-sm font-mono font-bold bg-[#f7f6fc] border border-[#cfcbe0] rounded-xl focus:outline-none focus:border-rose-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-[#e7e5f2]">
              <button
                type="button"
                disabled={isResettingDb}
                onClick={() => setIsResetModalOpen(false)}
                className="min-h-[44px] px-4 py-2 text-xs font-semibold text-[#1a1826] bg-[#f7f6fc] border border-[#cfcbe0] rounded-xl cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isResettingDb || resetConfirmText.trim().toUpperCase() !== 'CERO'}
                className="min-h-[44px] px-4 py-2 text-xs font-bold text-white bg-rose-700 hover:bg-rose-800 rounded-xl cursor-pointer disabled:opacity-50"
              >
                {isResettingDb ? 'Reiniciando...' : 'Reiniciar a 0'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
