import React, { useMemo, useState } from 'react';
import { Order } from '../types/order';
import { OCCASIONS, SUGGESTED_MOLDS } from '../data/constants';
import {
  TrendingUp,
  Calendar,
  Layers,
  Tag,
  Download,
  RotateCcw,
  ChevronDown,
  ChevronUp,
  DollarSign,
  Wallet,
  Clock,
  ShoppingBag,
  List,
} from 'lucide-react';

interface SalesAnalyticsPanelProps {
  orders: Order[];
}

type BreakdownTab = 'molde' | 'fecha' | 'motivo';
type DateBasis = 'deliveryDate' | 'createdAt';
type DatePreset = 'all' | 'today' | '7d' | 'month' | 'prev_month' | 'custom';

interface MoldRow {
  mold: string;
  ordersCount: number;
  cakes: number;
  portions: number;
  totalSales: number;
  deposits: number;
  balance: number;
  hasSharedOrders: boolean;
}

interface DateRow {
  date: string;
  ordersCount: number;
  cakes: number;
  portions: number;
  totalSales: number;
  deposits: number;
  balance: number;
}

interface OccasionRow {
  occasion: string;
  ordersCount: number;
  cakes: number;
  portions: number;
  totalSales: number;
  deposits: number;
  balance: number;
}

