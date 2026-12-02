import React, { useState, useEffect, useMemo } from 'react';
import { Order, OrderStatus, CakeShape } from '../types/order';
import { STATUS_LABELS } from '../data/constants';
import { useGoogleSheets } from '../context/GoogleSheetsContext';
import { GoogleSignInButton } from './GoogleSignInButton';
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
  AlertCircle
} from 'lucide-react';

interface ProductionScheduleViewProps {
  localOrders: Order[];
  onUpdateOrderStatus: (orderId: string, newStatus: OrderStatus, comment: string) => void;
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
  if (shape === 'Pisos') return count === 1 ? 'de Pisos' : 'de Pisos';
  if (shape === 'Corazón') return count === 1 ? 'Corazón' : 'Corazones';
  if (shape === 'Rectangular') return count === 1 ? 'Rectangular' : 'Rectangulares';
  if (shape === 'Cuadrado') return count === 1 ? 'Cuadrado' : 'Cuadrados';
  return count === 1 ? 'Redondo' : 'Redondos';
}

export const ProductionScheduleView: React.FC<ProductionScheduleViewProps> = ({
  localOrders,
  onUpdateOrderStatus,
}) => {
  const {
    needsAuth,
    isLoggingIn,
    authError,
    handleLogin,
    pedidosFromSheets,
    pedidosLoaded,
    isLoadingPedidos,
    pedidosError,
    pedidosSourceLabel,
    loadPedidosFromSheets,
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

  useEffect(() => {
    if (!needsAuth && !pedidosLoaded && !isLoadingPedidos && !pedidosError) {
      loadPedidosFromSheets();
    }
  }, [needsAuth, pedidosLoaded, isLoadingPedidos, pedidosError, loadPedidosFromSheets]);

  // Combine Google Sheets orders (primary when connected) with any session local updates/orders
  const combinedOrders = useMemo(() => {
    const localByNumber = new Map(localOrders.map((o) => [o.orderNumber, o]));

    if (!needsAuth && pedidosLoaded && pedidosFromSheets.length > 0) {
      const mergedMap = new Map<string, Order>();
      for (const sheetOrder of pedidosFromSheets) {
        const localMatch = localByNumber.get(sheetOrder.orderNumber);
        mergedMap.set(sheetOrder.orderNumber, {
          ...sheetOrder,
          id: localMatch?.id || sheetOrder.id,
          status: localMatch?.status || sheetOrder.status,
        });
      }
      for (const localOrd of localOrders) {
        if (!mergedMap.has(localOrd.orderNumber)) {
          mergedMap.set(localOrd.orderNumber, localOrd);
        }
      }
      return Array.from(mergedMap.values());
    }

    return localOrders;
  }, [needsAuth, pedidosLoaded, pedidosFromSheets, localOrders]);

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
            .map(([shape, count]) => `${count} ${count === 1 ? 'Molde' : 'Moldes'} ${pluralizeShape(shape, count)}`)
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

  const handleCopyForWhatsApp = async () => {
    const lines: string[] = [
      '🎂 *TABULACIÓN PRODUCCIÓN — LA VIÑA DULCE*',
      `📅 *Filtro:* ${filterLabel}`,
      `📊 *${summaryStats.headline}*`,
      `🧁 *Porciones totales:* ${summaryStats.totalPorciones}`,
      '',
    ];

    if (filteredOrders.length === 0) {
      lines.push('• No hay pedidos programados para la fecha seleccionada.');
    } else {
      for (const ord of filteredOrders) {
        const statusInfo = STATUS_LABELS[ord.status]?.label || ord.status;
        const moldDisplay =
          ord.cake.moldType &&
          !ord.cake.moldType.toLowerCase().includes(ord.cake.shape.toLowerCase())
            ? `${ord.cake.shape} (${ord.cake.moldType})`
            : ord.cake.moldType || ord.cake.shape;

        const decorParts = [
          ord.cake.decorationNotes,
          ord.cake.cakeMessage ? `Texto: "${ord.cake.cakeMessage}"` : '',
          ord.cake.fillings.length > 0 ? `Rellenos: ${ord.cake.fillings.join(', ')}` : '',
        ]
          .filter(Boolean)
          .join(' | ');

        lines.push(
          `• 📅 *${formatDisplayDate(ord.deliveryDate)}* ⏰ *${ord.deliveryTime}* — *${ord.customer.name}*`
        );
        lines.push(
          `   🧁 *Molde:* ${moldDisplay} | *Cant:* ${ord.cake.cakeCount} | *Porciones:* ${ord.cake.portions} | *Masa:* ${
            ord.cake.dough === 'Otra' && ord.cake.customDoughText
              ? ord.cake.customDoughText
              : ord.cake.dough
          }`
        );
        lines.push(`   🎨 *Decorado:* ${decorParts || 'Estándar taller'}`);
        lines.push(`   📌 *Estado:* ${statusInfo}`);
        lines.push('');
      }
    }

    const reportText = lines.join('\n').trim();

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

  const handlePrintWorksheet = () => {
    window.print();
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6">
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
      <div className="bg-white rounded-2xl border border-[#e3e0d8] p-5 sm:p-6 space-y-5 no-print">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#ece9e2] pb-5">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#2d5649] bg-[#eef5f2] px-2.5 py-0.5 rounded border border-[#c8ded6]">
                <ClipboardList className="w-3.5 h-3.5" />
                <span>Área de Taller y Pastelería</span>
              </span>
              {!needsAuth && pedidosLoaded && (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#57534e]">
                  <FileSpreadsheet className="w-3.5 h-3.5 text-[#3a6b5c]" />
                  <span>{pedidosSourceLabel || 'Google Sheets conectado'}</span>
                </span>
              )}
            </div>
            <h2 className="font-serif-title text-2xl font-bold text-[#1f1e1c] mt-1.5">
              Tabulación Producción
            </h2>
            <p className="text-xs sm:text-sm text-[#57534e] mt-0.5">
              Pedidos ordenados cronológicamente por fecha y hora de entrega (los más próximos primero). Vista operativa sin precios.
            </p>
          </div>

          {/* Envío Rápido a Producción + Google Sheets Refresh */}
          <div className="flex flex-wrap items-center gap-2.5">
            {!needsAuth && (
              <button
                type="button"
                disabled={isLoadingPedidos}
                onClick={() => loadPedidosFromSheets(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-semibold text-[#44403c] bg-[#faf8f5] hover:bg-[#efece6] border border-[#d6d1c7] rounded-xl transition-colors cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoadingPedidos ? 'animate-spin' : ''}`} />
                <span>{isLoadingPedidos ? 'Consultando...' : 'Actualizar Sheets'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleCopyForWhatsApp}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-bold text-white bg-[#3a6b5c] hover:bg-[#2d5649] rounded-xl transition-colors cursor-pointer"
            >
              {copiedWhatsApp ? (
                <>
                  <Check className="w-4 h-4" />
                  <span>¡Copiado para WhatsApp!</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" />
                  <span>Copiar reporte para WhatsApp</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handlePrintWorksheet}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-bold text-white bg-[#6d3b47] hover:bg-[#572d37] rounded-xl transition-colors cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Imprimir / PDF</span>
            </button>
          </div>
        </div>

        {/* Google Sheets Sign-In prompt if not yet connected */}
        {needsAuth && (
          <div className="p-4 bg-[#faf8f5] border border-[#e3e0d8] rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-[#44403c] space-y-0.5">
              <strong className="text-[#1f1e1c] flex items-center gap-1.5">
                <FileSpreadsheet className="w-4 h-4 text-[#3a6b5c]" />
                <span>Conectar con Google Sheets para consultar pedidos en vivo</span>
              </strong>
              <span className="block text-[11px] text-[#57534e]">
                Inicia sesión con tu cuenta de Google para leer directamente los pedidos desde &quot;Base de Datos Pedidos&quot;. Mientras tanto se muestran los pedidos locales disponibles.
              </span>
              {authError && (
                <span className="block text-rose-700 font-medium pt-0.5">{authError}</span>
              )}
            </div>
            <div className="shrink-0">
              <GoogleSignInButton onClick={handleLogin} isLoading={isLoggingIn} />
            </div>
          </div>
        )}

        {!needsAuth && pedidosError && (
          <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl flex flex-wrap items-center justify-between gap-2 text-xs text-rose-800">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{pedidosError}</span>
            </div>
            <button
              type="button"
              onClick={() => loadPedidosFromSheets(true)}
              className="px-2.5 py-1 bg-white border border-rose-300 rounded-lg font-semibold cursor-pointer"
            >
              Reintentar
            </button>
          </div>
        )}

        {/* Date Filter Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-[#57534e] mr-1 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-[#6d3b47]" />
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
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[#6d3b47] text-white border-[#6d3b47]'
                      : 'bg-[#faf8f5] text-[#44403c] border-[#e3e0d8] hover:bg-[#efece6]'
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
                className="px-3 py-1.5 text-xs bg-white border border-[#d6d1c7] rounded-lg focus:ring-2 focus:ring-[#6d3b47]/25 focus:border-[#6d3b47] focus:outline-none font-mono"
              />
            )}
          </div>

          <span className="text-xs font-medium text-[#57534e]">
            Mostrando <strong>{filteredOrders.length}</strong> pedido(s) · {filterLabel}
          </span>
        </div>
      </div>

      {/* Top Operational Summary Cards (NO prices) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 no-print">
        <div className="bg-white rounded-xl border border-[#e3e0d8] p-5 space-y-1.5 md:col-span-1">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#57534e]">
              Resumen Total de Pasteles
            </span>
            <Cake className="w-4 h-4 text-[#6d3b47]" />
          </div>
          <div className="text-2xl font-bold font-mono text-[#1f1e1c]">
            {summaryStats.totalPasteles} {summaryStats.totalPasteles === 1 ? 'pastel' : 'pasteles'}
          </div>
          <p className="text-xs font-semibold text-[#6d3b47] leading-snug">
            {summaryStats.headline}
          </p>
        </div>

        <div className="bg-white rounded-xl border border-[#e3e0d8] p-5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#57534e]">
              Moldes Requeridos en Taller
            </span>
            <Layers className="w-4 h-4 text-[#3a6b5c]" />
          </div>
          {summaryStats.specificMolds.length === 0 ? (
            <p className="text-xs text-[#78716c]">Sin moldes pendientes para este filtro.</p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {summaryStats.specificMolds.map(([moldName, count]) => (
                <span
                  key={moldName}
                  className="inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold bg-[#eef5f2] text-[#2d5649] border border-[#c8ded6] rounded-md"
                >
                  <span>{moldName}</span>
                  <span className="font-mono font-bold">×{count}</span>
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white rounded-xl border border-[#e3e0d8] p-5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#57534e]">
              Porciones & Masas
            </span>
            <Clock className="w-4 h-4 text-[#3a6b5c]" />
          </div>
          <div className="text-2xl font-bold font-mono text-[#2d5649]">
            {summaryStats.totalPorciones} porciones
          </div>
          <div className="flex flex-wrap gap-1.5">
            {summaryStats.doughs.map(([doughName, count]) => (
              <span
                key={doughName}
                className="text-[11px] font-medium px-2 py-0.5 bg-[#faf8f5] text-[#44403c] border border-[#e3e0d8] rounded"
              >
                {doughName}: <strong className="font-mono">{count}</strong>
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Clean Workshop Production Table (Zero prices) */}
      <div className="bg-white rounded-2xl border border-[#e3e0d8] overflow-hidden print-table-card">
        {filteredOrders.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <ClipboardList className="w-8 h-8 text-[#a8a29e] mx-auto" />
            <h3 className="font-serif-title text-lg font-bold text-[#1f1e1c]">
              No hay pedidos programados para esta fecha
            </h3>
            <p className="text-xs text-[#57534e]">
              Cambia el filtro de fecha o actualiza desde Google Sheets para ver más pedidos.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs production-print-table">
              <thead className="bg-[#faf8f5] border-b border-[#e3e0d8] text-[#1f1e1c]">
                <tr>
                  <th className="px-4 py-3 font-bold uppercase tracking-wider text-[11px] whitespace-nowrap">
                    Fecha / Hora Entrega
                  </th>
                  <th className="px-4 py-3 font-bold uppercase tracking-wider text-[11px] whitespace-nowrap">
                    Cliente
                  </th>
                  <th className="px-4 py-3 font-bold uppercase tracking-wider text-[11px] whitespace-nowrap">
                    Molde
                  </th>
                  <th className="px-4 py-3 font-bold uppercase tracking-wider text-[11px] text-center whitespace-nowrap">
                    Cantidad
                  </th>
                  <th className="px-4 py-3 font-bold uppercase tracking-wider text-[11px] text-center whitespace-nowrap">
                    Porciones
                  </th>
                  <th className="px-4 py-3 font-bold uppercase tracking-wider text-[11px] min-w-[260px]">
                    Decorado
                  </th>
                  <th className="px-4 py-3 font-bold uppercase tracking-wider text-[11px] whitespace-nowrap">
                    Estado
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ece9e2]">
                {filteredOrders.map((order) => {
                  const statusMeta = STATUS_LABELS[order.status] || {
                    label: order.status,
                    colorClass: 'text-stone-700 bg-stone-100 border-stone-200',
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
                      className="hover:bg-[#faf8f5]/80 align-top transition-colors"
                    >
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <div className="font-mono font-bold text-[#1f1e1c] text-xs">
                          {formatDisplayDate(order.deliveryDate)}
                        </div>
                        <div className="font-mono text-[#6d3b47] font-semibold text-xs mt-0.5">
                          {order.deliveryTime || '--:--'}
                        </div>
                        <div className="font-mono text-[10px] text-[#78716c] mt-0.5">
                          Nº {order.orderNumber}
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="font-bold text-[#1f1e1c]">{order.customer.name}</div>
                        <div className="text-[11px] text-[#57534e] mt-0.5">
                          {order.cake.occasion}
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="font-bold text-[#2d5649]">{order.cake.shape}</div>
                        {order.cake.moldType && (
                          <div className="text-[11px] text-[#44403c] mt-0.5">
                            {order.cake.moldType}
                          </div>
                        )}
                        <div className="text-[11px] text-[#57534e] mt-0.5">
                          Masa: {doughDisplay}
                        </div>
                      </td>

                      <td className="px-4 py-3.5 text-center font-mono font-bold text-sm text-[#1f1e1c]">
                        {order.cake.cakeCount}
                      </td>

                      <td className="px-4 py-3.5 text-center font-mono font-bold text-sm text-[#6d3b47]">
                        {order.cake.portions}
                      </td>

                      <td className="px-4 py-3.5 space-y-1">
                        {order.cake.decorationNotes && (
                          <p className="text-[#1f1e1c] leading-relaxed">
                            {order.cake.decorationNotes}
                          </p>
                        )}
                        {order.cake.cakeMessage && (
                          <p className="text-[11px] font-semibold text-[#6d3b47]">
                            Texto en torta: &ldquo;{order.cake.cakeMessage}&rdquo;
                          </p>
                        )}
                        {(order.cake.fillings.length > 0 || extrasList.length > 0) && (
                          <p className="text-[11px] text-[#57534e]">
                            {order.cake.fillings.length > 0 && (
                              <span>Rellenos: {order.cake.fillings.join(', ')}</span>
                            )}
                            {order.cake.fillings.length > 0 && extrasList.length > 0 && ' · '}
                            {extrasList.length > 0 && <span>Extras: {extrasList.join(', ')}</span>}
                          </p>
                        )}
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span
                          className={`inline-block px-2 py-0.5 rounded border text-[11px] font-bold ${statusMeta.colorClass}`}
                        >
                          {statusMeta.label}
                        </span>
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
                            className="px-2 py-1 text-[11px] bg-[#faf8f5] border border-[#d6d1c7] rounded-md text-[#1f1e1c] focus:outline-none focus:border-[#3a6b5c] cursor-pointer"
                          >
                            {Object.entries(STATUS_LABELS).map(([key, meta]) => (
                              <option key={key} value={key}>
                                {meta.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
