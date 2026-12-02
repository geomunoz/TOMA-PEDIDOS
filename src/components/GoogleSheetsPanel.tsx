import React, { useState, useEffect, useCallback } from 'react';
import { Order } from '../types/order';
import { useGoogleSheets } from '../context/GoogleSheetsContext';
import { GoogleSignInButton } from './GoogleSignInButton';
import { getAccessToken } from '../services/googleAuth';
import {
  DriveSpreadsheetItem,
  SpreadsheetMetadata,
  listUserSpreadsheets,
  getSpreadsheetMetadata,
  readSheetValues,
  parseOrdersFromSheetRows,
  extractSpreadsheetId,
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
  FolderOpen
} from 'lucide-react';

interface GoogleSheetsPanelProps {
  orders: Order[];
  onImportOrders: (imported: Order[]) => void;
}

export const GoogleSheetsPanel: React.FC<GoogleSheetsPanelProps> = ({
  orders,
  onImportOrders,
}) => {
  const {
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
        const chosenTab =
          (preferredTab && selectableTabs.some((s) => s.title === preferredTab)
            ? preferredTab
            : selectableTabs[0]?.title) || '';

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
    if (!needsAuth) {
      loadDriveFiles();
      if (sheetConfig?.spreadsheetId) {
        loadSelectedSheet(sheetConfig.spreadsheetId, sheetConfig.sheetTitle);
      }
    }
  }, [needsAuth, loadDriveFiles, loadSelectedSheet, sheetConfig?.spreadsheetId, sheetConfig?.sheetTitle]);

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

  const handleImportFromSheet = () => {
    const parsed = parseOrdersFromSheetRows(sheetRows);
    if (parsed.length === 0) {
      setLocalError(
        'La pestaña actual no contiene pedidos con el formato de columnas de La Viña Dulce.'
      );
      return;
    }

    requestCustomConfirmation({
      title: 'Importar pedidos desde Google Sheets',
      description: `Se encontraron ${parsed.length} pedido(s) en la pestaña "${sheetConfig?.sheetTitle}". ¿Deseas agregarlos o actualizar los registros locales en esta aplicación?`,
      targetDetail: `${sheetConfig?.spreadsheetTitle} · ${parsed.length} pedido(s) detectado(s)`,
      confirmLabel: 'Confirmar Importación',
      onConfirm: async () => {
        onImportOrders(parsed);
        setLocalSuccess(`Se importaron ${parsed.length} pedido(s) desde Google Sheets.`);
        setTimeout(() => setLocalSuccess(null), 4000);
      },
    });
  };

  const filteredDriveFiles = driveFiles.filter((f) =>
    f.name.toLowerCase().includes(driveSearch.toLowerCase())
  );

  // Unauthenticated state -> Official Google Sign-In Gate
  if (needsAuth) {
    return (
      <div className="max-w-3xl mx-auto">
        <div className="bg-white rounded-2xl border border-[#e3e0d8] p-6 sm:p-8 space-y-6">
          <div className="flex items-start gap-4 border-b border-[#ece9e2] pb-5">
            <div className="w-12 h-12 rounded-xl bg-[#eef5f2] border border-[#c8ded6] text-[#3a6b5c] flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-6 h-6" />
            </div>
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#2d5649] bg-[#eef5f2] px-2.5 py-0.5 rounded border border-[#c8ded6]">
                Google Workspace · Hojas de Cálculo
              </span>
              <h2 className="font-serif-title text-2xl font-bold text-[#1f1e1c] mt-1">
                Conectar con Google Sheets
              </h2>
              <p className="text-xs sm:text-sm text-[#57534e] mt-1">
                Inicia sesión con tu cuenta de Google para consultar tus hojas de cálculo de Drive, crear una hoja de pedidos de La Viña Dulce y sincronizar tus notas de pedido de forma segura.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="p-3.5 bg-[#faf8f5] rounded-xl border border-[#e3e0d8] space-y-1">
              <span className="font-bold text-[#1f1e1c] block">1. Explora tus hojas</span>
              <span className="text-[#57534e] block">
                Selecciona cualquier hoja de cálculo de tu Google Drive o pega su enlace directo.
              </span>
            </div>
            <div className="p-3.5 bg-[#faf8f5] rounded-xl border border-[#e3e0d8] space-y-1">
              <span className="font-bold text-[#1f1e1c] block">2. Sincroniza pedidos</span>
              <span className="text-[#57534e] block">
                Envía notas de pedido individuales o el listado completo con confirmación previa.
              </span>
            </div>
            <div className="p-3.5 bg-[#faf8f5] rounded-xl border border-[#e3e0d8] space-y-1">
              <span className="font-bold text-[#1f1e1c] block">3. Lectura en vivo</span>
              <span className="text-[#57534e] block">
                Visualiza pestañas y filas reales de tu hoja o importa pedidos guardados.
              </span>
            </div>
          </div>

          {authError && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-center gap-2 text-xs text-rose-800">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{authError}</span>
            </div>
          )}

          <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#faf8f5] p-4 rounded-xl border border-[#e3e0d8]">
            <div className="text-xs text-[#57534e]">
              <strong className="text-[#1f1e1c] block">Acceso seguro mediante Google</strong>
              Los tokens de acceso se mantienen únicamente en memoria durante tu sesión activa.
            </div>
            <GoogleSignInButton onClick={handleLogin} isLoading={isLoggingIn} />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* Connected Account Header */}
      <div className="bg-white rounded-2xl border border-[#e3e0d8] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            {user?.photoURL ? (
              <img
                src={user.photoURL}
                alt={user.displayName || 'Google User'}
                referrerPolicy="no-referrer"
                className="w-11 h-11 rounded-full border border-[#e3e0d8] object-cover shrink-0"
              />
            ) : (
              <div className="w-11 h-11 rounded-full bg-[#eef5f2] border border-[#c8ded6] text-[#2d5649] flex items-center justify-center font-bold shrink-0">
                {(user?.displayName || user?.email || 'G')[0].toUpperCase()}
              </div>
            )}
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="font-serif-title text-xl font-bold text-[#1f1e1c]">
                  Google Sheets · La Viña Dulce
                </h2>
                <span className="text-[11px] font-semibold text-[#2d5649] bg-[#eef5f2] border border-[#c8ded6] px-2 py-0.5 rounded">
                  Conectado
                </span>
              </div>
              <p className="text-xs text-[#57534e] mt-0.5">
                Cuenta activa: <strong className="text-[#1f1e1c]">{user?.displayName || user?.email}</strong>
                {user?.email ? ` (${user.email})` : ''}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#44403c] bg-[#faf8f5] hover:bg-[#f1eee8] border border-[#d6d1c7] rounded-xl transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Cerrar sesión Google</span>
          </button>
        </div>

        {/* Status / Error notifications */}
        {(syncStatusMessage || localSuccess) && (
          <div className="mt-4 p-3 bg-[#eef5f2] border border-[#c8ded6] rounded-xl flex items-center justify-between gap-2 text-xs text-[#2d5649] font-medium">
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
              className="text-[11px] underline cursor-pointer"
            >
              Ocultar
            </button>
          </div>
        )}

        {(syncError || localError) && (
          <div className="mt-4 p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-center justify-between gap-2 text-xs text-rose-800">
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
              className="text-[11px] underline cursor-pointer"
            >
              Ocultar
            </button>
          </div>
        )}
      </div>

      {/* Main Workspace Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Pick or Create Spreadsheet (5 cols) */}
        <div className="lg:col-span-5 space-y-5">
          {/* Create new Bakery Spreadsheet */}
          <div className="bg-white rounded-2xl border border-[#e3e0d8] p-5 space-y-3">
            <h3 className="font-serif-title font-bold text-base text-[#1f1e1c] flex items-center gap-2">
              <Plus className="w-4 h-4 text-[#6d3b47]" />
              <span>Crear Nueva Hoja de Pedidos</span>
            </h3>
            <p className="text-xs text-[#57534e]">
              Crea una hoja lista en tu Google Drive con las columnas oficiales de La Viña Dulce y los {orders.length} pedido(s) actual(es).
            </p>
            <div className="flex gap-2">
              <input
                type="text"
                value={newSheetTitle}
                onChange={(e) => setNewSheetTitle(e.target.value)}
                placeholder="Nombre de la hoja..."
                className="flex-1 px-3 py-2 text-xs bg-[#faf8f5] border border-[#d6d1c7] rounded-xl focus:ring-2 focus:ring-[#6d3b47]/20 focus:border-[#6d3b47] focus:outline-none"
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
                className="px-3.5 py-2 bg-[#6d3b47] hover:bg-[#572d37] text-white text-xs font-bold rounded-xl transition-colors cursor-pointer shrink-0 disabled:opacity-50"
              >
                Crear Hoja
              </button>
            </div>
          </div>

          {/* Open by URL or ID */}
          <form
            onSubmit={handleOpenManualSpreadsheet}
            className="bg-white rounded-2xl border border-[#e3e0d8] p-5 space-y-3"
          >
            <h3 className="font-serif-title font-bold text-base text-[#1f1e1c] flex items-center gap-2">
              <FolderOpen className="w-4 h-4 text-[#3a6b5c]" />
              <span>Abrir por Enlace o ID</span>
            </h3>
            <div className="flex gap-2">
              <input
                type="text"
                value={manualIdInput}
                onChange={(e) => setManualIdInput(e.target.value)}
                placeholder="Pega la URL de Google Sheets o su ID..."
                className="flex-1 px-3 py-2 text-xs bg-[#faf8f5] border border-[#d6d1c7] rounded-xl focus:ring-2 focus:ring-[#3a6b5c]/20 focus:border-[#3a6b5c] focus:outline-none"
              />
              <button
                type="submit"
                disabled={!manualIdInput.trim() || isLoadingSheet}
                className="px-3.5 py-2 bg-[#3a6b5c] hover:bg-[#2d5649] text-white text-xs font-bold rounded-xl transition-colors cursor-pointer shrink-0 disabled:opacity-50"
              >
                Abrir
              </button>
            </div>
          </form>

          {/* Drive Spreadsheets List */}
          <div className="bg-white rounded-2xl border border-[#e3e0d8] p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-serif-title font-bold text-base text-[#1f1e1c]">
                Tus Hojas en Google Drive
              </h3>
              <button
                type="button"
                onClick={loadDriveFiles}
                disabled={isLoadingFiles}
                className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-[#44403c] bg-[#faf8f5] hover:bg-[#f1eee8] border border-[#d6d1c7] rounded-lg transition-colors cursor-pointer"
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
                placeholder="Filtrar hojas de cálculo..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#faf8f5] border border-[#d6d1c7] rounded-lg focus:ring-2 focus:ring-[#6d3b47]/20 focus:border-[#6d3b47] focus:outline-none"
              />
              <Search className="w-3.5 h-3.5 text-[#78716c] absolute left-2.5 top-2" />
            </div>

            <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
              {isLoadingFiles && driveFiles.length === 0 ? (
                <p className="text-xs text-[#78716c] py-6 text-center">
                  Cargando hojas de cálculo desde Drive...
                </p>
              ) : filteredDriveFiles.length === 0 ? (
                <p className="text-xs text-[#78716c] py-6 text-center">
                  No se encontraron hojas de cálculo en Drive.
                </p>
              ) : (
                filteredDriveFiles.map((file) => {
                  const isActive = sheetConfig?.spreadsheetId === file.id;
                  return (
                    <button
                      key={file.id}
                      type="button"
                      onClick={() => loadSelectedSheet(file.id)}
                      className={`w-full text-left p-3 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-2 ${
                        isActive
                          ? 'bg-[#eef5f2] border-[#3a6b5c] ring-1 ring-[#3a6b5c]'
                          : 'bg-[#faf8f5] border-[#e3e0d8] hover:border-[#d6d1c7]'
                      }`}
                    >
                      <div className="min-w-0">
                        <span className="text-xs font-bold text-[#1f1e1c] block truncate">
                          {file.name}
                        </span>
                        {file.modifiedTime && (
                          <span className="text-[10px] text-[#78716c] font-mono">
                            Modificado: {new Date(file.modifiedTime).toLocaleDateString('es-EC')}
                          </span>
                        )}
                      </div>
                      <FileSpreadsheet
                        className={`w-4 h-4 shrink-0 ${
                          isActive ? 'text-[#2d5649]' : 'text-[#78716c]'
                        }`}
                      />
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Active Spreadsheet Preview & Sync Controls (7 cols) */}
        <div className="lg:col-span-7 space-y-5">
          {!activeMetadata ? (
            <div className="bg-white rounded-2xl border border-[#e3e0d8] p-10 text-center space-y-2">
              <Table2 className="w-8 h-8 text-[#a8a29e] mx-auto" />
              <h3 className="font-serif-title text-lg font-bold text-[#1f1e1c]">
                Selecciona o crea una hoja de cálculo
              </h3>
              <p className="text-xs text-[#57534e] max-w-md mx-auto">
                Elige una hoja de tu lista de Google Drive o crea una nueva hoja de pedidos de La Viña Dulce para ver sus pestañas y sincronizar pedidos.
              </p>
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-[#e3e0d8] p-5 sm:p-6 space-y-4">
              {/* Active Sheet Title & External Link */}
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#ece9e2] pb-4">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#6d3b47]">
                    Hoja Seleccionada
                  </span>
                  <h3 className="font-serif-title text-xl font-bold text-[#1f1e1c]">
                    {activeMetadata.title}
                  </h3>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={isLoadingSheet}
                    onClick={() =>
                      loadSelectedSheet(activeMetadata.spreadsheetId, sheetConfig?.sheetTitle)
                    }
                    className="flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#44403c] bg-[#faf8f5] hover:bg-[#f1eee8] border border-[#d6d1c7] rounded-lg transition-colors cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isLoadingSheet ? 'animate-spin' : ''}`} />
                    <span>Recargar</span>
                  </button>
                  <a
                    href={activeMetadata.spreadsheetUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#2d5649] bg-[#eef5f2] hover:bg-[#dfeee8] border border-[#c8ded6] rounded-lg transition-colors"
                  >
                    <span>Abrir en Sheets</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>

              {/* Dynamic Sheet Tabs */}
              <div className="space-y-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#57534e] block">
                  Pestañas disponibles ({activeMetadata.sheets.length}):
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {activeMetadata.sheets.map((tab) => {
                    const isCurrentTab = sheetConfig?.sheetTitle === tab.title;
                    return (
                      <button
                        key={tab.sheetId}
                        type="button"
                        onClick={() => handleSelectTab(tab.title)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                          isCurrentTab
                            ? 'bg-[#6d3b47] text-white'
                            : 'bg-[#faf8f5] text-[#44403c] hover:bg-[#f1eee8] border border-[#e3e0d8]'
                        }`}
                      >
                        {tab.title}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Sync & Import Action Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 p-3.5 bg-[#faf8f5] rounded-xl border border-[#e3e0d8]">
                <div className="text-xs text-[#44403c]">
                  <strong className="text-[#1f1e1c] block">
                    Sincronización de Pedidos ({sheetConfig?.sheetTitle})
                  </strong>
                  <span>
                    {sheetRows.length} fila(s) leída(s) · {orders.length} pedido(s) local(es)
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={isSyncing || sheetRows.length < 2}
                    onClick={handleImportFromSheet}
                    className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#44403c] bg-white hover:bg-[#f1eee8] border border-[#d6d1c7] rounded-xl transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <DownloadCloud className="w-3.5 h-3.5 text-[#3a6b5c]" />
                    <span>Importar desde Hoja</span>
                  </button>
                  <button
                    type="button"
                    disabled={isSyncing}
                    onClick={() =>
                      requestSyncAllOrders(orders, () => {
                        if (sheetConfig) {
                          loadSelectedSheet(sheetConfig.spreadsheetId, sheetConfig.sheetTitle);
                        }
                      })
                    }
                    className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-[#3a6b5c] hover:bg-[#2d5649] rounded-xl transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <UploadCloud className="w-3.5 h-3.5" />
                    <span>Sincronizar {orders.length} Pedidos</span>
                  </button>
                </div>
              </div>

              {/* Live Table Preview */}
              <div className="border border-[#e3e0d8] rounded-xl overflow-hidden">
                <div className="max-h-96 overflow-auto">
                  {isLoadingSheet ? (
                    <div className="p-8 text-center text-xs text-[#78716c]">
                      Cargando datos de la hoja...
                    </div>
                  ) : sheetRows.length === 0 ? (
                    <div className="p-8 text-center text-xs text-[#78716c]">
                      Esta pestaña está vacía. Usa &quot;Sincronizar {orders.length} Pedidos&quot; para cargar las notas de pedido.
                    </div>
                  ) : (
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="bg-[#faf8f5] border-b border-[#e3e0d8] sticky top-0">
                        <tr>
                          {sheetRows[0].map((headerCell, idx) => (
                            <th
                              key={idx}
                              className="px-3 py-2 font-bold text-[#1f1e1c] whitespace-nowrap border-r border-[#ece9e2] last:border-r-0"
                            >
                              {headerCell || `Col ${idx + 1}`}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#ece9e2]">
                        {sheetRows.slice(1).map((row, rIdx) => (
                          <tr key={rIdx} className="hover:bg-[#faf8f5]/70">
                            {sheetRows[0].map((_, cIdx) => (
                              <td
                                key={cIdx}
                                className="px-3 py-2 text-[#44403c] whitespace-nowrap border-r border-[#ece9e2] last:border-r-0 max-w-[220px] truncate"
                                title={row[cIdx] || ''}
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
    </div>
  );
};
