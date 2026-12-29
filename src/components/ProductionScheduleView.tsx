import React, { useState, useMemo } from 'react';
import { Order, OrderStatus, CakeShape } from '../types/order';
import { STATUS_LABELS } from '../data/constants';
import { UserRole } from '../services/sessionAuth';
import { useGoogleSheets } from '../context/GoogleSheetsContext';
import { GoogleSignInButton } from './GoogleSignInButton';
import {
  buildProductionWhatsAppText,
  generateProductionPdf,
  downloadProductionPdf,
  openWhatsAppWithText,
  GeneratedProductionPdf,
} from '../utils/productionPdf';
import {
  Calendar,
  Clock,
  RefreshCw,
  Copy,
  Check,
  Printer,
  FileSpreadsheet,
  ClipboardList,
  Cake,
  Layers,
  FileText,
  Download,
  Send,
  X,
  Pencil,
} from 'lucide-react';

interface ProductionScheduleViewProps {
  localOrders: Order[];
  isLoadingOrders?: boolean;
  userRole: UserRole;
  onUpdateOrderStatus: (orderId: string, newStatus: OrderStatus, comment: string) => void;
  onEditOrder?: (order: Order) => void;
}

type DateFilterMode = 'all' | 'today' | 'tomorrow' | 'week' | 'specific';