function toLocalDateStr(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function extractOrderDateStr(order: Order, basis: DateBasis): string {
  if (basis === 'deliveryDate') {
    const raw = (order.deliveryDate || '').trim();
    const match = raw.match(/^(\d{4}-\d{2}-\d{2})/);
    return match ? match[1] : raw || 'Sin fecha';
  }
  const rawCreated = (order.createdAt || '').trim();
  const match = rawCreated.match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : 'Sin fecha';
}

function formatReadableDate(dateStr: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  if (Number.isNaN(dt.getTime())) return dateStr;
  const weekdays = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
  const months = [
    'Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun',
    'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic',
  ];
  return `${weekdays[dt.getDay()]} ${String(d).padStart(2, '0')}/${months[m - 1]}/${y}`;
}

function parseMoldTokens(moldType?: string): string[] {
  const clean = (moldType || '').trim();
  if (!clean) return ['Sin especificar'];
  const parts = clean
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  return parts.length > 0 ? parts : ['Sin especificar'];
}

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  if (/[",\n\r;]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export const SalesAnalyticsPanel: React.FC<SalesAnalyticsPanelProps> = ({ orders }) => {
  const [isExpanded, setIsExpanded] = useState<boolean>(true);
  const [activeTab, setActiveTab] = useState<BreakdownTab>('molde');
  const [dateBasis, setDateBasis] = useState<DateBasis>('deliveryDate');
  const [datePreset, setDatePreset] = useState<DatePreset>('all');
  const [dateFrom, setDateFrom] = useState<string>('');
  const [dateTo, setDateTo] = useState<string>('');
  const [moldFilter, setMoldFilter] = useState<string>('ALL');
  const [occasionFilter, setOccasionFilter] = useState<string>('ALL');
  const [showOrdersList, setShowOrdersList] = useState<boolean>(false);

  const applyPreset = (preset: DatePreset) => {
    setDatePreset(preset);
    const now = new Date();
    if (preset === 'all') {
      setDateFrom('');
      setDateTo('');
      return;
    }
    if (preset === 'today') {
      const today = toLocalDateStr(now);
      setDateFrom(today);
      setDateTo(today);
      return;
    }
    if (preset === '7d') {
      const start = new Date(now);
      start.setDate(start.getDate() - 6);
      setDateFrom(toLocalDateStr(start));
      setDateTo(toLocalDateStr(now));
      return;
    }
    if (preset === 'month') {
      const start = new Date(now.getFullYear(), now.getMonth(), 1);
      const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
      setDateFrom(toLocalDateStr(start));
      setDateTo(toLocalDateStr(end));
      return;
    }
    if (preset === 'prev_month') {
      const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const end = new Date(now.getFullYear(), now.getMonth(), 0);
      setDateFrom(toLocalDateStr(start));
      setDateTo(toLocalDateStr(end));
    }
  };

  const resetFilters = () => {
    setDatePreset('all');
    setDateFrom('');
    setDateTo('');
    setMoldFilter('ALL');
    setOccasionFilter('ALL');
  };

  const hasActiveFilters =
    Boolean(dateFrom) || Boolean(dateTo) || moldFilter !== 'ALL' || occasionFilter !== 'ALL';

  const availableMolds = useMemo(() => {
    const set = new Set<string>(SUGGESTED_MOLDS.filter((m) => m !== 'Otro especifique'));
    for (const o of orders) {
      parseMoldTokens(o.cake.moldType).forEach((m) => set.add(m));
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'es'));
  }, [orders]);

  const availableOccasions = useMemo(() => {
    const set = new Set<string>(OCCASIONS);
    for (const o of orders) {
      const occ = (o.cake.occasion || '').trim();
      if (occ) set.add(occ);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'es'));
  }, [orders]);

  const { filteredOrders, cancelledInRange } = useMemo(() => {
    const matchesDate = (o: Order): boolean => {
      const dStr = extractOrderDateStr(o, dateBasis);
      if (dateFrom && (/^\d{4}-\d{2}-\d{2}$/.test(dStr) ? dStr < dateFrom : true)) return false;
      if (dateTo && (/^\d{4}-\d{2}-\d{2}$/.test(dStr) ? dStr > dateTo : true)) return false;
      return true;
    };

    const matchesAttributes = (o: Order): boolean => {
      if (moldFilter !== 'ALL') {
        const molds = parseMoldTokens(o.cake.moldType);
        if (!molds.some((m) => m.toLowerCase() === moldFilter.toLowerCase())) return false;
      }
      if (occasionFilter !== 'ALL') {
        const occ = (o.cake.occasion || 'Sin especificar').trim();
        if (occ.toLowerCase() !== occasionFilter.toLowerCase()) return false;
      }
      return true;
    };

    const active: Order[] = [];
    let cancelled = 0;

    for (const o of orders) {
      if (!matchesDate(o) || !matchesAttributes(o)) continue;
      if (o.status === 'cancelado') {
        cancelled += 1;
      } else {
        active.push(o);
      }
    }

    active.sort((a, b) =>
      extractOrderDateStr(b, dateBasis).localeCompare(extractOrderDateStr(a, dateBasis))
    );

    return { filteredOrders: active, cancelledInRange: cancelled };
  }, [orders, dateBasis, dateFrom, dateTo, moldFilter, occasionFilter]);

  const totals = useMemo(() => {
    let sales = 0;
    let deposits = 0;
    let balance = 0;
    let cakes = 0;
    let portions = 0;

    for (const o of filteredOrders) {
      sales += Number(o.financials.totalValue) || 0;
      deposits += Number(o.financials.depositPaid) || 0;
      balance += Number(o.financials.balanceDue) || 0;
      cakes += Math.max(1, Number(o.cake.cakeCount) || 1);
      portions += Math.max(0, Number(o.cake.portions) || 0);
    }

    return {
      ordersCount: filteredOrders.length,
      sales,
      deposits,
      balance,
      cakes,
      portions,
    };
  }, [filteredOrders]);

  const { moldRows, hasMultiMoldOrders } = useMemo(() => {
    const map = new Map<string, MoldRow>();
    let multiMold = false;

    for (const o of filteredOrders) {
      const molds = parseMoldTokens(o.cake.moldType);
      const count = molds.length;
      if (count > 1) multiMold = true;

      const orderSales = Number(o.financials.totalValue) || 0;
      const orderDeposits = Number(o.financials.depositPaid) || 0;
      const orderBalance = Number(o.financials.balanceDue) || 0;
      const orderCakes = Math.max(1, Number(o.cake.cakeCount) || 1);
      const orderPortions = Math.max(0, Number(o.cake.portions) || 0);

      for (const mold of molds) {
        const key = mold.toLowerCase();
        const existing = map.get(key) || {
          mold,
          ordersCount: 0,
          cakes: 0,
          portions: 0,
          totalSales: 0,
          deposits: 0,
          balance: 0,
          hasSharedOrders: false,
        };
        existing.ordersCount += 1;
        existing.cakes += orderCakes / count;
        existing.portions += orderPortions / count;
        existing.totalSales += orderSales / count;
        existing.deposits += orderDeposits / count;
        existing.balance += orderBalance / count;
        if (count > 1) existing.hasSharedOrders = true;
        map.set(key, existing);
      }
    }

    const rows = Array.from(map.values()).sort((a, b) => b.totalSales - a.totalSales);
    return { moldRows: rows, hasMultiMoldOrders: multiMold };
  }, [filteredOrders]);

  const dateRows = useMemo<DateRow[]>(() => {
    const map = new Map<string, DateRow>();
    for (const o of filteredOrders) {
      const dStr = extractOrderDateStr(o, dateBasis);
      const existing = map.get(dStr) || {
        date: dStr,
        ordersCount: 0,
        cakes: 0,
        portions: 0,
        totalSales: 0,
        deposits: 0,
        balance: 0,
      };
      existing.ordersCount += 1;
      existing.cakes += Math.max(1, Number(o.cake.cakeCount) || 1);
      existing.portions += Math.max(0, Number(o.cake.portions) || 0);
      existing.totalSales += Number(o.financials.totalValue) || 0;
      existing.deposits += Number(o.financials.depositPaid) || 0;
      existing.balance += Number(o.financials.balanceDue) || 0;
      map.set(dStr, existing);
    }
    return Array.from(map.values()).sort((a, b) => b.date.localeCompare(a.date));
  }, [filteredOrders, dateBasis]);

  const occasionRows = useMemo<OccasionRow[]>(() => {
    const map = new Map<string, OccasionRow>();
    for (const o of filteredOrders) {
      const occ = (o.cake.occasion || 'Sin especificar').trim();
      const key = occ.toLowerCase();
      const existing = map.get(key) || {
        occasion: occ,
        ordersCount: 0,
        cakes: 0,
        portions: 0,
        totalSales: 0,
        deposits: 0,
        balance: 0,
      };
      existing.ordersCount += 1;
      existing.cakes += Math.max(1, Number(o.cake.cakeCount) || 1);
      existing.portions += Math.max(0, Number(o.cake.portions) || 0);
      existing.totalSales += Number(o.financials.totalValue) || 0;
      existing.deposits += Number(o.financials.depositPaid) || 0;
      existing.balance += Number(o.financials.balanceDue) || 0;
      map.set(key, existing);
    }
    return Array.from(map.values()).sort((a, b) => b.totalSales - a.totalSales);
  }, [filteredOrders]);

  const handleExportCsv = () => {
    let headers: string[] = [];
    let rows: Array<(string | number)[]> = [];

    if (activeTab === 'molde') {
      headers = ['Molde', 'Pedidos', 'Pasteles', 'Porciones', 'Ventas Totales ($)', 'Abonos ($)', 'Saldo ($)', '% Ventas'];
      rows = moldRows.map((r) => [
        r.mold,
        r.ordersCount,
        Number(r.cakes.toFixed(1)),
        Number(r.portions.toFixed(0)),
        r.totalSales.toFixed(2),
        r.deposits.toFixed(2),
        r.balance.toFixed(2),
        totals.sales > 0 ? `${((r.totalSales / totals.sales) * 100).toFixed(1)}%` : '0.0%',
      ]);
    } else if (activeTab === 'fecha') {
      headers = [
        dateBasis === 'deliveryDate' ? 'Fecha de Entrega' : 'Fecha de Emisión',
        'Pedidos',
        'Pasteles',
        'Porciones',
        'Ventas Totales ($)',
        'Abonos ($)',
        'Saldo ($)',
        '% Ventas',
      ];
      rows = dateRows.map((r) => [
        r.date,
        r.ordersCount,
        r.cakes,
        r.portions,
        r.totalSales.toFixed(2),
        r.deposits.toFixed(2),
        r.balance.toFixed(2),
        totals.sales > 0 ? `${((r.totalSales / totals.sales) * 100).toFixed(1)}%` : '0.0%',
      ]);
    } else {
      headers = ['Motivo', 'Pedidos', 'Pasteles', 'Porciones', 'Ventas Totales ($)', 'Abonos ($)', 'Saldo ($)', '% Ventas'];
      rows = occasionRows.map((r) => [
        r.occasion,
        r.ordersCount,
        r.cakes,
        r.portions,
        r.totalSales.toFixed(2),
        r.deposits.toFixed(2),
        r.balance.toFixed(2),
        totals.sales > 0 ? `${((r.totalSales / totals.sales) * 100).toFixed(1)}%` : '0.0%',
      ]);
    }

    const csv = [
      headers.map(escapeCsvCell).join(','),
      ...rows.map((row) => row.map(escapeCsvCell).join(',')),
    ].join('\r\n');

    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ventas_la_vina_dulce_${activeTab}_${toLocalDateStr(new Date())}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  const maxMoldSales = Math.max(1, ...moldRows.map((r) => r.totalSales));
  const maxDateSales = Math.max(1, ...dateRows.map((r) => r.totalSales));
  const maxOccasionSales = Math.max(1, ...occasionRows.map((r) => r.totalSales));

  return (
    <div className="bg-white/92 backdrop-blur-md rounded-2xl border border-[#dcd9ea] shadow-xs overflow-hidden">
      {/* Header */}
      <div className="p-5 sm:p-6 flex flex-wrap items-center justify-between gap-3 border-b border-[#e7e5f2]">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#ecf7f4] border border-[#bfe2d8] text-[#186053] flex items-center justify-center shrink-0">
            <TrendingUp className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-serif-title text-lg font-bold text-[#1a1826]">
              Análisis de Ventas por Molde, Fecha y Motivo
            </h3>
            <p className="text-xs text-[#544f69]">
              Resumen económico y de volumen en vivo sobre pedidos activos (excluye anulados).
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {filteredOrders.length > 0 && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 text-xs font-semibold text-[#186053] bg-[#ecf7f4] hover:bg-[#dff2ec] border border-[#bfe2d8] rounded-lg transition-colors cursor-pointer"
              title="Descargar la vista actual en archivo CSV para Excel"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Exportar CSV</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setIsExpanded((prev) => !prev)}
            className="inline-flex items-center gap-1 min-h-[38px] px-3 py-1.5 text-xs font-semibold text-[#3e3a52] bg-[#f7f6fc] hover:bg-[#eeecf7] border border-[#cfcbe0] rounded-lg transition-colors cursor-pointer"
            aria-expanded={isExpanded}
          >
            <span>{isExpanded ? 'Ocultar' : 'Mostrar'}</span>
            {isExpanded ? (
              <ChevronUp className="w-4 h-4" />
            ) : (
              <ChevronDown className="w-4 h-4" />
            )}
          </button>
        </div>
      </div>

      {isExpanded && (
        <div className="p-5 sm:p-6 space-y-5">
          {/* Filters Panel */}
          <div className="bg-[#f7f6fc] border border-[#dcd9ea] rounded-xl p-4 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'all', label: 'Todo' },
                    { id: 'today', label: 'Hoy' },
                    { id: '7d', label: 'Últ. 7 días' },
                    { id: 'month', label: 'Este mes' },
                    { id: 'prev_month', label: 'Mes pasado' },
                  ] as const
                ).map((preset) => {
                  const active = datePreset === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => applyPreset(preset.id)}
                      className={`px-2.5 py-1.5 text-[11px] font-bold rounded-lg border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#6d28a6] text-white border-[#6d28a6]'
                          : 'bg-white text-[#3e3a52] border-[#cfcbe0] hover:border-[#6d28a6]/50'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2">
                <select
                  value={dateBasis}
                  onChange={(e) => setDateBasis(e.target.value as DateBasis)}
                  aria-label="Criterio de fecha"
                  className="px-2.5 py-1.5 text-[11px] font-semibold bg-white border border-[#cfcbe0] rounded-lg text-[#1a1826] focus:outline-none focus:border-[#6d28a6]"
                >
                  <option value="deliveryDate">Según Fecha de Entrega</option>
                  <option value="createdAt">Según Fecha de Emisión</option>
                </select>
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Limpiar</span>
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-[#544f69] mb-1">
                  Desde
                </label>
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => {
                    setDateFrom(e.target.value);
                    setDatePreset('custom');
                  }}
                  className="w-full min-h-[38px] px-2.5 py-1.5 font-mono bg-white border border-[#cfcbe0] rounded-lg text-[#1a1826] focus:outline-none focus:border-[#6d28a6]"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-[#544f69] mb-1">
                  Hasta
                </label>
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => {
                    setDateTo(e.target.value);
                    setDatePreset('custom');
                  }}
                  className="w-full min-h-[38px] px-2.5 py-1.5 font-mono bg-white border border-[#cfcbe0] rounded-lg text-[#1a1826] focus:outline-none focus:border-[#6d28a6]"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-[#544f69] mb-1">
                  Filtrar por Molde
                </label>
                <select
                  value={moldFilter}
                  onChange={(e) => setMoldFilter(e.target.value)}
                  className="w-full min-h-[38px] px-2.5 py-1.5 bg-white border border-[#cfcbe0] rounded-lg text-[#1a1826] focus:outline-none focus:border-[#6d28a6]"
                >
                  <option value="ALL">Todos los moldes</option>
                  {availableMolds.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-[#544f69] mb-1">
                  Filtrar por Motivo
                </label>
                <select
                  value={occasionFilter}
                  onChange={(e) => setOccasionFilter(e.target.value)}
                  className="w-full min-h-[38px] px-2.5 py-1.5 bg-white border border-[#cfcbe0] rounded-lg text-[#1a1826] focus:outline-none focus:border-[#6d28a6]"
                >
                  <option value="ALL">Todos los motivos</option>
                  {availableOccasions.map((occ) => (
                    <option key={occ} value={occ}>
                      {occ}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* 4 KPI Summary Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="p-3.5 rounded-xl bg-[#f4effc] border border-[#dfd2f4]">
              <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-[#6d28a6]">
                <span>Ventas Totales</span>
                <DollarSign className="w-4 h-4" />
              </div>
              <div className="font-mono text-lg sm:text-xl font-extrabold text-[#1a1826] mt-1 tabular-nums">
                ${totals.sales.toFixed(2)}
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-[#ecf7f4] border border-[#bfe2d8]">
              <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-[#186053]">
                <span>Total Abonado</span>
                <Wallet className="w-4 h-4" />
              </div>
              <div className="font-mono text-lg sm:text-xl font-extrabold text-[#186053] mt-1 tabular-nums">
                ${totals.deposits.toFixed(2)}
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-[#fef7ec] border border-[#f3dfc1]">
              <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-[#9a5b13]">
                <span>Saldo por Cobrar</span>
                <Clock className="w-4 h-4" />
              </div>
              <div className="font-mono text-lg sm:text-xl font-extrabold text-[#9a5b13] mt-1 tabular-nums">
                ${totals.balance.toFixed(2)}
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-[#f7f6fc] border border-[#dcd9ea]">
              <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-[#544f69]">
                <span>Pedidos / Pasteles</span>
                <ShoppingBag className="w-4 h-4 text-[#6d28a6]" />
              </div>
              <div className="font-mono text-lg sm:text-xl font-extrabold text-[#1a1826] mt-1 tabular-nums">
                {totals.ordersCount}{' '}
                <span className="text-xs font-semibold text-[#544f69]">
                  / {totals.cakes} pastel(es)
                </span>
              </div>
              <div className="text-[10px] text-[#544f69] mt-0.5 tabular-nums">
                {totals.portions} porciones
                {cancelledInRange > 0 ? ` · ${cancelledInRange} anul. excl.` : ''}
              </div>
            </div>
          </div>

          {/* 3 Breakdown Selector Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e7e5f2] pb-2.5">
            <div className="inline-flex flex-wrap gap-1.5" role="tablist" aria-label="Agrupación de ventas">
              {(
                [
                  { id: 'molde', label: 'Por Molde', icon: Layers, count: moldRows.length },
                  { id: 'fecha', label: 'Por Fecha', icon: Calendar, count: dateRows.length },
                  { id: 'motivo', label: 'Por Motivo', icon: Tag, count: occasionRows.length },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveTab(tab.id)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#1a1826] text-white border-[#1a1826]'
                        : 'bg-white text-[#3e3a52] border-[#cfcbe0] hover:bg-[#f7f6fc]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{tab.label}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-mono ${
                        active ? 'bg-white/20 text-white' : 'bg-[#f4effc] text-[#6d28a6]'
                      }`}
                    >
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>

            {filteredOrders.length > 0 && (
              <button
                type="button"
                onClick={() => setShowOrdersList((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#6d28a6] bg-[#f4effc] hover:bg-[#e8dbfb] border border-[#dfd2f4] rounded-lg cursor-pointer"
              >
                <List className="w-3.5 h-3.5" />
                <span>
                  {showOrdersList ? 'Ocultar detalle' : `Ver ${filteredOrders.length} pedido(s)`}
                </span>
              </button>
            )}
          </div>

          {/* Breakdown Content */}
          {filteredOrders.length === 0 ? (
            <div className="p-8 text-center bg-[#f7f6fc] border border-[#dcd9ea] rounded-xl space-y-1.5">
              <p className="text-sm font-bold text-[#1a1826]">
                No hay ventas activas con estos filtros
              </p>
              <p className="text-xs text-[#544f69]">
                Prueba ampliando el rango de fechas o seleccionando &quot;Todos&quot; en molde y motivo.
              </p>
            </div>
          ) : (
            <>
              {activeTab === 'molde' && (
                <div className="space-y-2">
                  <div className="border border-[#dcd9ea] rounded-xl overflow-x-auto bg-white">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="bg-[#f7f6fc] border-b border-[#dcd9ea] text-[#1a1826]">
                        <tr>
                          <th className="px-3.5 py-2.5 font-bold">Molde</th>
                          <th className="px-3 py-2.5 font-bold text-center whitespace-nowrap">Pedidos</th>
                          <th className="px-3 py-2.5 font-bold text-center whitespace-nowrap">Pasteles</th>
                          <th className="px-3 py-2.5 font-bold text-center whitespace-nowrap">Porciones</th>
                          <th className="px-3 py-2.5 font-bold text-right whitespace-nowrap">Ventas</th>
                          <th className="px-3 py-2.5 font-bold text-right whitespace-nowrap">Abonado</th>
                          <th className="px-3 py-2.5 font-bold text-right whitespace-nowrap">Saldo</th>
                          <th className="px-3.5 py-2.5 font-bold text-right whitespace-nowrap">%</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#e7e5f2]">
                        {moldRows.map((row) => {
                          const share = totals.sales > 0 ? (row.totalSales / totals.sales) * 100 : 0;
                          const barWidth = Math.max(4, Math.round((row.totalSales / maxMoldSales) * 100));
                          return (
                            <tr key={row.mold} className="hover:bg-[#f7f6fc]/70">
                              <td className="px-3.5 py-2.5 min-w-[200px]">
                                <div className="font-bold text-[#1a1826] flex items-center gap-1.5">
                                  <span>{row.mold}</span>
                                  {row.hasSharedOrders && (
                                    <span
                                      className="text-[9px] font-semibold px-1.5 py-0.5 rounded bg-[#f4effc] text-[#6d28a6] border border-[#dfd2f4]"
                                      title="Incluye pedidos con más de un molde (monto repartido proporcionalmente)"
                                    >
                                      Mixto
                                    </span>
                                  )}
                                </div>
                                <div className="mt-1 h-1.5 w-full bg-[#eeecf7] rounded-full overflow-hidden">
                                  <div
                                    className="h-full bg-[#6d28a6] rounded-full"
                                    style={{ width: `${barWidth}%` }}
                                  />
                                </div>
                              </td>
                              <td className="px-3 py-2.5 text-center font-mono font-bold text-[#3e3a52]">
                                {row.ordersCount}
                              </td>
                              <td className="px-3 py-2.5 text-center font-mono text-[#3e3a52]">
                                {Number.isInteger(row.cakes) ? row.cakes : row.cakes.toFixed(1)}
                              </td>
                              <td className="px-3 py-2.5 text-center font-mono text-[#3e3a52]">
                                {Math.round(row.portions)}
                              </td>
                              <td className="px-3 py-2.5 text-right font-mono font-bold text-[#1a1826] tabular-nums whitespace-nowrap">
                                ${row.totalSales.toFixed(2)}
                              </td>
                              <td className="px-3 py-2.5 text-right font-mono text-[#186053] tabular-nums whitespace-nowrap">
                                ${row.deposits.toFixed(2)}
                              </td>
                              <td className="px-3 py-2.5 text-right font-mono text-[#9a5b13] tabular-nums whitespace-nowrap">
                                ${row.balance.toFixed(2)}
                              </td>
                              <td className="px-3.5 py-2.5 text-right font-mono text-[#544f69] tabular-nums whitespace-nowrap">
                                {share.toFixed(1)}%
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  {hasMultiMoldOrders && (
                    <p className="text-[11px] text-[#544f69] px-1">
                      Nota: Cuando un pedido combina varios moldes (etiqueta <strong>Mixto</strong>), su valor se reparte equitativamente entre esos moldes para que la suma total coincida exactamente.
                    </p>
                  )}
                </div>
              )}

              {activeTab === 'fecha' && (
                <div className="border border-[#dcd9ea] rounded-xl overflow-x-auto bg-white">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-[#f7f6fc] border-b border-[#dcd9ea] text-[#1a1826]">
                      <tr>
                        <th className="px-3.5 py-2.5 font-bold">
                          {dateBasis === 'deliveryDate' ? 'Fecha de Entrega' : 'Fecha de Emisión'}
                        </th>
                        <th className="px-3 py-2.5 font-bold text-center whitespace-nowrap">Pedidos</th>
                        <th className="px-3 py-2.5 font-bold text-center whitespace-nowrap">Pasteles</th>
                        <th className="px-3 py-2.5 font-bold text-center whitespace-nowrap">Porciones</th>
                        <th className="px-3 py-2.5 font-bold text-right whitespace-nowrap">Ventas</th>
                        <th className="px-3 py-2.5 font-bold text-right whitespace-nowrap">Abonado</th>
                        <th className="px-3 py-2.5 font-bold text-right whitespace-nowrap">Saldo</th>
                        <th className="px-3.5 py-2.5 font-bold text-right whitespace-nowrap">%</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#e7e5f2]">
                      {dateRows.map((row) => {
                        const share = totals.sales > 0 ? (row.totalSales / totals.sales) * 100 : 0;
                        const barWidth = Math.max(4, Math.round((row.totalSales / maxDateSales) * 100));
                        return (
                          <tr key={row.date} className="hover:bg-[#f7f6fc]/70">
                            <td className="px-3.5 py-2.5 min-w-[200px]">
                              <div className="font-bold font-mono text-[#1a1826]">
                                {formatReadableDate(row.date)}
                              </div>
                              <div className="mt-1 h-1.5 w-full bg-[#e5f3ef] rounded-full overflow-hidden">
                                <div
                                  className="h-full bg-[#186053] rounded-full"
                                  style={{ width: `${barWidth}%` }}
                                />
                              </div>
                            </td>
                            <td className="px-3 py-2.5 text-center font-mono font-bold text-[#3e3a52]">
                              {row.ordersCount}
                            </td>
                            <td className="px-3 py-2.5 text-center font-mono text-[#3e3a52]">
                              {row.cakes}
                            </td>
                            <td className="px-3 py-2.5 text-center font-mono text-[#3e3a52]">
                              {row.portions}
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono font-bold text-[#1a1826] tabular-nums whitespace-nowrap">
                              ${row.totalSales.toFixed(2)}
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono text-[#186053] tabular-nums whitespace-nowrap">
                              ${row.deposits.toFixed(2)}
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono text-[#9a5b13] tabular-nums whitespace-nowrap">
                              ${row.balance.toFixed(2)}
                            </td>
                            <td className="px-3.5 py-2.5 text-right font-mono text-[#544f69] tabular-nums whitespace-nowrap">
                              {share.toFixed(1)}%
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              {activeTab === 'motivo' && (
                <div className="border border-[#dcd9ea] rounded-xl overflow-x-auto bg-white">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-[#f7f6fc] border-b border-[#dcd9ea] text-[#1a1826]">
                      <tr>
                        <th className="px-3.5 py-2.5 font-bold">Motivo / Ocasión</th>
                        <th className="px-3 py-2.5 font-bold text-center whitespace-nowrap">Pedidos</th>
                        <th className="px-3 py-2.5 font-bold text-center whitespace-nowrap">Pasteles</th>
                        <th className="px-3 py-2.5 font-bold text-center whitespace-nowrap">Porciones</th>
                        <th className="px-3 py-2.5 font-bold text-right whitespace-nowrap">Ventas</th>
                        <th className="px-3 py-2.5 font-bold text-right whitespace-nowrap">Abonado</th>
                        <th className="px-3 py-2.5 font-bold text-right whitespace-nowrap">Saldo</th>
                        <th className="px-3.5 py-2.5 font-bold text-right whitespace-nowrap">%</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#e7e5f2]">
                      {occasionRows.map((row) => {
                        const share = totals.sales > 0 ? (row.totalSales / totals.sales) * 100 : 0;
                        const barWidth = Math.max(4, Math.round((row.totalSales / maxOccasionSales) * 100));
                        return (
                          <tr key={row.occasion} className="hover:bg-[#f7f6fc]/70">
                            <td className="px-3.5 py-2.5 min-w-[200px]">
                              <div className="font-bold text-[#1a1826]">{row.occasion}</div>
                              <div className="mt-1 h-1.5 w-full bg-[#eeecf7] rounded-full overflow-hidden">
                                <div
                                  className="h-full bg-gradient-to-r from-[#6d28a6] to-[#217868] rounded-full"
                                  style={{ width: `${barWidth}%` }}
                                />
                              </div>
                            </td>
                            <td className="px-3 py-2.5 text-center font-mono font-bold text-[#3e3a52]">
                              {row.ordersCount}
                            </td>
                            <td className="px-3 py-2.5 text-center font-mono text-[#3e3a52]">
                              {row.cakes}
                            </td>
                            <td className="px-3 py-2.5 text-center font-mono text-[#3e3a52]">
                              {row.portions}
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono font-bold text-[#1a1826] tabular-nums whitespace-nowrap">
                              ${row.totalSales.toFixed(2)}
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono text-[#186053] tabular-nums whitespace-nowrap">
                              ${row.deposits.toFixed(2)}
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono text-[#9a5b13] tabular-nums whitespace-nowrap">
                              ${row.balance.toFixed(2)}
                            </td>
                            <td className="px-3.5 py-2.5 text-right font-mono text-[#544f69] tabular-nums whitespace-nowrap">
                              {share.toFixed(1)}%
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Optional Filtered Orders Detail */}
              {showOrdersList && (
                <div className="border border-[#dcd9ea] rounded-xl overflow-hidden bg-white">
                  <div className="px-3.5 py-2 bg-[#f7f6fc] border-b border-[#dcd9ea] text-[11px] font-bold uppercase tracking-wider text-[#544f69]">
                    Detalle de pedidos incluidos ({filteredOrders.length})
                  </div>
                  <div className="max-h-72 overflow-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="bg-white border-b border-[#e7e5f2] sticky top-0 text-[#544f69]">
                        <tr>
                          <th className="px-3 py-2 font-bold whitespace-nowrap">Nº</th>
                          <th className="px-3 py-2 font-bold whitespace-nowrap">Fecha</th>
                          <th className="px-3 py-2 font-bold whitespace-nowrap">Cliente</th>
                          <th className="px-3 py-2 font-bold">Molde(s)</th>
                          <th className="px-3 py-2 font-bold">Motivo</th>
                          <th className="px-3 py-2 font-bold text-right whitespace-nowrap">Total</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#e7e5f2]">
                        {filteredOrders.map((ord) => (
                          <tr key={ord.id} className="hover:bg-[#f7f6fc]/60">
                            <td className="px-3 py-2 font-mono font-bold text-[#6d28a6] whitespace-nowrap">
                              {ord.orderNumber}
                            </td>
                            <td className="px-3 py-2 font-mono text-[#3e3a52] whitespace-nowrap">
                              {extractOrderDateStr(ord, dateBasis)}
                            </td>
                            <td className="px-3 py-2 text-[#1a1826] whitespace-nowrap">
                              {ord.customer.name}
                            </td>
                            <td className="px-3 py-2 text-[#3e3a52]">
                              {ord.cake.moldType || 'Sin especificar'}
                            </td>
                            <td className="px-3 py-2 text-[#3e3a52]">
                              {ord.cake.occasion}
                            </td>
                            <td className="px-3 py-2 font-mono font-bold text-right text-[#1a1826] whitespace-nowrap">
                              ${ord.financials.totalValue.toFixed(2)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
};
