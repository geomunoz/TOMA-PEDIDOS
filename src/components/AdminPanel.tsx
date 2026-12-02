import React, { useState, useRef } from 'react';
import { Order, OrderStatus } from '../types/order';
import { STATUS_LABELS } from '../data/constants';
import {
  FileText,
  Search,
  ChevronRight,
  MessageCircle,
  Printer,
  Upload,
  RotateCcw,
  Image as ImageIcon,
  CheckCircle2,
  FileSpreadsheet,
  UploadCloud
} from 'lucide-react';
import { playNotificationDing } from '../utils/audio';
import { openCustomerWhatsAppReceipt } from '../utils/whatsapp';
import {
  BakeryLogo,
  saveCustomBakeryLogo,
  clearCustomBakeryLogo,
  getCustomBakeryLogo
} from './BakeryLogo';
import { PosPrinterModal } from './PosPrinterModal';
import { useGoogleSheets } from '../context/GoogleSheetsContext';

interface AdminPanelProps {
  orders: Order[];
  onUpdateOrderStatus: (orderId: string, newStatus: OrderStatus, comment: string) => void;
  onViewReceipt: (order: Order) => void;
  onOpenSheetsTab?: () => void;
}

export const AdminPanel: React.FC<AdminPanelProps> = ({
  orders,
  onUpdateOrderStatus,
  onViewReceipt,
  onOpenSheetsTab
}) => {
  const { needsAuth, sheetConfig, isSyncing, requestSyncAllOrders, syncStatusMessage } =
    useGoogleSheets();
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [selectedPosOrder, setSelectedPosOrder] = useState<Order | null>(null);
  const [isPosModalOpen, setIsPosModalOpen] = useState<boolean>(false);
  const [hasCustomLogo, setHasCustomLogo] = useState<boolean>(() => Boolean(getCustomBakeryLogo()));
  const [logoStatusMessage, setLogoStatusMessage] = useState<string | null>(null);
  const logoFileInputRef = useRef<HTMLInputElement | null>(null);

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        saveCustomBakeryLogo(reader.result);
        setHasCustomLogo(true);
        setLogoStatusMessage('Logo original aplicado en toda la aplicación y notas de pedido.');
        setTimeout(() => setLogoStatusMessage(null), 4000);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleRestoreOriginalEmblem = () => {
    clearCustomBakeryLogo();
    setHasCustomLogo(false);
    setLogoStatusMessage('Se restauró el emblema original VD de La Viña Dulce.');
    setTimeout(() => setLogoStatusMessage(null), 4000);
  };

  // Financial and status aggregations
  const totalOrders = orders.length;
  const inProduction = orders.filter(o => o.status === 'en_horneado' || o.status === 'en_decoracion').length;
  const readyForPickup = orders.filter(o => o.status === 'listo_despacho').length;
  const totalBalanceDue = orders.reduce((acc, o) => acc + o.financials.balanceDue, 0);

  // Filtering
  const filteredOrders = orders.filter(order => {
    const matchesFilter = filterStatus === 'all' || order.status === filterStatus;
    const matchesSearch =
      order.orderNumber.includes(searchTerm) ||
      order.customer.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      order.customer.phone.includes(searchTerm) ||
      order.cake.occasion.toLowerCase().includes(searchTerm.toLowerCase());
    return matchesFilter && matchesSearch;
  });

  const getNextStatus = (current: OrderStatus): OrderStatus | null => {
    switch (current) {
      case 'recibido':
        return 'anticipo_confirmado';
      case 'anticipo_confirmado':
        return 'en_horneado';
      case 'en_horneado':
        return 'en_decoracion';
      case 'en_decoracion':
        return 'control_calidad';
      case 'control_calidad':
        return 'listo_despacho';
      case 'listo_despacho':
        return 'entregado';
      default:
        return null;
    }
  };

  const handleAdvanceStatus = (order: Order) => {
    const next = getNextStatus(order.status);
    if (!next) return;

    let comment = `Estado actualizado a ${STATUS_LABELS[next]?.label} por taller.`;
    if (next === 'en_horneado') comment = `Masa ${order.cake.dough} en proceso de horneado.`;
    if (next === 'en_decoracion') comment = `Masa enfriada, aplicando rellenos (${order.cake.fillings.join(', ')}).`;
    if (next === 'control_calidad') comment = 'Decoración completada. Inspección de calidad y refrigeración.';
    if (next === 'listo_despacho') comment = 'Pastel listo y empacado para entrega al cliente.';
    if (next === 'entregado') comment = 'Pastel entregado satisfactoriamente.';

    playNotificationDing();
    onUpdateOrderStatus(order.id, next, comment);
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* Header and summary metrics */}
      <div className="bg-white rounded-2xl border border-[#e3e0d8] p-6 md:p-8 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#ece9e2] pb-5">
          <div className="flex items-center gap-3.5">
            <BakeryLogo variant="horizontal" size="md" showSubtitle={false} showTomaPedidos={true} />
            <div>
              <span className="text-[11px] font-bold tracking-wider text-[#6d3b47] bg-[#f5eef0] px-2.5 py-0.5 rounded uppercase border border-[#e2cfd4]">
                Taller & Mostrador Loja
              </span>
              <h2 className="font-serif-title text-2xl font-bold text-[#1f1e1c] mt-1">
                Panel Administrativo de Pedidos
              </h2>
              <p className="text-xs sm:text-sm text-[#57534e] mt-0.5">
                Gestión de notas de pedido, avance de producción en pastelería y registro de cobros.
              </p>
            </div>
          </div>
          <div className="text-right text-xs text-[#57534e] font-mono bg-[#faf8f5] px-3 py-1.5 rounded-lg border border-[#e3e0d8]">
            {new Date().toLocaleDateString('es-EC', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
          </div>
        </div>

        {/* 4-KPI Metric Row */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-6">
          <div className="bg-[#faf8f5] p-4 rounded-xl border border-[#e3e0d8]">
            <span className="text-[11px] font-bold uppercase text-[#57534e] block">Total Notas Activas</span>
            <span className="text-2xl font-bold font-mono text-[#1f1e1c] block mt-1">{totalOrders}</span>
            <span className="text-[11px] text-[#6d3b47] font-medium">Registradas en sistema</span>
          </div>

          <div className="bg-[#faf8f5] p-4 rounded-xl border border-[#e3e0d8]">
            <span className="text-[11px] font-bold uppercase text-[#57534e] block">En Producción Taller</span>
            <span className="text-2xl font-bold font-mono text-[#6d3b47] block mt-1">{inProduction}</span>
            <span className="text-[11px] text-[#57534e]">Horneando o decorando</span>
          </div>

          <div className="bg-[#faf8f5] p-4 rounded-xl border border-[#e3e0d8]">
            <span className="text-[11px] font-bold uppercase text-[#57534e] block">Listos para Entrega</span>
            <span className="text-2xl font-bold font-mono text-[#3a6b5c] block mt-1">{readyForPickup}</span>
            <span className="text-[11px] text-[#57534e]">En vitrina refrigerada</span>
          </div>

          <div className="bg-[#faf8f5] p-4 rounded-xl border border-[#e3e0d8]">
            <span className="text-[11px] font-bold uppercase text-[#57534e] block">Saldos por Cobrar</span>
            <span className="text-2xl font-bold font-mono text-[#1f1e1c] block mt-1">${totalBalanceDue.toFixed(2)}</span>
            <span className="text-[11px] text-[#57534e]">A liquidar al retirar</span>
          </div>
        </div>

        {/* Original Logo Upload / Restore Strip */}
        <div className="mt-5 pt-4 border-t border-[#ece9e2] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs text-[#44403c]">
            <div className="w-8 h-8 rounded-lg bg-[#faf8f5] border border-[#e3e0d8] flex items-center justify-center shrink-0">
              <ImageIcon className="w-4 h-4 text-[#6d3b47]" />
            </div>
            <div>
              <span className="font-semibold text-[#1f1e1c] block">
                Logo Original de la Pastelería
              </span>
              <span className="text-[11px] text-[#57534e]">
                {hasCustomLogo
                  ? 'Mostrando imagen personalizada cargada desde este equipo.'
                  : 'Mostrando el emblema original VD. Puedes cargar tu archivo PNG/JPG si deseas reemplazarlo.'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <input
              ref={logoFileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/svg+xml"
              onChange={handleLogoUpload}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => logoFileInputRef.current?.click()}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#6d3b47] hover:bg-[#572d37] rounded-lg transition-colors cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{hasCustomLogo ? 'Cambiar Imagen de Logo' : 'Subir Logo Original'}</span>
            </button>
            {hasCustomLogo && (
              <button
                type="button"
                onClick={handleRestoreOriginalEmblem}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#44403c] bg-[#faf8f5] hover:bg-[#f1eee8] border border-[#d6d1c7] rounded-lg transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Restaurar Emblema VD</span>
              </button>
            )}
          </div>
        </div>

        {logoStatusMessage && (
          <div className="mt-3 px-3 py-2 bg-[#eef5f2] border border-[#c8ded6] rounded-lg flex items-center gap-2 text-xs text-[#2d5649] font-medium">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{logoStatusMessage}</span>
          </div>
        )}

        {/* Google Sheets Sync Strip */}
        <div className="mt-4 pt-4 border-t border-[#ece9e2] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs text-[#44403c]">
            <div className="w-8 h-8 rounded-lg bg-[#eef5f2] border border-[#c8ded6] flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-4 h-4 text-[#3a6b5c]" />
            </div>
            <div>
              <span className="font-semibold text-[#1f1e1c] block">
                Respaldo en Google Sheets
              </span>
              <span className="text-[11px] text-[#57534e]">
                {needsAuth
                  ? 'Inicia sesión con Google para sincronizar tus notas de pedido.'
                  : sheetConfig
                  ? `Hoja vinculada: ${sheetConfig.spreadsheetTitle} (${sheetConfig.sheetTitle})`
                  : 'Conecta o crea una hoja de cálculo para respaldar los pedidos.'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {!needsAuth && sheetConfig && (
              <button
                type="button"
                disabled={isSyncing}
                onClick={() => requestSyncAllOrders(orders)}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#3a6b5c] hover:bg-[#2d5649] rounded-lg transition-colors cursor-pointer disabled:opacity-50"
              >
                <UploadCloud className="w-3.5 h-3.5" />
                <span>Sincronizar {orders.length} Pedidos</span>
              </button>
            )}
            {onOpenSheetsTab && (
              <button
                type="button"
                onClick={onOpenSheetsTab}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#2d5649] bg-[#eef5f2] hover:bg-[#dfeee8] border border-[#c8ded6] rounded-lg transition-colors cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>{needsAuth || !sheetConfig ? 'Conectar Google Sheets' : 'Abrir Google Sheets'}</span>
              </button>
            )}
          </div>
        </div>

        {syncStatusMessage && (
          <div className="mt-3 px-3 py-2 bg-[#eef5f2] border border-[#c8ded6] rounded-lg flex items-center gap-2 text-xs text-[#2d5649] font-medium">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{syncStatusMessage}</span>
          </div>
        )}
      </div>

      {/* Filter and search bar */}
      <div className="bg-white rounded-2xl border border-[#e3e0d8] p-4 shadow-xs flex flex-col md:flex-row items-center justify-between gap-4">
        {/* Filter buttons */}
        <div className="flex items-center gap-1.5 overflow-x-auto w-full md:w-auto pb-1 md:pb-0">
          {[
            { id: 'all', label: 'Todos' },
            { id: 'anticipo_confirmado', label: 'Confirmados' },
            { id: 'en_horneado', label: 'Horneando' },
            { id: 'en_decoracion', label: 'Decoración' },
            { id: 'listo_despacho', label: 'Listos' },
            { id: 'entregado', label: 'Entregados' },
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setFilterStatus(tab.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap transition-colors cursor-pointer ${
                filterStatus === tab.id
                  ? 'bg-[#6d3b47] text-white font-bold'
                  : 'bg-[#faf8f5] text-[#44403c] hover:bg-[#f1eee8] border border-[#e3e0d8]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Search input */}
        <div className="relative w-full md:w-72">
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar por Nº, cliente o teléfono..."
            className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#faf8f5] border border-[#d6d1c7] rounded-lg focus:ring-2 focus:ring-[#6d3b47]/20 focus:border-[#6d3b47] focus:outline-none text-[#1f1e1c]"
          />
          <Search className="w-3.5 h-3.5 text-[#78716c] absolute left-2.5 top-2.5" />
        </div>
      </div>

      {/* Orders List / Cards */}
      <div className="space-y-4">
        {filteredOrders.length === 0 ? (
          <div className="bg-white rounded-2xl border border-[#e3e0d8] p-8 text-center text-[#57534e] text-sm">
            No se encontraron pedidos con los criterios seleccionados.
          </div>
        ) : (
          filteredOrders.map(order => {
            const statusMeta = STATUS_LABELS[order.status] || STATUS_LABELS.recibido;
            const nextStatus = getNextStatus(order.status);
            const nextStatusMeta = nextStatus ? STATUS_LABELS[nextStatus] : null;

            return (
              <div
                key={order.id}
                className="bg-white rounded-2xl border border-[#e3e0d8] p-5 shadow-xs space-y-4 hover:border-[#d6d1c7] transition-colors"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="receipt-stamp-number text-base font-bold">
                        Nº {order.orderNumber}
                      </span>
                      <span className={`text-[11px] font-semibold px-2 py-0.5 rounded border ${statusMeta.colorClass}`}>
                        {statusMeta.label}
                      </span>
                      <span className="text-xs text-[#78716c] font-mono">
                        {order.deliveryType === 'delivery' ? 'Domicilio' : 'Retiro en Local'}
                      </span>
                    </div>

                    <h4 className="text-base font-bold text-[#1f1e1c] mt-1 flex items-center gap-2 flex-wrap">
                      <span>{order.customer.name}</span>
                      <span className="text-xs font-normal text-[#57534e] font-mono">
                        ({order.customer.phone})
                      </span>
                      {order.vendedor && (
                        <span className="text-[11px] font-medium text-[#3a6b5c] bg-[#eef5f2] border border-[#c8ded6] px-2 py-0.5 rounded">
                          Vendedor: {order.vendedor}
                        </span>
                      )}
                    </h4>
                  </div>

                  {/* Financial mini badge */}
                  <div className="text-right text-xs font-mono bg-[#faf8f5] px-3 py-1.5 rounded-lg border border-[#e3e0d8]">
                    <div className="text-[#44403c]">
                      Total: <strong>${order.financials.totalValue.toFixed(2)}</strong>
                    </div>
                    <div className="text-[#6d3b47]">
                      Abono: <strong>${order.financials.depositPaid.toFixed(2)}</strong>
                    </div>
                    {order.financials.balanceDue > 0 ? (
                      <div className="text-[#9a5b13] font-bold">
                        Saldo: ${order.financials.balanceDue.toFixed(2)}
                      </div>
                    ) : (
                      <div className="text-[#2d5649] font-bold">Saldo: $0.00 ✓</div>
                    )}
                  </div>
                </div>

                {/* Cake specifications summary */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-[#faf8f5] p-3 rounded-xl border border-[#e3e0d8] text-xs">
                  <div>
                    <span className="text-[#78716c] uppercase text-[10px] block font-bold">Motivo & Masa:</span>
                    <span className="font-semibold text-[#1f1e1c]">{order.cake.occasion}</span>
                    <span className="text-[#6d3b47] block text-[11px] font-medium">
                      Masa {order.cake.dough === 'Otra' && order.cake.customDoughText ? order.cake.customDoughText : order.cake.dough} · {order.cake.shape}
                    </span>
                  </div>

                  <div>
                    <span className="text-[#78716c] uppercase text-[10px] block font-bold">Porciones / Molde:</span>
                    <span className="font-semibold text-[#1f1e1c]">{order.cake.portions} porciones</span>
                    <span className="text-[#57534e] block text-[11px] truncate">{order.cake.moldType}</span>
                  </div>

                  <div>
                    <span className="text-[#78716c] uppercase text-[10px] block font-bold">Rellenos:</span>
                    <span className="font-semibold text-[#1f1e1c] line-clamp-1">
                      {order.cake.fillings.join(', ') || 'Sin relleno'}
                    </span>
                    <span className="text-[#3a6b5c] text-[10px] block font-medium">
                      {order.cake.hasTopper ? 'Topper' : ''}
                      {order.cake.hasEdiblePaper ? ' · Papel' : ''}
                      {order.cake.hasCustomTopper ? ' · Otro Topper' : ''}
                    </span>
                  </div>

                  <div>
                    <span className="text-[#78716c] uppercase text-[10px] block font-bold">Fecha / Hora Entrega:</span>
                    <span className="font-bold text-[#1f1e1c]">{order.deliveryDate}</span>
                    <span className="text-[#57534e] block font-mono">{order.deliveryTime}</span>
                  </div>
                </div>

                {/* Decoración excerpt */}
                {order.cake.decorationNotes && (
                  <p className="text-xs text-[#44403c] italic bg-[#faf8f5] p-2.5 rounded-lg border border-[#ece9e2]">
                    <strong>Decoración:</strong> "{order.cake.decorationNotes}"
                    {order.cake.cakeMessage && (
                      <span className="block not-italic text-[#1f1e1c] mt-0.5">
                        <strong>Mensaje:</strong> "{order.cake.cakeMessage}"
                      </span>
                    )}
                  </p>
                )}

                {/* Action buttons toolbar */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#ece9e2]">
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      onClick={() => onViewReceipt(order)}
                      className="flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-[#f5eef0] hover:bg-[#ecdde1] text-[#6d3b47] border border-[#e2cfd4] rounded-lg transition-colors cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>Nota de Pedido</span>
                    </button>
                    <button
                      onClick={() => {
                        setSelectedPosOrder(order);
                        setIsPosModalOpen(true);
                      }}
                      className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-[#faf8f5] hover:bg-[#f1eee8] text-[#44403c] border border-[#d6d1c7] rounded-lg transition-colors cursor-pointer"
                      title="Imprimir ticket térmico en impresora punto de venta"
                    >
                      <Printer className="w-3.5 h-3.5 text-[#6d3b47]" />
                      <span>Ticket POS</span>
                    </button>
                    <button
                      onClick={() => openCustomerWhatsAppReceipt(order)}
                      className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-[#2d5649] bg-[#eef5f2] hover:bg-[#dfeee8] rounded-lg transition-colors border border-[#c8ded6] cursor-pointer"
                      title="Enviar nota de pedido completa al WhatsApp del cliente"
                    >
                      <MessageCircle className="w-3.5 h-3.5 text-[#3a6b5c]" />
                      <span>Enviar Recibo WhatsApp</span>
                    </button>
                  </div>

                  {/* Advance to next state button */}
                  {nextStatus && nextStatusMeta && (
                    <button
                      onClick={() => handleAdvanceStatus(order)}
                      className="flex items-center gap-1.5 px-4 py-1.5 bg-[#6d3b47] hover:bg-[#572d37] text-white text-xs font-bold rounded-lg transition-all cursor-pointer active:scale-95"
                    >
                      <span>Avanzar: {nextStatusMeta.label}</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* POS Printer Modal in Admin Panel */}
      {selectedPosOrder && (
        <PosPrinterModal
          order={selectedPosOrder}
          isOpen={isPosModalOpen}
          onClose={() => {
            setIsPosModalOpen(false);
            setSelectedPosOrder(null);
          }}
        />
      )}
    </div>
  );
};
