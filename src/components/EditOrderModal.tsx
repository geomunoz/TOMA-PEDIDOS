import React, { useState, useEffect, useMemo } from 'react';
import {
  Order,
  DoughFlavor,
  CakeShape,
  PaymentMethod,
} from '../types/order';
import {
  OCCASIONS,
  DOUGH_FLAVORS,
  CAKE_SHAPES,
  PORTION_OPTIONS,
  SUGGESTED_MOLDS,
  AVAILABLE_FILLINGS,
  PAYMENT_METHODS_LIST,
  STATUS_LABELS,
  isOrderInProductionOrReady,
} from '../data/constants';
import { UserRole } from '../services/sessionAuth';
import { OrderEditInput, computeOrderEditDiff } from '../services/firebaseDb';
import { calculateAutomaticCakePrice } from '../utils/pricing';
import {
  X,
  Lock,
  AlertTriangle,
  Save,
  History,
  DollarSign,
  Calendar,
  User,
  Cake,
  FileText,
  Sparkles,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';

interface EditOrderModalProps {
  order: Order | null;
  isOpen: boolean;
  userRole: UserRole;
  userName: string;
  onClose: () => void;
  onSave: (originalOrder: Order, patch: OrderEditInput) => Promise<void>;
}

export const EditOrderModal: React.FC<EditOrderModalProps> = ({
  order,
  isOpen,
  userRole,
  userName,
  onClose,
  onSave,
}) => {
  const isAdmin = userRole === 'admin';
  const isProduccion = userRole === 'produccion';

  const [customerName, setCustomerName] = useState<string>('');
  const [customerIdNumber, setCustomerIdNumber] = useState<string>('');
  const [customerPhone, setCustomerPhone] = useState<string>('');
  const [deliveryDate, setDeliveryDate] = useState<string>('');
  const [deliveryTime, setDeliveryTime] = useState<string>('15:00');
  const [occasion, setOccasion] = useState<string>('Cumpleaños Infantil');
  const [dough, setDough] = useState<DoughFlavor>('Vainilla');
  const [customDoughText, setCustomDoughText] = useState<string>('');
  const [shape, setShape] = useState<CakeShape>('Redondo');
  const [cakeCount, setCakeCount] = useState<number>(1);
  const [portions, setPortions] = useState<number>(20);
  const [moldType, setMoldType] = useState<string>('Molde 10');
  const [fillings, setFillings] = useState<string[]>([]);
  const [hasEdiblePaper, setHasEdiblePaper] = useState<boolean>(false);
  const [hasTopper, setHasTopper] = useState<boolean>(false);
  const [cakeMessage, setCakeMessage] = useState<string>('');
  const [decorationNotes, setDecorationNotes] = useState<string>('');
  const [totalValue, setTotalValue] = useState<number>(0);
  const [adminDiscount, setAdminDiscount] = useState<number>(0);
  const [depositPaid, setDepositPaid] = useState<number>(0);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('efectivo');
  const [paymentReference, setPaymentReference] = useState<string>('');
  const [notes, setNotes] = useState<string>('');

  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [showAuditLog, setShowAuditLog] = useState<boolean>(false);

  // Pre-fill form every time modal opens or order changes
  useEffect(() => {
    if (!order || !isOpen) return;
    setCustomerName(order.customer.name || '');
    setCustomerIdNumber(order.customer.idNumber || 'Consumidor Final');
    setCustomerPhone(order.customer.phone || '');
    setDeliveryDate(order.deliveryDate || '');
    setDeliveryTime(order.deliveryTime || '15:00');
    setOccasion(order.cake.occasion || 'Cumpleaños Infantil');
    setDough(order.cake.dough || 'Vainilla');
    setCustomDoughText(order.cake.customDoughText || '');
    setShape(order.cake.shape || 'Redondo');
    setCakeCount(Math.max(1, Number(order.cake.cakeCount) || 1));
    setPortions(Math.max(5, Number(order.cake.portions) || 20));
    setMoldType(order.cake.moldType || 'Estándar');
    setFillings(Array.isArray(order.cake.fillings) ? order.cake.fillings : []);
    setHasEdiblePaper(Boolean(order.cake.hasEdiblePaper));
    setHasTopper(Boolean(order.cake.hasTopper));
    setCakeMessage(order.cake.cakeMessage || '');
    setDecorationNotes(order.cake.decorationNotes || '');
    setTotalValue(Number(order.financials.totalValue) || 0);
    setAdminDiscount(0);
    setDepositPaid(Number(order.financials.depositPaid) || 0);
    setPaymentMethod(order.financials.paymentMethod || 'efectivo');
    setPaymentReference(order.financials.paymentReference || '');
    setNotes(order.notes || '');
    setFormError(null);
    setIsSaving(false);
    setShowAuditLog(false);
  }, [order, isOpen]);

  const isLockedInProgress = Boolean(
    order &&
      !isAdmin &&
      (isOrderInProductionOrReady(order.status) || order.status === 'entregado')
  );

  // Keep seller automatic pricing synced when product/size changes and is unlocked
  useEffect(() => {
    if (!order || !isOpen || isAdmin || isLockedInProgress) return;
    const autoPrice = calculateAutomaticCakePrice({
      dough,
      portions,
      hasEdiblePaper,
    });
    setTotalValue(autoPrice);
  }, [order, isOpen, isAdmin, isLockedInProgress, dough, portions, hasEdiblePaper]);

  const suggestedAutoPrice = useMemo(
    () => calculateAutomaticCakePrice({ dough, portions, hasEdiblePaper }),
    [dough, portions, hasEdiblePaper]
  );

  const balanceDue = useMemo(
    () => Number(Math.max(0, (Number(totalValue) || 0) - (Number(depositPaid) || 0)).toFixed(2)),
    [totalValue, depositPaid]
  );

  const currentPatch: OrderEditInput = useMemo(
    () => ({
      customerName: customerName.trim(),
      customerIdNumber: customerIdNumber.trim() || 'Consumidor Final',
      customerPhone: customerPhone.trim(),
      deliveryDate,
      deliveryTime,
      occasion,
      dough,
      customDoughText: dough === 'Otra' ? customDoughText.trim() : undefined,
      shape,
      cakeCount: Math.max(1, Number(cakeCount) || 1),
      portions: Math.max(5, Number(portions) || 5),
      moldType: moldType.trim() || 'Estándar',
      fillings,
      hasEdiblePaper,
      hasTopper,
      cakeMessage: cakeMessage.trim(),
      decorationNotes: decorationNotes.trim(),
      totalValue: Number(Math.max(0, Number(totalValue) || 0).toFixed(2)),
      depositPaid: Number(Math.max(0, Number(depositPaid) || 0).toFixed(2)),
      paymentMethod,
      paymentReference: paymentReference.trim() || undefined,
      notes: notes.trim(),
    }),
    [
      customerName,
      customerIdNumber,
      customerPhone,
      deliveryDate,
      deliveryTime,
      occasion,
      dough,
      customDoughText,
      shape,
      cakeCount,
      portions,
      moldType,
      fillings,
      hasEdiblePaper,
      hasTopper,
      cakeMessage,
      decorationNotes,
      totalValue,
      depositPaid,
      paymentMethod,
      paymentReference,
      notes,
    ]
  );

  const previewChanges = useMemo(() => {
    if (!order) return [];
    return computeOrderEditDiff(order, currentPatch);
  }, [order, currentPatch]);

  if (!isOpen || !order || isProduccion) return null;

  const statusMeta = STATUS_LABELS[order.status] || {
    label: order.status,
    colorClass: 'text-stone-800 bg-stone-100 border-stone-300',
  };

  const handleToggleFilling = (fillingName: string) => {
    if (isLockedInProgress) return;
    setFillings((prev) =>
      prev.includes(fillingName)
        ? prev.filter((f) => f !== fillingName)
        : [...prev, fillingName]
    );
  };

  const handleApplyAdminDiscount = (discountAmount: number) => {
    if (!isAdmin) return;
    const safeDisc = Math.max(0, Number(discountAmount) || 0);
    setAdminDiscount(safeDisc);
    const baseReference = Number(order.financials.totalValue) > 0
      ? Number(order.financials.totalValue)
      : suggestedAutoPrice;
    const discounted = Number(Math.max(0, baseReference - safeDisc).toFixed(2));
    setTotalValue(discounted);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!customerName.trim()) {
      setFormError('El nombre del cliente es obligatorio.');
      return;
    }
    if (!customerPhone.trim()) {
      setFormError('El teléfono del cliente es obligatorio.');
      return;
    }
    if (!deliveryDate || !/^\d{4}-\d{2}-\d{2}$/.test(deliveryDate)) {
      setFormError('Selecciona una fecha de entrega válida.');
      return;
    }
    if (!deliveryTime.trim()) {
      setFormError('Ingresa una hora de entrega válida.');
      return;
    }
    if (currentPatch.totalValue < 0) {
      setFormError('El precio total no puede ser negativo.');
      return;
    }
    if (currentPatch.depositPaid > currentPatch.totalValue) {
      setFormError(
        `El abono ($${currentPatch.depositPaid.toFixed(2)}) no puede superar el precio total ($${currentPatch.totalValue.toFixed(2)}).`
      );
      return;
    }
    if (previewChanges.length === 0) {
      setFormError('No has realizado ningún cambio en este pedido.');
      return;
    }

    setIsSaving(true);
    try {
      await onSave(order, currentPatch);
      onClose();
    } catch (err: unknown) {
      setFormError(
        err instanceof Error
          ? err.message
          : 'No se pudieron guardar los cambios en Firestore. Intenta nuevamente.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const auditEntries = [...(order.historial_cambios || [])].reverse();

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#1a1826]/60 backdrop-blur-xs p-0 sm:p-4 no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-order-modal-title"
    >
      <div className="bg-white rounded-t-3xl sm:rounded-2xl border border-[#cfcbe0] max-w-3xl w-full max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Modal Header */}
        <div className="px-5 py-4 sm:px-6 border-b border-[#e7e5f2] bg-[#f7f6fc] flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono font-bold text-xs text-[#6d28a6] bg-[#f4effc] border border-[#dfd2f4] px-2 py-0.5 rounded-md">
                Nº {order.orderNumber}
              </span>
              <span
                className={`inline-block px-2 py-0.5 rounded border text-[11px] font-bold ${statusMeta.colorClass}`}
              >
                {statusMeta.label}
              </span>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#544f69]">
                Rol activo: {isAdmin ? 'Admin' : 'Vendedor'}
              </span>
            </div>
            <h3
              id="edit-order-modal-title"
              className="font-serif-title text-lg sm:text-xl font-bold text-[#1a1826] mt-1"
            >
              Editar Pedido · {order.customer.name}
            </h3>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar modal de edición"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center text-[#3e3a52] hover:bg-white rounded-xl border border-transparent hover:border-[#cfcbe0] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
          {/* Mandatory Lock Warning for Vendedor when order is in production or ready */}
          {isLockedInProgress && (
            <div className="p-3.5 bg-amber-50 border border-amber-300 rounded-xl flex items-start gap-2.5 text-xs text-amber-900">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <strong className="block font-bold">
                  Campos de fecha y tamaño bloqueados (Pedido en curso: {statusMeta.label})
                </strong>
                <span>
                  Solo un Admin puede modificar un pedido en curso. Como Vendedor aún puedes actualizar los datos del cliente, abono, texto en pastel o notas.
                </span>
              </div>
            </div>
          )}

          {/* Section 1: Customer & Delivery Date/Time */}
          <div className="bg-[#f7f6fc] border border-[#dcd9ea] rounded-xl p-4 space-y-3.5">
            <h4 className="text-xs font-bold uppercase tracking-wider text-[#1a1826] flex items-center gap-1.5">
              <User className="w-4 h-4 text-[#6d28a6]" />
              <span>Cliente y Fecha de Entrega</span>
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-bold text-[#3e3a52] mb-1">
                  Nombre del Cliente *
                </label>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-2 text-xs bg-white border border-[#cfcbe0] rounded-xl text-[#1a1826] focus:outline-none focus:border-[#6d28a6]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#3e3a52] mb-1">
                  Teléfono *
                </label>
                <input
                  type="text"
                  required
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-2 text-xs font-mono bg-white border border-[#cfcbe0] rounded-xl text-[#1a1826] focus:outline-none focus:border-[#6d28a6]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-[#3e3a52] mb-1">
                  RUC / Cédula
                </label>
                <input
                  type="text"
                  value={customerIdNumber}
                  onChange={(e) => setCustomerIdNumber(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-2 text-xs font-mono bg-white border border-[#cfcbe0] rounded-xl text-[#1a1826] focus:outline-none focus:border-[#6d28a6]"
                />
              </div>

              <div>
                <label className="flex items-center gap-1 text-[11px] font-bold text-[#3e3a52] mb-1">
                  <Calendar className="w-3.5 h-3.5 text-[#6d28a6]" />
                  <span>Fecha de Entrega *</span>
                  {isLockedInProgress && <Lock className="w-3 h-3 text-amber-700" />}
                </label>
                <input
                  type="date"
                  required
                  disabled={isLockedInProgress}
                  value={deliveryDate}
                  onChange={(e) => setDeliveryDate(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-2 text-xs font-mono bg-white border border-[#cfcbe0] rounded-xl text-[#1a1826] focus:outline-none focus:border-[#6d28a6] disabled:bg-stone-100 disabled:text-stone-500 disabled:cursor-not-allowed"
                />
              </div>

              <div>
                <label className="flex items-center gap-1 text-[11px] font-bold text-[#3e3a52] mb-1">
                  <span>Hora de Entrega *</span>
                  {isLockedInProgress && <Lock className="w-3 h-3 text-amber-700" />}
                </label>
                <input
                  type="time"
                  required
                  disabled={isLockedInProgress}
                  value={deliveryTime}
                  onChange={(e) => setDeliveryTime(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-2 text-xs font-mono bg-white border border-[#cfcbe0] rounded-xl text-[#1a1826] focus:outline-none focus:border-[#6d28a6] disabled:bg-stone-100 disabled:text-stone-500 disabled:cursor-not-allowed"
                />
              </div>
            </div>
          </div>

          {/* Section 2: Product & Size */}
          <div className="bg-[#f7f6fc] border border-[#dcd9ea] rounded-xl p-4 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#1a1826] flex items-center gap-1.5">
                <Cake className="w-4 h-4 text-[#186053]" />
                <span>Producto, Tamaño y Detalles del Pastel</span>
              </h4>
              {isLockedInProgress && (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-800 bg-amber-100 border border-amber-300 px-2 py-0.5 rounded">
                  <Lock className="w-3 h-3" />
                  Solo Admin
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-[#3e3a52] mb-1">
                  Motivo / Ocasión
                </label>
                <select
                  disabled={isLockedInProgress}
                  value={occasion}
                  onChange={(e) => setOccasion(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-2 text-xs bg-white border border-[#cfcbe0] rounded-xl text-[#1a1826] focus:outline-none focus:border-[#6d28a6] disabled:bg-stone-100 disabled:text-stone-500 disabled:cursor-not-allowed"
                >
                  {OCCASIONS.map((occ) => (
                    <option key={occ} value={occ}>
                      {occ}
                    </option>
                  ))}
                  {!OCCASIONS.includes(occasion) && (
                    <option value={occasion}>{occasion}</option>
                  )}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#3e3a52] mb-1">
                  Masa / Producto
                </label>
                <select
                  disabled={isLockedInProgress}
                  value={dough}
                  onChange={(e) => setDough(e.target.value as DoughFlavor)}
                  className="w-full min-h-[40px] px-3 py-2 text-xs bg-white border border-[#cfcbe0] rounded-xl text-[#1a1826] focus:outline-none focus:border-[#6d28a6] disabled:bg-stone-100 disabled:text-stone-500 disabled:cursor-not-allowed"
                >
                  {DOUGH_FLAVORS.map((flavor) => (
                    <option key={flavor.id} value={flavor.id}>
                      {flavor.name} (${flavor.pricePerPortion.toFixed(2)}/p)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#3e3a52] mb-1">
                  Tamaño (Porciones)
                </label>
                <select
                  disabled={isLockedInProgress}
                  value={portions}
                  onChange={(e) => setPortions(Number(e.target.value))}
                  className="w-full min-h-[40px] px-3 py-2 text-xs font-mono bg-white border border-[#cfcbe0] rounded-xl text-[#1a1826] focus:outline-none focus:border-[#6d28a6] disabled:bg-stone-100 disabled:text-stone-500 disabled:cursor-not-allowed"
                >
                  {PORTION_OPTIONS.map((p) => (
                    <option key={p} value={p}>
                      {p > 100 ? 'Más de 100 porciones (105)' : `${p} porciones`}
                    </option>
                  ))}
                  {!PORTION_OPTIONS.includes(portions) && (
                    <option value={portions}>{portions} porciones</option>
                  )}
                </select>
              </div>
            </div>

            {dough === 'Otra' && (
              <div>
                <label className="block text-[11px] font-bold text-[#3e3a52] mb-1">
                  Especificación de Masa
                </label>
                <input
                  type="text"
                  disabled={isLockedInProgress}
                  value={customDoughText}
                  onChange={(e) => setCustomDoughText(e.target.value)}
                  placeholder="Ej: Red Velvet, Zanahoria..."
                  className="w-full min-h-[40px] px-3 py-2 text-xs bg-white border border-[#cfcbe0] rounded-xl text-[#1a1826] focus:outline-none focus:border-[#6d28a6] disabled:bg-stone-100 disabled:text-stone-500"
                />
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-[#3e3a52] mb-1">
                  Forma
                </label>
                <select
                  disabled={isLockedInProgress}
                  value={shape}
                  onChange={(e) => setShape(e.target.value as CakeShape)}
                  className="w-full min-h-[40px] px-3 py-2 text-xs bg-white border border-[#cfcbe0] rounded-xl text-[#1a1826] focus:outline-none focus:border-[#6d28a6] disabled:bg-stone-100 disabled:text-stone-500"
                >
                  {CAKE_SHAPES.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#3e3a52] mb-1">
                  Cantidad de Pasteles
                </label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  disabled={isLockedInProgress}
                  value={cakeCount}
                  onChange={(e) => setCakeCount(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full min-h-[40px] px-3 py-2 text-xs font-mono bg-white border border-[#cfcbe0] rounded-xl text-[#1a1826] focus:outline-none focus:border-[#6d28a6] disabled:bg-stone-100 disabled:text-stone-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#3e3a52] mb-1">
                  Molde
                </label>
                <select
                  disabled={isLockedInProgress}
                  value={SUGGESTED_MOLDS.includes(moldType as (typeof SUGGESTED_MOLDS)[number]) ? moldType : 'custom'}
                  onChange={(e) => {
                    if (e.target.value !== 'custom') setMoldType(e.target.value);
                  }}
                  className="w-full min-h-[40px] px-3 py-2 text-xs bg-white border border-[#cfcbe0] rounded-xl text-[#1a1826] focus:outline-none focus:border-[#6d28a6] disabled:bg-stone-100 disabled:text-stone-500"
                >
                  {SUGGESTED_MOLDS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                  {!SUGGESTED_MOLDS.includes(moldType as (typeof SUGGESTED_MOLDS)[number]) && (
                    <option value="custom">{moldType}</option>
                  )}
                </select>
              </div>
            </div>

            {/* Fillings */}
            <div>
              <span className="block text-[11px] font-bold text-[#3e3a52] mb-1.5">
                Rellenos
              </span>
              <div className="flex flex-wrap gap-1.5">
                {AVAILABLE_FILLINGS.map((f) => {
                  const selected = fillings.includes(f.name);
                  return (
                    <button
                      key={f.id}
                      type="button"
                      disabled={isLockedInProgress}
                      onClick={() => handleToggleFilling(f.name)}
                      className={`px-2.5 py-1 text-[11px] font-semibold rounded-lg border transition-colors ${
                        selected
                          ? 'bg-[#ecf7f4] text-[#186053] border-[#186053]'
                          : 'bg-white text-[#3e3a52] border-[#cfcbe0] hover:bg-[#f4effc]'
                      } ${isLockedInProgress ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
                    >
                      {selected ? '✓ ' : ''}
                      {f.name}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Extras & Decoration */}
            <div className="flex flex-wrap gap-3 pt-1">
              <label
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-medium ${
                  hasEdiblePaper
                    ? 'bg-[#f4effc] border-[#6d28a6] text-[#6d28a6]'
                    : 'bg-white border-[#cfcbe0] text-[#3e3a52]'
                } ${isLockedInProgress ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
              >
                <input
                  type="checkbox"
                  disabled={isLockedInProgress}
                  checked={hasEdiblePaper}
                  onChange={(e) => setHasEdiblePaper(e.target.checked)}
                  className="accent-[#6d28a6]"
                />
                <span>Papel Comestible (+$4.00)</span>
              </label>

              <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-medium bg-white border-[#cfcbe0] text-[#3e3a52] cursor-pointer">
                <input
                  type="checkbox"
                  checked={hasTopper}
                  onChange={(e) => setHasTopper(e.target.checked)}
                  className="accent-[#6d28a6]"
                />
                <span>Topper Personalizado</span>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-[#3e3a52] mb-1">
                  Mensaje sobre el Pastel
                </label>
                <input
                  type="text"
                  value={cakeMessage}
                  onChange={(e) => setCakeMessage(e.target.value)}
                  placeholder="Ej: Feliz Cumpleaños..."
                  className="w-full min-h-[40px] px-3 py-2 text-xs bg-white border border-[#cfcbe0] rounded-xl text-[#1a1826] focus:outline-none focus:border-[#6d28a6]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#3e3a52] mb-1">
                  Notas de Decoración
                </label>
                <input
                  type="text"
                  value={decorationNotes}
                  onChange={(e) => setDecorationNotes(e.target.value)}
                  placeholder="Colores, temática, detalles..."
                  className="w-full min-h-[40px] px-3 py-2 text-xs bg-white border border-[#cfcbe0] rounded-xl text-[#1a1826] focus:outline-none focus:border-[#6d28a6]"
                />
              </div>
            </div>
          </div>

          {/* Section 3: Financials & Discounts (Admin vs Vendedor Rules) */}
          <div className="bg-[#f7f6fc] border border-[#dcd9ea] rounded-xl p-4 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#1a1826] flex items-center gap-1.5">
                <DollarSign className="w-4 h-4 text-[#6d28a6]" />
                <span>Precio Total, Abono y Saldo Pendiente</span>
              </h4>
              {!isAdmin && (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#6d28a6] bg-[#f4effc] border border-[#dfd2f4] px-2 py-0.5 rounded">
                  <Lock className="w-3 h-3" />
                  Cálculo Automático (Solo Admin edita precio/descuentos)
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="flex items-center justify-between text-[11px] font-bold text-[#3e3a52] mb-1">
                  <span>Precio Total ($ USD) *</span>
                  {!isAdmin && <Lock className="w-3 h-3 text-[#6d28a6]" />}
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  disabled={!isAdmin}
                  value={totalValue}
                  onChange={(e) => {
                    setAdminDiscount(0);
                    setTotalValue(Math.max(0, Number(e.target.value) || 0));
                  }}
                  className="w-full min-h-[42px] px-3 py-2 text-sm font-mono font-bold bg-white border border-[#cfcbe0] rounded-xl text-[#1a1826] focus:outline-none focus:border-[#6d28a6] disabled:bg-stone-100 disabled:text-stone-600 disabled:cursor-not-allowed"
                />
                {!isAdmin && (
                  <p className="text-[10px] text-[#544f69] mt-1 leading-tight">
                    Se recalcula automáticamente según masa, porciones y papel comestible.
                  </p>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#3e3a52] mb-1">
                  Abono / Anticipo ($ USD)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={depositPaid}
                  onChange={(e) => setDepositPaid(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full min-h-[42px] px-3 py-2 text-sm font-mono font-bold bg-white border border-[#cfcbe0] rounded-xl text-[#186053] focus:outline-none focus:border-[#186053]"
                />
              </div>

              <div className="bg-white border border-[#cfcbe0] rounded-xl px-3 py-2 flex flex-col justify-center">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#544f69]">
                  Saldo Pendiente (Auto)
                </span>
                <span
                  className={`font-mono text-lg font-bold tabular-nums ${
                    balanceDue > 0 ? 'text-amber-800' : 'text-[#186053]'
                  }`}
                >
                  ${balanceDue.toFixed(2)}
                </span>
              </div>
            </div>

            {isAdmin && (
              <div className="p-3 bg-white border border-[#dfd2f4] rounded-xl flex flex-wrap items-center justify-between gap-2.5 text-xs">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#6d28a6] shrink-0" />
                  <span className="font-semibold text-[#1a1826]">Aplicar Descuento (Admin):</span>
                  <input
                    type="number"
                    step="0.50"
                    min="0"
                    value={adminDiscount}
                    onChange={(e) => handleApplyAdminDiscount(Number(e.target.value))}
                    placeholder="0.00"
                    className="w-24 min-h-[34px] px-2.5 py-1 text-xs font-mono bg-[#f7f6fc] border border-[#cfcbe0] rounded-lg text-[#1a1826]"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {[2, 5, 10].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => handleApplyAdminDiscount(d)}
                      className="px-2.5 py-1 text-[11px] font-semibold bg-[#f4effc] hover:bg-[#e6d7fa] text-[#6d28a6] border border-[#dfd2f4] rounded-lg cursor-pointer"
                    >
                      -${d}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      setAdminDiscount(0);
                      setTotalValue(suggestedAutoPrice);
                    }}
                    className="px-2.5 py-1 text-[11px] font-semibold bg-[#ecf7f4] hover:bg-[#ddf1eb] text-[#186053] border border-[#bfe2d8] rounded-lg cursor-pointer"
                  >
                    Usar Base (${suggestedAutoPrice.toFixed(2)})
                  </button>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-[#3e3a52] mb-1">
                  Forma de Pago
                </label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                  className="w-full min-h-[40px] px-3 py-2 text-xs bg-white border border-[#cfcbe0] rounded-xl text-[#1a1826] focus:outline-none focus:border-[#6d28a6]"
                >
                  {PAYMENT_METHODS_LIST.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#3e3a52] mb-1">
                  Nº Transacción / Comprobante
                </label>
                <input
                  type="text"
                  value={paymentReference}
                  onChange={(e) => setPaymentReference(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-2 text-xs font-mono bg-white border border-[#cfcbe0] rounded-xl text-[#1a1826] focus:outline-none focus:border-[#6d28a6]"
                />
              </div>
            </div>
          </div>

          {/* Section 4: Notes */}
          <div className="bg-[#f7f6fc] border border-[#dcd9ea] rounded-xl p-4 space-y-2">
            <label className="text-xs font-bold uppercase tracking-wider text-[#1a1826] flex items-center gap-1.5">
              <FileText className="w-4 h-4 text-[#6d28a6]" />
              <span>Notas Generales del Pedido</span>
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Observaciones adicionales para tienda o taller..."
              className="w-full px-3 py-2 text-xs bg-white border border-[#cfcbe0] rounded-xl text-[#1a1826] focus:outline-none focus:border-[#6d28a6] resize-none"
            />
          </div>

          {/* Live Diff Summary Preview */}
          {previewChanges.length > 0 && (
            <div className="p-3.5 bg-[#ecf7f4] border border-[#bfe2d8] rounded-xl space-y-1.5 text-xs">
              <span className="font-bold text-[#186053] flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Cambios detectados para registrar en auditoría ({userName}):</span>
              </span>
              <ul className="list-disc pl-5 text-[11px] text-[#1a1826] space-y-0.5 font-mono">
                {previewChanges.map((item, i) => (
                  <li key={i}>{item}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Previous Audit History Viewer */}
          {auditEntries.length > 0 && (
            <div className="border border-[#dcd9ea] rounded-xl overflow-hidden bg-white">
              <button
                type="button"
                onClick={() => setShowAuditLog((v) => !v)}
                className="w-full px-4 py-2.5 bg-[#f7f6fc] flex items-center justify-between text-xs font-bold text-[#1a1826] hover:bg-[#eeecf7] transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-1.5">
                  <History className="w-4 h-4 text-[#6d28a6]" />
                  <span>Historial de Cambios ({auditEntries.length})</span>
                </span>
                <span className="text-[11px] text-[#6d28a6] underline">
                  {showAuditLog ? 'Ocultar' : 'Ver auditoría'}
                </span>
              </button>
              {showAuditLog && (
                <div className="max-h-48 overflow-y-auto divide-y divide-[#e7e5f2] p-3 space-y-2 text-[11px]">
                  {auditEntries.map((entry, idx) => (
                    <div key={idx} className="pt-2 first:pt-0 space-y-0.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[#544f69]">
                        <span className="font-bold text-[#1a1826]">
                          {entry.usuarioNombre}{' '}
                          <span className="uppercase text-[10px] px-1.5 py-0.5 bg-[#f4effc] text-[#6d28a6] rounded">
                            {entry.usuarioRol}
                          </span>
                        </span>
                        <span className="font-mono text-[10px]">{entry.fechaHora}</span>
                      </div>
                      <p className="text-[#3e3a52] font-mono leading-snug">{entry.resumen}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {formError && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-center gap-2 text-xs text-rose-800 font-medium">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          {/* Footer Buttons */}
          <div className="flex flex-col-reverse sm:flex-row items-center justify-end gap-2.5 pt-2 border-t border-[#e7e5f2]">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="w-full sm:w-auto min-h-[42px] px-4 py-2 text-xs font-semibold text-[#3e3a52] bg-[#f7f6fc] hover:bg-[#eeecf7] border border-[#cfcbe0] rounded-xl transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSaving || previewChanges.length === 0}
              className="w-full sm:w-auto min-h-[42px] inline-flex items-center justify-center gap-2 px-5 py-2 text-xs font-bold text-white bg-[#6d28a6] hover:bg-[#561e85] rounded-xl transition-colors cursor-pointer disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span>{isSaving ? 'Guardando cambios...' : 'Guardar Cambios'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
