import React, { useState, useMemo } from 'react';
import { Order } from '../types/order';
import { BAKERY_INFO, STATUS_LABELS } from '../data/constants';
import { Printer, Share2, ShieldCheck, MessageCircle, Send, Settings2, FileSpreadsheet, Pencil, Search, History, Check } from 'lucide-react';
import { openCustomerWhatsAppReceipt } from '../utils/whatsapp';
import { printThermalViaBrowser, formatPosDeliveryDateWithWeekday, PosTicketType } from '../utils/posPrinter';
import { BakeryLogo } from './BakeryLogo';
import { PosPrinterModal } from './PosPrinterModal';
import { useGoogleSheets } from '../context/GoogleSheetsContext';

interface OfficialReceiptProps {
  order: Order;
  orders?: Order[];
  onSelectOrder?: (order: Order) => void;
  onClose?: () => void;
  onOpenSheetsTab?: () => void;
  onEditOrder?: (order: Order) => void;
}

export const OfficialReceipt: React.FC<OfficialReceiptProps> = ({
  order,
  orders = [],
  onSelectOrder,
  onOpenSheetsTab,
  onEditOrder,
}) => {
  const [isPosModalOpen, setIsPosModalOpen] = useState<boolean>(false);
  const [thermalPrintNotice, setThermalPrintNotice] = useState<string | null>(null);
  const [orderLookupQuery, setOrderLookupQuery] = useState<string>('');
  const [showOrderLookupList, setShowOrderLookupList] = useState<boolean>(false);
  const [loadedOrderNotice, setLoadedOrderNotice] = useState<string | null>(null);
  const { needsAuth, sheetConfig, requestAppendOrder, syncStatusMessage } = useGoogleSheets();

  const filteredPastOrders = useMemo(() => {
    const q = orderLookupQuery.trim().toLowerCase();
    if (!q) return orders.slice(0, 12);
    return orders
      .filter((ord) => {
        return (
          ord.orderNumber.toLowerCase().includes(q) ||
          ord.customer.name.toLowerCase().includes(q) ||
          (ord.customer.phone || '').toLowerCase().includes(q) ||
          (ord.customer.idNumber || '').toLowerCase().includes(q) ||
          ord.deliveryDate.toLowerCase().includes(q)
        );
      })
      .slice(0, 15);
  }, [orders, orderLookupQuery]);

  const handleSelectPastOrder = (selected: Order) => {
    if (!onSelectOrder) return;
    onSelectOrder(selected);
    setShowOrderLookupList(false);
    setLoadedOrderNotice(
      `Nota Nº ${selected.orderNumber} (${selected.customer.name}) cargada y lista para reimprimir.`
    );
    setTimeout(() => setLoadedOrderNotice(null), 5000);
  };

  const handleThermalPrint = (ticketType: PosTicketType) => {
    setThermalPrintNotice(null);
    printThermalViaBrowser(order, '80mm', ticketType, {
      onBlocked: () => {
        setThermalPrintNotice(
          'Esta vista integrada bloqueó el diálogo de impresión. Abre la aplicación directamente en una pestaña nueva de Chrome/Edge (o usa Vista Previa / POS → USB) para imprimir directo en tu Epson TM-T20II.'
        );
      },
    });
  };

  const handlePrint = () => {
    window.print();
  };

  const handleShareCustomerWhatsApp = () => {
    openCustomerWhatsAppReceipt(order);
  };

  const handleShareBakeryWhatsApp = () => {
    const text = `Hola La Viña Dulce, tengo una consulta sobre mi Nota de Pedido Nº ${order.orderNumber} a nombre de ${order.customer.name}. Fecha de entrega: ${order.deliveryDate} a las ${order.deliveryTime}.`;
    const url = `https://wa.me/593995639050?text=${encodeURIComponent(text)}`;
    window.open(url, '_blank');
  };

  const statusInfo = STATUS_LABELS[order.status] || STATUS_LABELS.recibido;

  return (
    <div className="space-y-4 sm:space-y-6 max-w-2xl mx-auto">
      {/* Previous Order Lookup / Reprint Selector - hidden during print */}
      {orders.length > 0 && onSelectOrder && (
        <div className="no-print bg-white/90 backdrop-blur-md rounded-2xl border border-[#cfcbe0] p-3.5 sm:p-4 space-y-2.5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-[#f4effc] text-[#6d28a6] border border-[#dfd2f4] flex items-center justify-center shrink-0">
                <History className="w-4 h-4" />
              </div>
              <div>
                <span className="text-xs font-bold text-[#1a1826] block leading-tight">
                  Consultar Orden Anterior para Reimprimir
                </span>
                <span className="text-[11px] text-[#544f69] block">
                  Busca por número de pedido, cliente o teléfono ({orders.length} {orders.length === 1 ? 'orden disponible' : 'órdenes disponibles'})
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowOrderLookupList((prev) => !prev)}
              className="min-h-[34px] px-3 py-1 text-[11px] font-bold text-[#6d28a6] bg-[#f4effc] hover:bg-[#e8dbfb] border border-[#dfd2f4] rounded-lg transition-colors cursor-pointer"
            >
              {showOrderLookupList ? 'Ocultar lista' : `Ver órdenes (${orders.length})`}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
            <div className="sm:col-span-6 relative">
              <Search className="w-3.5 h-3.5 text-[#544f69] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={orderLookupQuery}
                onFocus={() => setShowOrderLookupList(true)}
                onChange={(e) => {
                  setOrderLookupQuery(e.target.value);
                  setShowOrderLookupList(true);
                }}
                placeholder="Buscar Nº pedido, nombre, CI o teléfono..."
                className="w-full min-h-[38px] pl-8 pr-3 py-1.5 bg-[#f7f6fc] border border-[#cfcbe0] rounded-xl text-xs text-[#1a1826] placeholder:text-[#7c7693] focus:outline-none focus:border-[#6d28a6]"
              />
            </div>

            <div className="sm:col-span-6">
              <select
                value={order.id}
                onChange={(e) => {
                  const found = orders.find((o) => o.id === e.target.value);
                  if (found) handleSelectPastOrder(found);
                }}
                aria-label="Seleccionar orden anterior"
                className="w-full min-h-[38px] px-3 py-1.5 bg-[#f7f6fc] border border-[#cfcbe0] rounded-xl text-xs font-semibold text-[#1a1826] focus:outline-none focus:border-[#6d28a6] cursor-pointer"
              >
                {orders.map((ord) => (
                  <option key={ord.id} value={ord.id}>
                    Nº {ord.orderNumber} · {ord.customer.name} · {ord.deliveryDate} (${ord.financials.totalValue.toFixed(2)})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {loadedOrderNotice && (
            <div className="px-3 py-2 bg-[#ecf7f4] border border-[#bfe2d8] rounded-xl text-[11px] font-semibold text-[#186053] flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5 shrink-0" />
              <span>{loadedOrderNotice}</span>
            </div>
          )}

          {showOrderLookupList && (
            <div className="border border-[#dcd9ea] rounded-xl bg-[#f7f6fc] max-h-56 overflow-y-auto divide-y divide-[#e7e5f2]">
              {filteredPastOrders.length === 0 ? (
                <div className="p-3 text-center text-xs text-[#544f69]">
                  No se encontraron órdenes que coincidan con "{orderLookupQuery}".
                </div>
              ) : (
                filteredPastOrders.map((ord) => {
                  const isCurrent = ord.id === order.id;
                  const ordStatus = STATUS_LABELS[ord.status] || STATUS_LABELS.recibido;
                  return (
                    <button
                      key={ord.id}
                      type="button"
                      onClick={() => handleSelectPastOrder(ord)}
                      className={`w-full text-left px-3 py-2 flex flex-wrap items-center justify-between gap-2 transition-colors cursor-pointer ${
                        isCurrent ? 'bg-[#f4effc]' : 'hover:bg-white'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono font-bold text-xs text-[#1a1826]">
                            Nº {ord.orderNumber}
                          </span>
                          <span className="text-xs font-semibold text-[#1a1826] truncate">
                            {ord.customer.name}
                          </span>
                          <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${ordStatus.colorClass}`}>
                            {ordStatus.label}
                          </span>
                        </div>
                        <div className="text-[11px] text-[#544f69] mt-0.5">
                          Entrega: {formatPosDeliveryDateWithWeekday(ord.deliveryDate)} · {ord.deliveryTime} hrs · Total ${ord.financials.totalValue.toFixed(2)}
                        </div>
                      </div>
                      <span
                        className={`text-[11px] font-bold px-2.5 py-1 rounded-lg shrink-0 ${
                          isCurrent
                            ? 'bg-[#6d28a6] text-white'
                            : 'bg-white border border-[#cfcbe0] text-[#6d28a6]'
                        }`}
                      >
                        {isCurrent ? 'Viendo ahora' : 'Cargar y Reimprimir'}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          )}
        </div>
      )}

      {/* Top action bar - hidden during print */}
      <div className="no-print bg-white/90 backdrop-blur-md rounded-2xl border border-[#cfcbe0] p-3.5 sm:p-4 space-y-3 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-[#3e3a52] uppercase tracking-wider">Estado de Taller:</span>
            <span className={`text-xs font-semibold px-2.5 py-1 rounded-md border ${statusInfo.colorClass}`}>
              {statusInfo.label}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:flex items-center gap-2 flex-wrap">
            {onEditOrder && order.status !== 'cancelado' && (
              <button
                type="button"
                onClick={() => onEditOrder(order)}
                className="min-h-[42px] flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#6d28a6] bg-[#f4effc] hover:bg-[#e8dbfb] border border-[#dfd2f4] rounded-lg transition-colors cursor-pointer"
                title="Editar datos de este pedido"
              >
                <Pencil className="w-3.5 h-3.5 text-[#6d28a6]" />
                <span>Editar</span>
              </button>
            )}
            <button
              onClick={handlePrint}
              className="min-h-[42px] flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#1a1826] bg-[#f7f6fc] hover:bg-[#eeecf7] border border-[#cfcbe0] rounded-lg transition-colors cursor-pointer"
              title="Imprimir nota completa en hoja Carta o A4"
            >
              <Printer className="w-3.5 h-3.5 text-[#6d28a6]" />
              <span>Imprimir Hoja (A4)</span>
            </button>
            <button
              onClick={() => {
                if (needsAuth || !sheetConfig) {
                  if (onOpenSheetsTab) onOpenSheetsTab();
                } else {
                  requestAppendOrder(order);
                }
              }}
              className="min-h-[42px] flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#186053] bg-[#ecf7f4] hover:bg-[#ddf1eb] border border-[#a7d6c8] rounded-lg transition-colors cursor-pointer"
              title={
                needsAuth || !sheetConfig
                  ? 'Conectar y seleccionar hoja de Google Sheets'
                  : `Enviar Nota Nº ${order.orderNumber} a Google Sheets`
              }
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-[#186053]" />
              <span>{needsAuth || !sheetConfig ? 'Conectar Sheets' : 'Guardar en Sheets'}</span>
            </button>
            <button
              onClick={handleShareBakeryWhatsApp}
              className="col-span-2 sm:col-span-1 min-h-[42px] flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-[#3e3a52] bg-[#f7f6fc] hover:bg-[#eeecf7] border border-[#cfcbe0] rounded-lg transition-colors cursor-pointer"
              title="Escribir a la pastelería"
            >
              <Share2 className="w-3.5 h-3.5 text-[#3e3a52]" />
              <span>Taller</span>
            </button>
          </div>
        </div>

        {syncStatusMessage && (
          <div className="px-3 py-2 bg-[#ecf7f4] border border-[#bfe2d8] rounded-lg text-xs text-[#186053] font-medium">
            {syncStatusMessage}
          </div>
        )}

        {/* Dedicated Prominent POS Thermal Printer Action (Epson TM-T20II 80mm) */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-[#f7f6fc] p-3.5 rounded-xl border border-[#dcd9ea]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-[#6d28a6] text-white flex items-center justify-center shrink-0">
              <Printer className="w-4 h-4" />
            </div>
            <div>
              <span className="text-xs font-bold text-[#1a1826] block">
                Impresora Térmica Epson TM-T20II (80mm · máx. 10 cm)
              </span>
              <span className="text-[11px] text-[#544f69] block">
                Formato compacto y nítido (máx. 10 cm c/u) con corte automático entre recibo del cliente y comanda
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleThermalPrint('customer')}
              className="min-h-[38px] flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#1a1826] bg-white hover:bg-[#f4effc] border border-[#cfcbe0] rounded-lg transition-colors cursor-pointer"
              title="Imprimir recibo detallado para el cliente en rollo 80mm"
            >
              <Printer className="w-3.5 h-3.5 text-[#6d28a6]" />
              <span>Recibo Cliente</span>
            </button>
            <button
              type="button"
              onClick={() => handleThermalPrint('kitchen')}
              className="min-h-[38px] flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#1a1826] bg-white hover:bg-[#ecf7f4] border border-[#cfcbe0] rounded-lg transition-colors cursor-pointer"
              title="Imprimir comanda completa de producción para taller en rollo 80mm"
            >
              <Printer className="w-3.5 h-3.5 text-[#217868]" />
              <span>Comanda Taller</span>
            </button>
            <button
              type="button"
              onClick={() => handleThermalPrint('all')}
              className="min-h-[38px] flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-white bg-[#6d28a6] hover:bg-[#561e85] active:scale-95 rounded-lg transition-all cursor-pointer"
              title="Imprimir recibo del cliente y comanda de taller con corte entre ambos (80mm)"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Imprimir Ambos (80mm)</span>
            </button>
            <button
              type="button"
              onClick={() => setIsPosModalOpen(true)}
              className="min-h-[38px] flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#186053] bg-[#ecf7f4] hover:bg-[#ddf1eb] border border-[#bfe2d8] rounded-lg transition-colors cursor-pointer"
              title="Vista previa 80mm, conexión USB, Bluetooth o ajustes Epson TM-T20II"
            >
              <Settings2 className="w-3.5 h-3.5 text-[#217868]" />
              <span>Vista Previa / POS</span>
            </button>
          </div>
          {thermalPrintNotice && (
            <div className="w-full px-3 py-2 bg-[#fef7ec] border border-[#f3dfc1] rounded-lg text-[11px] text-[#8a4f0e] font-medium">
              {thermalPrintNotice}
            </div>
          )}
        </div>

        {/* Dedicated Prominent Customer WhatsApp Action */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-[#ecf7f4] p-3 rounded-xl border border-[#bfe2d8]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#186053] text-white flex items-center justify-center shrink-0">
              <MessageCircle className="w-4 h-4" />
            </div>
            <div>
              <span className="text-xs font-bold text-[#1a1826] block">
                Enviar Recibo al WhatsApp del Cliente
              </span>
              <span className="text-[11px] text-[#186053]">
                Destinatario: {order.customer.name} ({order.customer.phone})
              </span>
            </div>
          </div>

          <button
            onClick={handleShareCustomerWhatsApp}
            className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-[#186053] hover:bg-[#124b40] active:scale-95 rounded-lg transition-all cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Enviar Recibo WhatsApp</span>
          </button>
        </div>
      </div>

      {/* THE PHYSICAL NOTA DE PEDIDO REPLICA */}
      <div className="receipt-printable bg-white border border-stone-300 rounded-xl shadow-sm p-4 sm:p-8 text-stone-900 relative">
        {/* UPPER SLIP: COMPROBANTE DE PAGO Y CLIENTE */}
        <div className="pb-5 sm:pb-6">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-stone-300 pb-4">
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
              <BakeryLogo variant="horizontal" size="md" showSubtitle={false} showTomaPedidos={true} />
              <div className="sm:border-l sm:border-stone-200 sm:pl-3 text-[11px] text-stone-600">
                <p className="font-medium text-stone-700">
                  {BAKERY_INFO.subtitle}
                </p>
                <p className="text-[10px] text-stone-500 mt-0.5">
                  📍 {BAKERY_INFO.address}
                </p>
                <p className="text-[11px] font-bold text-stone-800 mt-0.5 flex items-center gap-1 font-mono">
                  📞 {BAKERY_INFO.phone}
                </p>
              </div>
            </div>

            <div className="text-right">
              <div className="inline-block bg-stone-900 text-white text-[11px] font-bold tracking-wider px-3 py-1 rounded-sm uppercase">
                NOTA DE PEDIDO
              </div>
              <div className="mt-2 receipt-stamp-number text-lg sm:text-xl">
                Nº {order.orderNumber}
              </div>
              <div className="text-[10px] text-stone-500 mt-0.5">
                Copia Cliente
              </div>
            </div>
          </div>

          {/* Customer and financial details grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 mt-4 text-xs">
            <div className="space-y-2">
              <div className="flex items-baseline border-b border-stone-200 pb-1">
                <span className="font-bold text-stone-700 min-w-[70px]">Sr. (es):</span>
                <span className="font-medium text-stone-900 truncate">{order.customer.name}</span>
              </div>
              <div className="grid grid-cols-2 gap-2 border-b border-stone-200 pb-1">
                <div className="flex items-baseline">
                  <span className="font-bold text-stone-700 mr-1.5">RUC/CI:</span>
                  <span className="font-mono text-stone-900">{order.customer.idNumber || 'Consumidor Final'}</span>
                </div>
                <div className="flex items-baseline">
                  <span className="font-bold text-stone-700 mr-1.5">Teléf:</span>
                  <span className="font-mono text-stone-900">{order.customer.phone}</span>
                </div>
              </div>
              <div className="flex items-baseline border-b border-stone-200 pb-1">
                <span className="font-bold text-stone-700 min-w-[70px]">Entrega:</span>
                <span className="text-stone-900 truncate font-semibold">
                  Retiro en Tienda (18 de Noviembre 211-11 y Mercadillo)
                </span>
              </div>
            </div>

            {/* Delivery Date & Financial Summary */}
            <div className="space-y-2 bg-stone-50 p-3 rounded-lg border border-stone-200">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <span className="text-[10px] uppercase font-semibold text-stone-500 block">Fecha Entrega:</span>
                  <span className="font-bold text-stone-900 text-xs">{order.deliveryDate}</span>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-semibold text-stone-500 block">Hora:</span>
                  <span className="font-bold text-stone-900 text-xs">{order.deliveryTime}</span>
                </div>
              </div>

              <div className="pt-2 border-t border-stone-200 space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="font-semibold text-stone-700">Valor Total:</span>
                  <span className="font-bold font-mono text-stone-900">${order.financials.totalValue.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-xs text-[#6d28a6] font-semibold">
                  <span>Abono (Anticipo):</span>
                  <span className="font-bold font-mono">-${order.financials.depositPaid.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-xs pt-1 border-t border-dashed border-stone-300 font-bold">
                  <span className={order.financials.balanceDue > 0 ? 'text-amber-800' : 'text-stone-700'}>
                    Saldo Pendiente:
                  </span>
                  <span className={`font-mono text-sm ${order.financials.balanceDue > 0 ? 'text-amber-800' : 'text-[#186053]'}`}>
                    ${order.financials.balanceDue.toFixed(2)}
                  </span>
                </div>
                <div className="pt-2 border-t border-stone-200 text-[11px] space-y-0.5">
                  <div className="flex justify-between">
                    <span className="text-stone-500 font-semibold">Forma de Pago:</span>
                    <span className="font-bold text-stone-900 uppercase">
                      {order.financials.paymentMethod === 'efectivo' && 'EFECTIVO'}
                      {order.financials.paymentMethod === 'ahorita' && 'AHORITA BANCO DE LOJA'}
                      {order.financials.paymentMethod === 'deuna' && 'DE UNA BANCO PICHINCHA'}
                      {order.financials.paymentMethod === 'pago_mego' && 'PAGO MEGO'}
                      {order.financials.paymentMethod === 'jep_fast' && 'JEP FAST'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-stone-500 font-semibold">Nº Transacción / Ref:</span>
                    <span className="font-mono font-bold text-stone-900">
                      {order.financials.paymentReference || 'N/A'}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Términos y Condiciones - Formato Conciso Ahorro de Espacio */}
          <div className="mt-2.5 p-2 bg-stone-50 rounded border border-stone-200 text-[10px] text-stone-700 leading-snug">
            <strong>Términos:</strong> Pedido agendado con anticipo registrado. Retiro exclusivo en tienda en la fecha y hora indicadas presentando esta nota de pedido física o digital.
          </div>

          {/* Payment Methods Banner compacto de una línea */}
          <div className="mt-2 border-t border-stone-200 pt-1.5 flex flex-wrap items-center justify-between gap-1 text-[10px]">
            <span className="font-bold text-stone-800 uppercase tracking-wide">Canales Oficiales:</span>
            <div className="flex flex-wrap items-center gap-1 font-mono font-medium text-stone-700">
              <span className="px-1.5 py-0.5 bg-stone-100 rounded border border-stone-200">Efectivo</span>
              <span className="px-1.5 py-0.5 bg-stone-100 rounded border border-stone-200">Ahorita B. Loja</span>
              <span className="px-1.5 py-0.5 bg-stone-100 rounded border border-stone-200">De Una B. Pichincha</span>
              <span className="px-1.5 py-0.5 bg-stone-100 rounded border border-stone-200">Pago Mego</span>
              <span className="px-1.5 py-0.5 bg-stone-100 rounded border border-stone-200">JEP Fast</span>
            </div>
          </div>
        </div>

        {/* PERFORATED CUT LINE - COMPACT */}
        <div className="relative my-3 py-1">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-dashed border-stone-400"></div>
          </div>
          <div className="relative flex justify-center text-[9px] uppercase font-mono text-stone-500 bg-white px-2.5 w-fit mx-auto">
            ✂ Desprender · Comanda de Taller / Producción
          </div>
        </div>

        {/* LOWER SLIP: ORDEN DE TALLER / PASTELERÍA - CORTO Y CONCISO */}
        <div className="border-2 border-stone-800 rounded-lg p-3.5 sm:p-4 bg-white space-y-2.5">
          <div className="flex justify-between items-center border-b-2 border-stone-800 pb-2">
            <div className="flex items-center gap-2 flex-wrap">
              <BakeryLogo variant="icon" size="xs" />
              <span className="bg-stone-900 text-white text-[10px] font-bold px-2 py-0.5 rounded-sm uppercase tracking-wide">
                COMANDA DE PRODUCCION · TALLER
              </span>
            </div>
            <div className="receipt-stamp-number text-base font-bold">
              Nº {order.orderNumber}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-1 text-xs">
            <div className="flex items-baseline border-b border-stone-200 pb-0.5">
              <span className="font-bold text-stone-800 min-w-[55px]">Cliente:</span>
              <span className="text-stone-900 font-medium truncate">{order.customer.name} ({order.customer.phone})</span>
            </div>
            <div className="flex items-baseline border-b border-stone-200 pb-0.5">
              <span className="font-bold text-stone-800 min-w-[55px]">Motivo:</span>
              <span className="text-stone-900 font-semibold uppercase">{order.cake.occasion}</span>
            </div>
          </div>

          {/* Counts and molds strip */}
          <div className="grid grid-cols-3 gap-1.5 bg-stone-50 p-2 rounded border border-stone-200 text-xs">
            <div>
              <span className="font-bold text-stone-600 block text-[9px] uppercase">Pasteles</span>
              <span className="text-xs font-bold text-stone-900">{order.cake.cakeCount} un.</span>
            </div>
            <div>
              <span className="font-bold text-stone-600 block text-[9px] uppercase">Porciones</span>
              <span className="text-xs font-bold text-stone-900">{order.cake.portions}</span>
            </div>
            <div>
              <span className="font-bold text-stone-600 block text-[9px] uppercase">Molde(s)</span>
              <span className="text-xs font-medium text-stone-900 truncate block">{order.cake.moldType || 'Estándar'}</span>
            </div>
          </div>

          {/* Masa, Shape & Fillings in a clean compact box */}
          <div className="bg-stone-50 p-2 rounded border border-stone-200 text-xs space-y-1">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <div>
                <span className="font-bold text-stone-700">Masa: </span>
                <span className="font-semibold text-stone-900">
                  {order.cake.dough === 'Otra' ? (order.cake.customDoughText || 'Otra') : order.cake.dough}
                </span>
              </div>
              <div>
                <span className="font-bold text-stone-700">Forma: </span>
                <span className="font-semibold text-stone-900">{order.cake.shape}</span>
              </div>
              <div>
                <span className="font-bold text-stone-700">Rellenos: </span>
                <span className="font-semibold text-stone-900">
                  {order.cake.fillings.length > 0 ? order.cake.fillings.join(' · ') : 'Sin relleno'}
                </span>
              </div>
            </div>

            {(order.cake.hasEdiblePaper || order.cake.hasTopper || order.cake.hasCustomTopper) && (
              <div className="pt-1 border-t border-stone-200 flex flex-wrap items-center gap-2 text-[11px]">
                <span className="font-bold text-stone-700">Extras:</span>
                {order.cake.hasEdiblePaper && (
                  <span className="px-1.5 py-0.5 bg-stone-200 text-stone-900 rounded font-semibold text-[10px]">✓ Papel Comestible</span>
                )}
                {order.cake.hasTopper && (
                  <span className="px-1.5 py-0.5 bg-stone-200 text-stone-900 rounded font-semibold text-[10px]">✓ Topper Personalizado</span>
                )}
                {order.cake.hasCustomTopper && (
                  <span className="px-1.5 py-0.5 bg-stone-200 text-stone-900 rounded font-semibold text-[10px]">✓ Otro: {order.cake.customTopperText || 'Topper'}</span>
                )}
              </div>
            )}
          </div>

          {/* Decoración details with paper ruled style */}
          <div className="bg-stone-50/70 p-2 rounded border border-stone-200 text-xs space-y-1">
            <div className="flex items-baseline gap-1">
              <span className="font-bold text-stone-800 shrink-0">Decoración:</span>
              <span className="italic text-stone-800 text-[11px] leading-snug">
                {order.cake.decorationNotes || 'Diseño según motivo.'}
              </span>
            </div>
            {order.cake.cakeMessage && (
              <div className="flex items-baseline gap-1 pt-0.5 border-t border-stone-200/60">
                <span className="font-bold text-stone-800 shrink-0">Mensaje pastel:</span>
                <span className="italic text-[#6d28a6] font-semibold text-[11px]">
                  "{order.cake.cakeMessage}"
                </span>
              </div>
            )}
          </div>

          {/* Delivery Date & Time and Balance Due */}
          <div className="pt-1.5 border-t border-stone-300 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-3">
              <div>
                <span className="text-[9px] uppercase font-bold text-stone-500 block">Fecha Entrega:</span>
                <span className="font-bold text-stone-900">
                  {formatPosDeliveryDateWithWeekday(order.deliveryDate)} ({order.deliveryDate})
                </span>
              </div>
              <div>
                <span className="text-[9px] uppercase font-bold text-stone-500 block">Hora:</span>
                <span className="font-bold text-stone-900">{order.deliveryTime} hrs</span>
              </div>
            </div>

            <div className="text-right">
              <span className="text-[9px] uppercase font-bold text-stone-500 block">Saldo por Cobrar:</span>
              <span className={`font-mono font-bold text-sm ${order.financials.balanceDue > 0 ? 'text-amber-800' : 'text-[#186053]'}`}>
                {order.financials.balanceDue > 0 ? `$${order.financials.balanceDue.toFixed(2)}` : 'CANCELADO ($0.00)'}
              </span>
            </div>
          </div>
        </div>

        {/* Security watermark footer */}
        <div className="mt-2.5 pt-1.5 border-t border-stone-200 flex flex-wrap items-center justify-between text-[9px] text-stone-500 gap-2">
          <div className="flex items-center gap-1">
            <ShieldCheck className="w-3 h-3 text-stone-400" />
            <span>Documento Oficial Electrónico · La Viña Dulce Loja</span>
          </div>
          <div className="flex items-center gap-3 font-mono">
            {order.vendedor && <span>Atendido por: {order.vendedor}</span>}
            <span>Ref: {order.financials.paymentReference || 'VENTANILLA-LOJA'}</span>
          </div>
        </div>
      </div>

      {/* Bottom Dispatch Action Bar - Hidden during print */}
      <div className="no-print bg-white/90 backdrop-blur-md rounded-2xl border border-[#dcd9ea] p-5 shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="text-center sm:text-left">
            <h4 className="font-serif-title font-bold text-[#1a1826] text-sm">
              ¿Deseas enviar el comprobante al cliente?
            </h4>
            <p className="text-xs text-[#544f69] mt-0.5">
              Envía el desglose completo de la Nota de Pedido Nº {order.orderNumber} con un solo toque al WhatsApp registrado.
            </p>
          </div>

          <button
            onClick={handleShareCustomerWhatsApp}
            className="w-full sm:w-auto px-5 py-2.5 bg-[#186053] hover:bg-[#124b40] active:scale-95 text-white font-bold text-xs rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer shrink-0"
          >
            <MessageCircle className="w-4 h-4" />
            <span>Enviar al WhatsApp ({order.customer.phone})</span>
          </button>
        </div>
      </div>

      {/* POS Printer Modal */}
      <PosPrinterModal
        order={order}
        isOpen={isPosModalOpen}
        onClose={() => setIsPosModalOpen(false)}
      />
    </div>
  );
};
