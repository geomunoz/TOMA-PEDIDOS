import React, { useState } from 'react';
import { Order } from '../types/order';
import { BAKERY_INFO, STATUS_LABELS } from '../data/constants';
import { Printer, Share2, ShieldCheck, MessageCircle, Send, Settings2, FileSpreadsheet } from 'lucide-react';
import { openCustomerWhatsAppReceipt } from '../utils/whatsapp';
import { printThermalViaBrowser } from '../utils/posPrinter';
import { BakeryLogo } from './BakeryLogo';
import { PosPrinterModal } from './PosPrinterModal';
import { useGoogleSheets } from '../context/GoogleSheetsContext';

interface OfficialReceiptProps {
  order: Order;
  onClose?: () => void;
  onOpenSheetsTab?: () => void;
}

export const OfficialReceipt: React.FC<OfficialReceiptProps> = ({ order, onOpenSheetsTab }) => {
  const [isPosModalOpen, setIsPosModalOpen] = useState<boolean>(false);
  const { needsAuth, sheetConfig, requestAppendOrder, syncStatusMessage } = useGoogleSheets();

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
    <div className="space-y-6 max-w-2xl mx-auto">
      {/* Top action bar - hidden during print */}
      <div className="no-print bg-white rounded-2xl border border-[#e3e0d8] p-4 space-y-3 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-[#57534e] uppercase tracking-wider">Estado de Taller:</span>
            <span className={`text-xs font-semibold px-2.5 py-1 rounded-md border ${statusInfo.colorClass}`}>
              {statusInfo.label}
            </span>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={handlePrint}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#44403c] bg-[#faf8f5] hover:bg-[#f1eee8] border border-[#d6d1c7] rounded-lg transition-colors cursor-pointer"
              title="Imprimir formato físico"
            >
              <Printer className="w-3.5 h-3.5 text-[#6d3b47]" />
              <span>Imprimir Nota</span>
            </button>
            <button
              onClick={() => {
                if (needsAuth || !sheetConfig) {
                  if (onOpenSheetsTab) onOpenSheetsTab();
                } else {
                  requestAppendOrder(order);
                }
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#2d5649] bg-[#eef5f2] hover:bg-[#dfeee8] border border-[#c8ded6] rounded-lg transition-colors cursor-pointer"
              title={
                needsAuth || !sheetConfig
                  ? 'Conectar y seleccionar hoja de Google Sheets'
                  : `Enviar Nota Nº ${order.orderNumber} a Google Sheets`
              }
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-[#3a6b5c]" />
              <span>{needsAuth || !sheetConfig ? 'Conectar Sheets' : 'Guardar en Sheets'}</span>
            </button>
            <button
              onClick={handleShareBakeryWhatsApp}
              className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#57534e] bg-[#faf8f5] hover:bg-[#f1eee8] border border-[#e3e0d8] rounded-lg transition-colors cursor-pointer"
              title="Escribir a la pastelería"
            >
              <Share2 className="w-3.5 h-3.5 text-[#57534e]" />
              <span className="hidden sm:inline">Taller</span>
            </button>
          </div>
        </div>

        {syncStatusMessage && (
          <div className="px-3 py-2 bg-[#eef5f2] border border-[#c8ded6] rounded-lg text-xs text-[#2d5649] font-medium">
            {syncStatusMessage}
          </div>
        )}

        {/* Dedicated Prominent POS Thermal Printer Action */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-[#faf8f5] p-3 rounded-xl border border-[#e3e0d8]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#6d3b47] text-white flex items-center justify-center shrink-0">
              <Printer className="w-4 h-4" />
            </div>
            <div>
              <span className="text-xs font-bold text-[#1f1e1c] flex flex-wrap items-center gap-1.5">
                <span>Impresora Punto de Venta (POS)</span>
                <span className="text-[10px] font-semibold uppercase text-[#2d5649] bg-[#eef5f2] px-2 py-0.5 rounded border border-[#c8ded6]">
                  Tickets Cortos · Ahorro de Papel
                </span>
              </span>
              <span className="text-[11px] text-[#57534e]">
                Imprima tickets cortos y sencillos para cliente o comanda de taller sin desperdiciar papel
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => printThermalViaBrowser(order, '80mm', 'customer')}
              className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#1f1e1c] bg-white hover:bg-[#f5eef0] border border-[#d6d1c7] rounded-lg transition-colors cursor-pointer"
              title="Imprimir solo ticket de cliente (corto y sencillo)"
            >
              <Printer className="w-3.5 h-3.5 text-[#6d3b47]" />
              <span>Ticket Cliente</span>
            </button>
            <button
              onClick={() => printThermalViaBrowser(order, '80mm', 'kitchen')}
              className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#1f1e1c] bg-white hover:bg-[#eef5f2] border border-[#d6d1c7] rounded-lg transition-colors cursor-pointer"
              title="Imprimir solo comanda de taller (corta y directa)"
            >
              <Printer className="w-3.5 h-3.5 text-[#3a6b5c]" />
              <span>Comanda Taller</span>
            </button>
            <button
              onClick={() => printThermalViaBrowser(order, '80mm', 'all')}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-[#6d3b47] hover:bg-[#572d37] active:scale-95 rounded-lg transition-all cursor-pointer"
              title="Imprimir ambos tickets en formato corto (80mm)"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Ambos Cortos</span>
            </button>
            <button
              onClick={() => setIsPosModalOpen(true)}
              className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-[#2d5649] bg-[#eef5f2] hover:bg-[#dfeee8] border border-[#c8ded6] rounded-lg transition-colors cursor-pointer"
              title="Conectar impresora POS, Bluetooth, USB y opciones"
            >
              <Settings2 className="w-3.5 h-3.5 text-[#3a6b5c]" />
              <span>Conectar POS</span>
            </button>
          </div>
        </div>

        {/* Dedicated Prominent Customer WhatsApp Action */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-[#eef5f2] p-3 rounded-xl border border-[#c8ded6]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#2d5649] text-white flex items-center justify-center shrink-0">
              <MessageCircle className="w-4 h-4" />
            </div>
            <div>
              <span className="text-xs font-bold text-[#1f1e1c] block">
                Enviar Recibo al WhatsApp del Cliente
              </span>
              <span className="text-[11px] text-[#2d5649]">
                Destinatario: {order.customer.name} ({order.customer.phone})
              </span>
            </div>
          </div>

          <button
            onClick={handleShareCustomerWhatsApp}
            className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-[#2d5649] hover:bg-[#23453a] active:scale-95 rounded-lg transition-all cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Enviar Recibo WhatsApp</span>
          </button>
        </div>
      </div>

      {/* THE PHYSICAL NOTA DE PEDIDO REPLICA */}
      <div className="receipt-printable bg-white border border-stone-300 rounded-xl shadow-sm p-6 sm:p-8 text-stone-900 relative">
        {/* UPPER SLIP: COMPROBANTE DE PAGO Y CLIENTE */}
        <div className="pb-6">
          <div className="flex items-start justify-between border-b border-stone-300 pb-4">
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
                <div className="flex justify-between text-xs text-[#6d3b47] font-semibold">
                  <span>Abono (Anticipo):</span>
                  <span className="font-bold font-mono">-${order.financials.depositPaid.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-xs pt-1 border-t border-dashed border-stone-300 font-bold">
                  <span className={order.financials.balanceDue > 0 ? 'text-amber-800' : 'text-stone-700'}>
                    Saldo Pendiente:
                  </span>
                  <span className={`font-mono text-sm ${order.financials.balanceDue > 0 ? 'text-amber-800' : 'text-[#2d5649]'}`}>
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
                <span className="italic text-[#6d3b47] font-semibold text-[11px]">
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
                <span className="font-bold text-stone-900">{order.deliveryDate}</span>
              </div>
              <div>
                <span className="text-[9px] uppercase font-bold text-stone-500 block">Hora:</span>
                <span className="font-bold text-stone-900">{order.deliveryTime} hrs</span>
              </div>
            </div>

            <div className="text-right">
              <span className="text-[9px] uppercase font-bold text-stone-500 block">Saldo por Cobrar:</span>
              <span className={`font-mono font-bold text-sm ${order.financials.balanceDue > 0 ? 'text-amber-800' : 'text-[#2d5649]'}`}>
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
      <div className="no-print bg-white rounded-2xl border border-[#e3e0d8] p-5 shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="text-center sm:text-left">
            <h4 className="font-serif-title font-bold text-[#1f1e1c] text-sm">
              ¿Deseas enviar el comprobante al cliente?
            </h4>
            <p className="text-xs text-[#57534e] mt-0.5">
              Envía el desglose completo de la Nota de Pedido Nº {order.orderNumber} con un solo toque al WhatsApp registrado.
            </p>
          </div>

          <button
            onClick={handleShareCustomerWhatsApp}
            className="w-full sm:w-auto px-5 py-2.5 bg-[#2d5649] hover:bg-[#23453a] active:scale-95 text-white font-bold text-xs rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer shrink-0"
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