function toLocalDateStr(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatDisplayDate(dateStr: string): string {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr || 'Sin fecha';
  const [y, m, d] = dateStr.split('-');
  return `${d}/${m}/${y}`;
}

function pluralizeShape(shape: CakeShape, count: number): string {
  if (shape === 'Pisos') return 'de Pisos';
  if (shape === 'Corazón') return count === 1 ? 'Corazón' : 'Corazones';
  if (shape === 'Rectangular') return count === 1 ? 'Rectangular' : 'Rectangulares';
  if (shape === 'Cuadrado') return count === 1 ? 'Cuadrado' : 'Cuadrados';
  return count === 1 ? 'Redondo' : 'Redondos';
}

export const ProductionScheduleView: React.FC<ProductionScheduleViewProps> = ({
  localOrders,
  isLoadingOrders = false,
  userRole,
  onUpdateOrderStatus,
  onEditOrder,
}) => {
  const isAdmin = userRole === 'admin';
  const isProduccion = userRole === 'produccion';
  const canEditOrders = userRole === 'admin' || userRole === 'vendedor';
  const {
    isFirestoreConnected,
    hasSheetsAccess,
    isLoggingIn,
    authError,
    handleLogin,
    sheetConfig,
    isSyncing,
    syncMasterOrdersToSheets,
  } = useGoogleSheets();

  const todayStr = useMemo(() => toLocalDateStr(new Date()), []);
  const tomorrowStr = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return toLocalDateStr(d);
  }, []);
  const weekEndStr = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + 6);
    return toLocalDateStr(d);
  }, []);

  const [dateFilter, setDateFilter] = useState<DateFilterMode>('all');
  const [specificDate, setSpecificDate] = useState<string>(todayStr);
  const [copiedWhatsApp, setCopiedWhatsApp] = useState<boolean>(false);
  const [generatedPdf, setGeneratedPdf] = useState<GeneratedProductionPdf | null>(null);
  const [showPdfModal, setShowPdfModal] = useState<boolean>(false);
  const [pdfFeedback, setPdfFeedback] = useState<string | null>(null);
  const [isSendingPdf, setIsSendingPdf] = useState<boolean>(false);

  const combinedOrders = localOrders;

  // Sort chronologically by fechaEntrega and horaEntrega (closest upcoming first)
  const sortedOrders = useMemo(() => {
    return [...combinedOrders].sort((a, b) => {
      const aDate = a.deliveryDate || '9999-12-31';
      const bDate = b.deliveryDate || '9999-12-31';
      if (aDate !== bDate) return aDate.localeCompare(bDate);
      const aTime = a.deliveryTime || '23:59';
      const bTime = b.deliveryTime || '23:59';
      return aTime.localeCompare(bTime);
    });
  }, [combinedOrders]);

  // Apply date filter
  const filteredOrders = useMemo(() => {
    return sortedOrders.filter((ord) => {
      const d = ord.deliveryDate || '';
      if (dateFilter === 'today') return d === todayStr;
      if (dateFilter === 'tomorrow') return d === tomorrowStr;
      if (dateFilter === 'week') return d >= todayStr && d <= weekEndStr;
      if (dateFilter === 'specific') return !specificDate || d === specificDate;
      return true;
    });
  }, [sortedOrders, dateFilter, todayStr, tomorrowStr, weekEndStr, specificDate]);

  // Active production orders (exclude cancelled from cake/mold totals)
  const activeFilteredOrders = useMemo(
    () => filteredOrders.filter((o) => o.status !== 'cancelado'),
    [filteredOrders]
  );

  // Operational summaries (no prices)
  const summaryStats = useMemo(() => {
    let totalPasteles = 0;
    let totalPorciones = 0;
    const shapeCounts: Partial<Record<CakeShape, number>> = {};
    const specificMoldCounts = new Map<string, number>();
    const doughCounts = new Map<string, number>();

    for (const ord of activeFilteredOrders) {
      const qty = Math.max(1, Number(ord.cake.cakeCount) || 1);
      const portions = Math.max(0, Number(ord.cake.portions) || 0);
      totalPasteles += qty;
      totalPorciones += portions;

      const shape = ord.cake.shape || 'Redondo';
      shapeCounts[shape] = (shapeCounts[shape] || 0) + qty;

      const moldTokens = (ord.cake.moldType || shape)
        .split(',')
        .map((m) => m.trim())
        .filter(Boolean);
      if (moldTokens.length === 0) {
        specificMoldCounts.set(shape, (specificMoldCounts.get(shape) || 0) + qty);
      } else {
        for (const m of moldTokens) {
          specificMoldCounts.set(m, (specificMoldCounts.get(m) || 0) + qty);
        }
      }

      const doughLabel =
        ord.cake.dough === 'Otra' && ord.cake.customDoughText
          ? ord.cake.customDoughText
          : ord.cake.dough;
      doughCounts.set(doughLabel, (doughCounts.get(doughLabel) || 0) + qty);
    }

    const shapeEntries = (Object.entries(shapeCounts) as [CakeShape, number][])
      .filter(([, count]) => count > 0)
      .sort((a, b) => b[1] - a[1]);

    const shapeSummaryText =
      shapeEntries.length > 0
        ? shapeEntries
            .map(
              ([shape, count]) =>
                `${count} ${count === 1 ? 'Molde' : 'Moldes'} ${pluralizeShape(shape, count)}`
            )
            .join(', ')
        : 'Sin moldes requeridos';

    const headline = `Total: ${totalPasteles} ${totalPasteles === 1 ? 'pastel' : 'pasteles'} — ${shapeSummaryText}`;

    return {
      totalPasteles,
      totalPorciones,
      shapeSummaryText,
      headline,
      specificMolds: Array.from(specificMoldCounts.entries()).sort((a, b) => b[1] - a[1]),
      doughs: Array.from(doughCounts.entries()).sort((a, b) => b[1] - a[1]),
    };
  }, [activeFilteredOrders]);

  const filterLabel = useMemo(() => {
    if (dateFilter === 'today') return `Hoy (${formatDisplayDate(todayStr)})`;
    if (dateFilter === 'tomorrow') return `Mañana (${formatDisplayDate(tomorrowStr)})`;
    if (dateFilter === 'week')
      return `Esta semana (${formatDisplayDate(todayStr)} - ${formatDisplayDate(weekEndStr)})`;
    if (dateFilter === 'specific') return `Fecha: ${formatDisplayDate(specificDate)}`;
    return 'Todos los pedidos (Orden cronológico)';
  }, [dateFilter, todayStr, tomorrowStr, weekEndStr, specificDate]);

  const createCurrentPdf = (): GeneratedProductionPdf => {
    const fileDateTag =
      dateFilter === 'today'
        ? todayStr
        : dateFilter === 'tomorrow'
        ? tomorrowStr
        : dateFilter === 'specific' && specificDate
        ? specificDate
        : todayStr;

    return generateProductionPdf({
      orders: filteredOrders,
      filterLabel,
      summaryHeadline: summaryStats.headline,
      totalPorciones: summaryStats.totalPorciones,
      fileDateTag,
    });
  };

  const handleCopyForWhatsApp = async () => {
    const reportText = buildProductionWhatsAppText({
      orders: filteredOrders,
      filterLabel,
      summaryHeadline: summaryStats.headline,
      totalPorciones: summaryStats.totalPorciones,
    });

    try {
      await navigator.clipboard.writeText(reportText);
      setCopiedWhatsApp(true);
      setTimeout(() => setCopiedWhatsApp(false), 3000);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = reportText;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopiedWhatsApp(true);
      setTimeout(() => setCopiedWhatsApp(false), 3000);
    }
  };

  const handleOpenPdfModal = () => {
    const pdf = createCurrentPdf();
    setGeneratedPdf(pdf);
    setPdfFeedback(null);
    setShowPdfModal(true);
  };

  const handlePrintWorksheet = () => {
    setShowPdfModal(false);
    setTimeout(() => {
      window.print();
    }, 60);
  };

  const handleDownloadPdf = (existingPdf?: GeneratedProductionPdf | null) => {
    const pdf = existingPdf || createCurrentPdf();
    setGeneratedPdf(pdf);
    downloadProductionPdf(pdf.blob, pdf.fileName);
    setPdfFeedback(`PDF descargado: ${pdf.fileName}`);
  };

  const handleSendPdfToWhatsApp = async (existingPdf?: GeneratedProductionPdf | null) => {
    setIsSendingPdf(true);
    setPdfFeedback(null);
    try {
      const pdf = existingPdf || createCurrentPdf();
      setGeneratedPdf(pdf);

      const waText = buildProductionWhatsAppText({
        orders: filteredOrders,
        filterLabel,
        summaryHeadline: summaryStats.headline,
        totalPorciones: summaryStats.totalPorciones,
        pdfFileName: pdf.fileName,
      });

      const canNativeShareFile =
        typeof navigator !== 'undefined' &&
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: [pdf.file] });

      if (canNativeShareFile) {
        try {
          await navigator.share({
            files: [pdf.file],
            title: 'Tabulación Producción — La Viña Dulce',
            text: waText,
          });
          setPdfFeedback(`PDF compartido (${pdf.fileName}).`);
          return;
        } catch (err) {
          if (err instanceof Error && err.name === 'AbortError') {
            return;
          }
          // Fall through to download + WhatsApp web link
        }
      }

      downloadProductionPdf(pdf.blob, pdf.fileName);
      openWhatsAppWithText(
        `${waText}\n\n📎 *Adjunto:* ${pdf.fileName} (descargado en este dispositivo para enviar en el chat).`
      );
      setPdfFeedback(
        `PDF descargado (${pdf.fileName}). Se abrió WhatsApp para que adjuntes el archivo.`
      );
    } finally {
      setIsSendingPdf(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-4 sm:space-y-6">
      {/* Print-Only Worksheet Header */}
      <div className="hidden print-only border-b-2 border-black pb-3 mb-4">
        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-xl font-bold uppercase tracking-wide">
              La Viña Dulce — Hoja de Trabajo de Producción
            </h1>
            <p className="text-xs mt-0.5">
              Filtro aplicado: <strong>{filterLabel}</strong>
            </p>
          </div>
          <div className="text-right text-xs font-mono">
            <div>Impreso: {new Date().toLocaleString('es-EC')}</div>
            <div>Pedidos listados: {filteredOrders.length}</div>
          </div>
        </div>
        <div className="mt-2 p-2 border border-black bg-stone-100 text-xs font-bold">
          {summaryStats.headline} · Total Porciones: {summaryStats.totalPorciones}
        </div>
      </div>

      {/* Top Header & Quick Actions (hidden when printing) */}
      <div className="bg-white/90 backdrop-blur-md rounded-2xl border border-[#cfcbe0] p-4 sm:p-6 space-y-4 sm:space-y-5 no-print shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#e7e5f2] pb-4 sm:pb-5">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#3e3a52]">
              <span className="inline-flex items-center gap-1.5 font-bold uppercase tracking-wider text-[#186053]">
                <ClipboardList className="w-3.5 h-3.5" />
                <span>Área de Taller y Pastelería</span>
              </span>
              {isFirestoreConnected && (
                <>
                  <span aria-hidden="true" className="text-[#9b95ad]">·</span>
                  <span className="inline-flex items-center gap-1 font-medium text-[#3e3a52]">
                    <FileSpreadsheet className="w-3.5 h-3.5 text-[#186053]" />
                    <span>
                      Base de Datos en Tiempo Real
                      {hasSheetsAccess && sheetConfig ? ` · Respaldo: ${sheetConfig.spreadsheetTitle}` : ''}
                    </span>
                  </span>
                </>
              )}
            </div>
            <h2 className="font-serif-title text-xl sm:text-2xl font-bold text-[#1a1826] mt-1">
              Tabulación Producción
            </h2>
            <p className="text-xs sm:text-sm text-[#3e3a52] mt-0.5 leading-snug">
              Pedidos ordenados cronológicamente por fecha y hora de entrega. Los cambios de estado se guardan en vivo y se reflejan en Sheets.
            </p>
          </div>

          {/* Envío Rápido a Producción + Google Sheets Backup */}
          <div className="grid grid-cols-1 min-[420px]:grid-cols-2 lg:flex lg:flex-wrap lg:items-center gap-2 w-full lg:w-auto">
            {hasSheetsAccess && localOrders.length > 0 && (
              <button
                type="button"
                disabled={isSyncing || isLoadingOrders}
                onClick={() => syncMasterOrdersToSheets(localOrders)}
                className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 py-2 text-xs font-semibold text-[#1a1826] bg-[#f7f6fc] hover:bg-[#eeecf7] border border-[#cfcbe0] rounded-xl transition-colors cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                <span>{isSyncing ? 'Respaldando...' : 'Respaldar en Sheets'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleCopyForWhatsApp}
              className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 py-2 text-xs font-bold text-[#186053] bg-[#ecf7f4] hover:bg-[#ddf1eb] border border-[#a7d6c8] rounded-xl transition-colors cursor-pointer"
            >
              {copiedWhatsApp ? (
                <>
                  <Check className="w-4 h-4" />
                  <span>¡Copiado!</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" />
                  <span>Copiar texto WhatsApp</span>
                </>
              )}
            </button>

            <button
              type="button"
              disabled={isSendingPdf}
              onClick={() => handleSendPdfToWhatsApp()}
              className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 text-xs font-bold text-white bg-[#186053] hover:bg-[#124b40] rounded-xl transition-colors cursor-pointer disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
              <span>{isSendingPdf ? 'Generando PDF...' : 'Enviar PDF por WhatsApp'}</span>
            </button>

            <button
              type="button"
              onClick={handleOpenPdfModal}
              className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 text-xs font-bold text-white bg-[#6d28a6] hover:bg-[#561e85] rounded-xl transition-colors cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Imprimir / PDF</span>
            </button>
          </div>
        </div>

        {pdfFeedback && (
          <div className="p-3 bg-[#ecf7f4] border border-[#a7d6c8] rounded-xl flex items-center justify-between gap-2 text-xs text-[#186053]">
            <div className="flex items-center gap-2 font-medium">
              <FileText className="w-4 h-4 shrink-0" />
              <span>{pdfFeedback}</span>
            </div>
            <button
              type="button"
              onClick={() => setPdfFeedback(null)}
              aria-label="Cerrar aviso"
              className="min-w-[36px] min-h-[36px] flex items-center justify-center hover:bg-[#ddf1eb] rounded-md cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Cloud Database Sign-In prompt if not yet connected */}
        {!isFirestoreConnected && (
          <div className="p-3.5 sm:p-4 bg-[#f7f6fc] border border-[#cfcbe0] rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-[#3e3a52] space-y-0.5">
              <strong className="text-[#1a1826] flex items-center gap-1.5">
                <FileSpreadsheet className="w-4 h-4 text-[#186053] shrink-0" />
                <span>Conectar con Google para ver pedidos en tiempo real</span>
              </strong>
              <span className="block text-[11px] text-[#3e3a52]">
                Inicia sesión con la cuenta de Google autorizada para consultar y actualizar la cola de producción en vivo.
              </span>
              {authError && (
                <span className="block text-rose-800 font-medium pt-0.5">{authError}</span>
              )}
            </div>
            <div className="shrink-0 w-full sm:w-auto">
              <GoogleSignInButton onClick={handleLogin} isLoading={isLoggingIn} />
            </div>
          </div>
        )}

        {/* Date Filter Controls */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-[#3e3a52] mr-1 flex items-center gap-1.5 w-full sm:w-auto mb-1 sm:mb-0">
              <Calendar className="w-3.5 h-3.5 text-[#6d28a6]" />
              <span>Entrega:</span>
            </span>

            {[
              { id: 'today' as const, label: 'Hoy' },
              { id: 'tomorrow' as const, label: 'Mañana' },
              { id: 'week' as const, label: 'Esta semana' },
              { id: 'specific' as const, label: 'Fecha específica' },
              { id: 'all' as const, label: 'Todos' },
            ].map((btn) => {
              const isActive = dateFilter === btn.id;
              return (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => setDateFilter(btn.id)}
                  className={`min-h-[40px] px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[#6d28a6] text-white border-[#6d28a6]'
                      : 'bg-[#f7f6fc] text-[#1a1826] border-[#cfcbe0] hover:bg-[#eeecf7]'
                  }`}
                >
                  {btn.label}
                </button>
              );
            })}

            {dateFilter === 'specific' && (
              <input
                type="date"
                value={specificDate}
                onChange={(e) => setSpecificDate(e.target.value)}
                className="min-h-[40px] px-3 py-1.5 text-xs bg-white border border-[#cfcbe0] rounded-lg focus:ring-2 focus:ring-[#6d28a6]/25 focus:border-[#6d28a6] focus:outline-none font-mono text-[#1a1826]"
              />
            )}
          </div>

          <span className="text-xs font-medium text-[#3e3a52]">
            Mostrando <strong>{filteredOrders.length}</strong> pedido(s) · {filterLabel}
          </span>
        </div>
      </div>

      {/* Top Operational Summary Cards (NO prices) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-4 no-print">
        <div className="bg-white/90 backdrop-blur-md rounded-xl border border-[#cfcbe0] p-4 sm:p-5 space-y-1.5 md:col-span-1 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#3e3a52]">
              Resumen Total de Pasteles
            </span>
            <Cake className="w-4 h-4 text-[#6d28a6]" />
          </div>
          <div className="text-2xl font-bold font-mono text-[#1a1826]">
            {summaryStats.totalPasteles} {summaryStats.totalPasteles === 1 ? 'pastel' : 'pasteles'}
          </div>
          <p className="text-xs font-semibold text-[#6d28a6] leading-snug">
            {summaryStats.headline}
          </p>
        </div>

        <div className="bg-white/90 backdrop-blur-md rounded-xl border border-[#cfcbe0] p-4 sm:p-5 space-y-2 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#3e3a52]">
              Moldes Requeridos en Taller
            </span>
            <Layers className="w-4 h-4 text-[#186053]" />
          </div>
          {summaryStats.specificMolds.length === 0 ? (
            <p className="text-xs text-[#544f69]">Sin moldes pendientes para este filtro.</p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {summaryStats.specificMolds.map(([moldName, count]) => (
                <span
                  key={moldName}
                  className="inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold bg-[#ecf7f4] text-[#186053] border border-[#a7d6c8] rounded-md"
                >
                  <span>{moldName}</span>
                  <span className="font-mono font-bold">×{count}</span>
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white/90 backdrop-blur-md rounded-xl border border-[#cfcbe0] p-4 sm:p-5 space-y-2 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#3e3a52]">
              Porciones & Masas
            </span>
            <Clock className="w-4 h-4 text-[#186053]" />
          </div>
          <div className="text-2xl font-bold font-mono text-[#186053]">
            {summaryStats.totalPorciones} porciones
          </div>
          <div className="flex flex-wrap gap-1.5">
            {summaryStats.doughs.map(([doughName, count]) => (
              <span
                key={doughName}
                className="text-[11px] font-medium px-2 py-0.5 bg-[#f7f6fc] text-[#1a1826] border border-[#cfcbe0] rounded"
              >
                {doughName}: <strong className="font-mono">{count}</strong>
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Empty State */}
      {filteredOrders.length === 0 ? (
        <div className="bg-white/90 backdrop-blur-md rounded-2xl border border-[#cfcbe0] p-8 sm:p-12 text-center space-y-2 shadow-xs">
          <ClipboardList className="w-8 h-8 text-[#6d6882] mx-auto" />
          <h3 className="font-serif-title text-lg font-bold text-[#1a1826]">
            No hay pedidos programados para esta fecha
          </h3>
          <p className="text-xs text-[#3e3a52]">
            Cambia el filtro de fecha o actualiza desde Google Sheets para ver más pedidos.
          </p>
        </div>
      ) : (
        <>
          {/* MOBILE-FIRST CARD VIEW (< md, hidden on print) */}
          <div className="md:hidden space-y-3 no-print">
            {filteredOrders.map((order) => {
              const statusMeta = STATUS_LABELS[order.status] || {
                label: order.status,
                colorClass: 'text-stone-800 bg-stone-100 border-stone-300',
              };
              const doughDisplay =
                order.cake.dough === 'Otra' && order.cake.customDoughText
                  ? order.cake.customDoughText
                  : order.cake.dough;

              const extrasList: string[] = [];
              if (order.cake.hasEdiblePaper) extrasList.push('Papel comestible');
              if (order.cake.hasTopper) extrasList.push('Topper');
              if (order.cake.hasCustomTopper) {
                extrasList.push(order.cake.customTopperText || 'Topper especial');
              }

              return (
                <article
                  key={`mobile-${order.id}`}
                  className="bg-white/92 backdrop-blur-md rounded-2xl border border-[#cfcbe0] overflow-hidden shadow-xs"
                >
                  {/* Card Top Strip: Order Number + Delivery Date/Time + Status */}
                  <div className="bg-[#f7f6fc] border-b border-[#dcd9ea] px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span className="font-mono font-bold text-sm text-[#6d28a6] bg-[#f4effc] border border-[#dfd2f4] px-2 py-0.5 rounded-md tabular-nums">
                        Nº {order.orderNumber}
                      </span>
                      <span className="font-mono text-xs font-bold text-[#1a1826] tabular-nums">
                        {formatDisplayDate(order.deliveryDate)} · {order.deliveryTime || '--:--'}
                      </span>
                    </div>
                    <span
                      className={`inline-block px-2 py-0.5 rounded border text-[11px] font-bold ${statusMeta.colorClass}`}
                    >
                      {statusMeta.label}
                    </span>
                  </div>

                  <div className="p-4 space-y-3">
                    {/* Customer & Occasion */}
                    <div>
                      <h3 className="text-base font-bold text-[#1a1826] leading-snug">
                        {order.customer.name}
                      </h3>
                      <p className="text-xs font-medium text-[#3e3a52] mt-0.5">
                        {order.cake.occasion}
                      </p>
                    </div>

                    {/* Workshop Spec Grid: Molde, Cantidad, Porciones */}
                    <div className="grid grid-cols-3 gap-2 bg-[#f7f6fc] border border-[#dcd9ea] rounded-xl p-3 text-xs">
                      <div className="col-span-3 sm:col-span-1 border-b border-[#dcd9ea] pb-2 mb-1">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-[#544f69] block">
                          Molde &amp; Masa
                        </span>
                        <span className="font-bold text-[#186053] text-sm block mt-0.5">
                          {order.cake.shape}
                          {order.cake.moldType && order.cake.moldType !== order.cake.shape
                            ? ` · ${order.cake.moldType}`
                            : ''}
                        </span>
                        <span className="text-xs text-[#3e3a52] block mt-0.5">
                          Masa: <strong>{doughDisplay}</strong>
                        </span>
                      </div>

                      <div className="col-span-1">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-[#544f69] block">
                          Cantidad
                        </span>
                        <span className="font-mono font-bold text-base text-[#1a1826] tabular-nums">
                          {order.cake.cakeCount}
                        </span>
                      </div>

                      <div className="col-span-2">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-[#544f69] block">
                          Porciones
                        </span>
                        <span className="font-mono font-bold text-base text-[#6d28a6] tabular-nums">
                          {order.cake.portions} porc.
                        </span>
                      </div>
                    </div>

                    {/* Rellenos */}
                    <div className="space-y-1">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[#3e3a52] block">
                        Rellenos:
                      </span>
                      {order.cake.fillings && order.cake.fillings.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5">
                          {order.cake.fillings.map((filling) => (
                            <span
                              key={filling}
                              className="inline-block px-2.5 py-1 text-xs font-semibold bg-[#ecf7f4] text-[#186053] border border-[#bfe2d8] rounded-md"
                            >
                              {filling}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="text-xs text-[#544f69] italic">Sin especificar</span>
                      )}
                    </div>

                    {/* Decorado */}
                    <div className="bg-[#f7f6fc] border border-[#dcd9ea] rounded-xl p-3 space-y-1 text-xs">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#544f69] block">
                        Decorado &amp; Detalles
                      </span>
                      {order.cake.decorationNotes && (
                        <p className="text-[#1a1826] leading-relaxed">
                          {order.cake.decorationNotes}
                        </p>
                      )}
                      {order.cake.cakeMessage && (
                        <p className="font-semibold text-[#6d28a6]">
                          Texto en torta: &ldquo;{order.cake.cakeMessage}&rdquo;
                        </p>
                      )}
                      {extrasList.length > 0 && (
                        <p className="text-[#3e3a52]">
                          <strong>Extras:</strong> {extrasList.join(', ')}
                        </p>
                      )}
                      {!order.cake.decorationNotes &&
                        !order.cake.cakeMessage &&
                        extrasList.length === 0 && (
                          <span className="text-[#544f69] italic">Estándar taller</span>
                        )}
                    </div>

                    {order.status === 'cancelado' && order.cancellationReason && (
                      <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-xl text-[11px] text-rose-800 space-y-0.5">
                        <span className="font-bold block">
                          Motivo anulación: {order.cancellationReason}
                        </span>
                        {order.vendedor && (
                          <span className="block text-[10px]">
                            Vendedor original: {order.vendedor}
                          </span>
                        )}
                      </div>
                    )}

                    {/* Status Control & Role-Based Edit Button */}
                    <div className="pt-1 space-y-2.5">
                      {isAdmin && (
                        <div>
                          <label className="text-[11px] font-bold uppercase tracking-wider text-[#3e3a52] block mb-1">
                            Actualizar Estado
                          </label>
                          <select
                            aria-label={`Cambiar estado de pedido ${order.orderNumber}`}
                            value={order.status}
                            onChange={(e) => {
                              const nextStatus = e.target.value as OrderStatus;
                              const nextLabel = STATUS_LABELS[nextStatus]?.label || nextStatus;
                              onUpdateOrderStatus(
                                order.id,
                                nextStatus,
                                `Estado actualizado a ${nextLabel} desde Tabulación Producción.`
                              );
                            }}
                            className="w-full min-h-[44px] px-3 py-2 text-sm font-semibold bg-[#f7f6fc] border border-[#cfcbe0] rounded-xl text-[#1a1826] focus:outline-none focus:border-[#186053] cursor-pointer"
                          >
                            {Object.entries(STATUS_LABELS).map(([key, meta]) => (
                              <option key={key} value={key}>
                                {meta.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}

                      {isProduccion && order.status !== 'cancelado' && order.status !== 'entregado' && (
                        <div>
                          <span className="text-[11px] font-bold uppercase tracking-wider text-[#3e3a52] block mb-1">
                            Cambiar Estado (Taller)
                          </span>
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              disabled={order.status === 'en_produccion'}
                              onClick={() =>
                                onUpdateOrderStatus(
                                  order.id,
                                  'en_produccion',
                                  'Estado actualizado a En Producción por Taller.'
                                )
                              }
                              className={`min-h-[42px] px-3 py-2 text-xs font-bold rounded-xl border transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-default ${
                                order.status === 'en_produccion'
                                  ? 'bg-[#fef3c7] text-[#92400e] border-[#f59e0b]'
                                  : 'bg-[#f7f6fc] text-[#1a1826] border-[#cfcbe0] hover:bg-[#fef3c7]'
                              }`}
                            >
                              En producción
                            </button>
                            <button
                              type="button"
                              disabled={order.status === 'listo_despacho'}
                              onClick={() =>
                                onUpdateOrderStatus(
                                  order.id,
                                  'listo_despacho',
                                  'Estado actualizado a Listo por Taller.'
                                )
                              }
                              className={`min-h-[42px] px-3 py-2 text-xs font-bold rounded-xl border transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-default ${
                                order.status === 'listo_despacho'
                                  ? 'bg-[#dcfce7] text-[#166534] border-[#22c55e]'
                                  : 'bg-[#f7f6fc] text-[#1a1826] border-[#cfcbe0] hover:bg-[#dcfce7]'
                              }`}
                            >
                              Listo
                            </button>
                          </div>
                        </div>
                      )}

                      {canEditOrders && onEditOrder && order.status !== 'cancelado' && (
                        <button
                          type="button"
                          onClick={() => onEditOrder(order)}
                          className="w-full min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-bold text-[#6d28a6] bg-[#f4effc] hover:bg-[#e8dbfb] border border-[#dfd2f4] rounded-xl transition-colors cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>Editar Pedido</span>
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {/* DESKTOP & PRINT TABLE (md+ and always visible when printing, Zero prices) */}
          <div className="hidden md:block print:block bg-white/92 backdrop-blur-md rounded-2xl border border-[#cfcbe0] overflow-hidden print-table-card shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs production-print-table">
                <thead className="bg-[#f7f6fc] border-b border-[#dcd9ea] text-[#1a1826]">
                  <tr>
                    <th className="px-4 py-3 font-bold uppercase tracking-wider text-[11px] whitespace-nowrap">
                      Nº Pedido
                    </th>
                    <th className="px-4 py-3 font-bold uppercase tracking-wider text-[11px] whitespace-nowrap">
                      Fecha / Hora Entrega
                    </th>
                    <th className="px-4 py-3 font-bold uppercase tracking-wider text-[11px] whitespace-nowrap">
                      Cliente
                    </th>
                    <th className="px-4 py-3 font-bold uppercase tracking-wider text-[11px] whitespace-nowrap">
                      Molde
                    </th>
                    <th className="px-4 py-3 font-bold uppercase tracking-wider text-[11px] min-w-[140px]">
                      Rellenos
                    </th>
                    <th className="px-4 py-3 font-bold uppercase tracking-wider text-[11px] text-center whitespace-nowrap">
                      Cantidad
                    </th>
                    <th className="px-4 py-3 font-bold uppercase tracking-wider text-[11px] text-center whitespace-nowrap">
                      Porciones
                    </th>
                    <th className="px-4 py-3 font-bold uppercase tracking-wider text-[11px] min-w-[220px]">
                      Decorado
                    </th>
                    <th className="px-4 py-3 font-bold uppercase tracking-wider text-[11px] whitespace-nowrap">
                      Estado
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e7e5f2]">
                  {filteredOrders.map((order) => {
                    const statusMeta = STATUS_LABELS[order.status] || {
                      label: order.status,
                      colorClass: 'text-stone-800 bg-stone-100 border-stone-300',
                    };
                    const doughDisplay =
                      order.cake.dough === 'Otra' && order.cake.customDoughText
                        ? order.cake.customDoughText
                        : order.cake.dough;

                    const extrasList: string[] = [];
                    if (order.cake.hasEdiblePaper) extrasList.push('Papel comestible');
                    if (order.cake.hasTopper) extrasList.push('Topper');
                    if (order.cake.hasCustomTopper) {
                      extrasList.push(order.cake.customTopperText || 'Topper especial');
                    }

                    return (
                      <tr
                        key={order.id}
                        className="hover:bg-[#f7f6fc]/80 align-top transition-colors"
                      >
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <span className="font-mono font-bold text-[#6d28a6] text-xs tabular-nums">
                            Nº {order.orderNumber}
                          </span>
                        </td>

                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <div className="font-mono font-bold text-[#1a1826] text-xs tabular-nums">
                            {formatDisplayDate(order.deliveryDate)}
                          </div>
                          <div className="font-mono text-[#6d28a6] font-semibold text-xs mt-0.5 tabular-nums">
                            {order.deliveryTime || '--:--'}
                          </div>
                        </td>

                        <td className="px-4 py-3.5">
                          <div className="font-bold text-[#1a1826]">{order.customer.name}</div>
                          <div className="text-[11px] text-[#3e3a52] mt-0.5">
                            {order.cake.occasion}
                          </div>
                        </td>

                        <td className="px-4 py-3.5">
                          <div className="font-bold text-[#186053]">{order.cake.shape}</div>
                          {order.cake.moldType && (
                            <div className="text-[11px] text-[#3e3a52] mt-0.5">
                              {order.cake.moldType}
                            </div>
                          )}
                          <div className="text-[11px] text-[#3e3a52] mt-0.5">
                            Masa: {doughDisplay}
                          </div>
                        </td>

                        <td className="px-4 py-3.5">
                          {order.cake.fillings && order.cake.fillings.length > 0 ? (
                            <div className="flex flex-wrap gap-1">
                              {order.cake.fillings.map((filling) => (
                                <span
                                  key={filling}
                                  className="inline-block px-2 py-0.5 text-[11px] font-medium bg-[#f7f6fc] text-[#1a1826] border border-[#cfcbe0] rounded-md"
                                >
                                  {filling}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span className="text-[11px] text-[#544f69] italic">
                              Sin especificar
                            </span>
                          )}
                        </td>

                        <td className="px-4 py-3.5 text-center font-mono font-bold text-sm text-[#1a1826] tabular-nums">
                          {order.cake.cakeCount}
                        </td>

                        <td className="px-4 py-3.5 text-center font-mono font-bold text-sm text-[#6d28a6] tabular-nums">
                          {order.cake.portions}
                        </td>

                        <td className="px-4 py-3.5 space-y-1">
                          {order.cake.decorationNotes && (
                            <p className="text-[#1a1826] leading-relaxed">
                              {order.cake.decorationNotes}
                            </p>
                          )}
                          {order.cake.cakeMessage && (
                            <p className="text-[11px] font-semibold text-[#6d28a6]">
                              Texto en torta: &ldquo;{order.cake.cakeMessage}&rdquo;
                            </p>
                          )}
                          {extrasList.length > 0 && (
                            <p className="text-[11px] text-[#3e3a52]">
                              Extras: {extrasList.join(', ')}
                            </p>
                          )}
                          {!order.cake.decorationNotes &&
                            !order.cake.cakeMessage &&
                            extrasList.length === 0 && (
                              <span className="text-[11px] text-[#544f69] italic">
                                Estándar taller
                              </span>
                            )}
                        </td>

                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <span
                            className={`inline-block px-2 py-0.5 rounded border text-[11px] font-bold ${statusMeta.colorClass}`}
                          >
                            {statusMeta.label}
                          </span>
                          {order.status === 'cancelado' && order.cancellationReason && (
                            <p className="text-[10px] text-rose-800 mt-1 max-w-[180px] whitespace-normal leading-tight">
                              Motivo: {order.cancellationReason}
                            </p>
                          )}

                          {isAdmin && (
                            <div className="mt-1.5 no-print">
                              <select
                                aria-label={`Cambiar estado de pedido ${order.orderNumber}`}
                                value={order.status}
                                onChange={(e) => {
                                  const nextStatus = e.target.value as OrderStatus;
                                  const nextLabel = STATUS_LABELS[nextStatus]?.label || nextStatus;
                                  onUpdateOrderStatus(
                                    order.id,
                                    nextStatus,
                                    `Estado actualizado a ${nextLabel} desde Tabulación Producción.`
                                  );
                                }}
                                className="px-2 py-1 text-[11px] bg-[#f7f6fc] border border-[#cfcbe0] rounded-md text-[#1a1826] focus:outline-none focus:border-[#186053] cursor-pointer"
                              >
                                {Object.entries(STATUS_LABELS).map(([key, meta]) => (
                                  <option key={key} value={key}>
                                    {meta.label}
                                  </option>
                                ))}
                              </select>
                            </div>
                          )}

                          {isProduccion && order.status !== 'cancelado' && order.status !== 'entregado' && (
                            <div className="mt-1.5 flex items-center gap-1 no-print">
                              <button
                                type="button"
                                disabled={order.status === 'en_produccion'}
                                onClick={() =>
                                  onUpdateOrderStatus(
                                    order.id,
                                    'en_produccion',
                                    'Estado actualizado a En Producción por Taller.'
                                  )
                                }
                                className={`px-2 py-1 text-[11px] font-semibold rounded border transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-default ${
                                  order.status === 'en_produccion'
                                    ? 'bg-[#fef3c7] text-[#92400e] border-[#f59e0b]'
                                    : 'bg-[#f7f6fc] text-[#1a1826] border-[#cfcbe0] hover:bg-[#fef3c7]'
                                }`}
                              >
                                En producción
                              </button>
                              <button
                                type="button"
                                disabled={order.status === 'listo_despacho'}
                                onClick={() =>
                                  onUpdateOrderStatus(
                                    order.id,
                                    'listo_despacho',
                                    'Estado actualizado a Listo por Taller.'
                                  )
                                }
                                className={`px-2 py-1 text-[11px] font-semibold rounded border transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-default ${
                                  order.status === 'listo_despacho'
                                    ? 'bg-[#dcfce7] text-[#166534] border-[#22c55e]'
                                    : 'bg-[#f7f6fc] text-[#1a1826] border-[#cfcbe0] hover:bg-[#dcfce7]'
                                }`}
                              >
                                Listo
                              </button>
                            </div>
                          )}

                          {canEditOrders && onEditOrder && order.status !== 'cancelado' && (
                            <div className="mt-1.5 no-print">
                              <button
                                type="button"
                                onClick={() => onEditOrder(order)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-[#6d28a6] bg-[#f4effc] hover:bg-[#e8dbfb] border border-[#dfd2f4] rounded-md transition-colors cursor-pointer"
                              >
                                <Pencil className="w-3 h-3" />
                                <span>Editar</span>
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
        </>
      )}

      {/* PDF Generation Actions Modal (Print, Download, or Send via WhatsApp) */}
      {showPdfModal && generatedPdf && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#1a1826]/55 backdrop-blur-xs p-0 sm:p-4 no-print"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pdf-modal-title"
        >
          <div className="bg-white/95 backdrop-blur-lg rounded-t-3xl sm:rounded-2xl border border-[#cfcbe0] max-w-lg w-full max-h-[90vh] overflow-y-auto p-5 sm:p-6 pb-safe space-y-5 shadow-2xl">
            <div className="w-10 h-1 bg-[#cfcbe0] rounded-full mx-auto sm:hidden" />
            <div className="flex items-start justify-between gap-3 border-b border-[#e7e5f2] pb-4">
              <div className="min-w-0">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#6d28a6]">
                  <FileText className="w-3.5 h-3.5" />
                  <span>Documento PDF Listo</span>
                </span>
                <h3
                  id="pdf-modal-title"
                  className="font-serif-title text-xl font-bold text-[#1a1826] mt-1"
                >
                  Hoja de Trabajo de Producción
                </h3>
                <p className="text-xs text-[#3e3a52] mt-0.5 font-mono break-all">
                  {generatedPdf.fileName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPdfModal(false)}
                aria-label="Cerrar ventana"
                className="min-w-[40px] min-h-[40px] flex items-center justify-center text-[#3e3a52] hover:bg-[#f7f6fc] rounded-lg cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-[#f7f6fc] border border-[#dcd9ea] rounded-xl p-4 space-y-2 text-xs text-[#3e3a52]">
              <div className="flex justify-between gap-2">
                <span className="text-[#3e3a52]">Filtro aplicado:</span>
                <strong className="text-[#1a1826] text-right">{filterLabel}</strong>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#3e3a52]">Pedidos incluidos:</span>
                <strong className="font-mono text-[#1a1826]">{filteredOrders.length}</strong>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#3e3a52]">Resumen taller:</span>
                <strong className="text-[#6d28a6] text-right">{summaryStats.headline}</strong>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#3e3a52]">Total porciones:</span>
                <strong className="font-mono text-[#186053]">
                  {summaryStats.totalPorciones} porciones
                </strong>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={handlePrintWorksheet}
                className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2.5 text-xs font-bold text-white bg-[#6d28a6] hover:bg-[#561e85] rounded-xl transition-colors cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>Imprimir</span>
              </button>

              <button
                type="button"
                onClick={() => handleDownloadPdf(generatedPdf)}
                className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2.5 text-xs font-bold text-[#1a1826] bg-[#f7f6fc] hover:bg-[#eeecf7] border border-[#cfcbe0] rounded-xl transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Descargar PDF</span>
              </button>

              <button
                type="button"
                disabled={isSendingPdf}
                onClick={() => handleSendPdfToWhatsApp(generatedPdf)}
                className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2.5 text-xs font-bold text-white bg-[#186053] hover:bg-[#124b40] rounded-xl transition-colors cursor-pointer disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
                <span>Enviar WhatsApp</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
