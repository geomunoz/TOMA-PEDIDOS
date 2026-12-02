import React, { useState, useId, useEffect } from 'react';
import { DoughFlavor, CakeShape, Order, PaymentMethod } from '../types/order';
import {
  BAKERY_INFO,
  DOUGH_FLAVORS,
  CAKE_SHAPES,
  AVAILABLE_FILLINGS,
  OCCASIONS,
  SUGGESTED_MOLDS,
  PORTION_OPTIONS,
  PAYMENT_METHODS_LIST
} from '../data/constants';
import { playSuccessChime } from '../utils/audio';
import confetti from 'canvas-confetti';
import {
  Sparkles,
  ShieldCheck,
  Calendar,
  Clock,
  Phone,
  User,
  CreditCard,
  Check,
  ChevronRight,
  AlertTriangle,
  FileText,
  MessageCircle,
  Send,
  X,
  Store,
  Receipt,
  ClipboardCheck,
  Printer,
  Settings2,
  RefreshCw,
  FileSpreadsheet
} from 'lucide-react';
import { openCustomerWhatsAppReceipt } from '../utils/whatsapp';
import { printThermalViaBrowser } from '../utils/posPrinter';
import { BakeryLogo } from './BakeryLogo';
import { PosPrinterModal } from './PosPrinterModal';
import { GoogleSignInButton } from './GoogleSignInButton';
import { useGoogleSheets } from '../context/GoogleSheetsContext';

interface CakeBuilderProps {
  onOrderCreated: (newOrder: Order) => void;
  onViewReceipt: (order: Order) => void;
  currentUserName?: string;
  canViewReceiptTab?: boolean;
}

export const CakeBuilder: React.FC<CakeBuilderProps> = ({
  onOrderCreated,
  onViewReceipt,
  currentUserName,
  canViewReceiptTab = true
}) => {
  const occasionSelectId = useId();
  const cakeCountSelectId = useId();
  const deliveryTimeInputId = useId();
  const customerNameInputId = useId();
  const customerIdNumberInputId = useId();
  const customerPhoneInputId = useId();
  const customTopperTextInputId = useId();
  const customFillingInputId = useId();
  const customDoughInputId = useId();
  const customMoldInputId = useId();
  const customDepositInputId = useId();
  const totalValueInputId = useId();
  const cakeMessageInputId = useId();
  const decorationNotesInputId = useId();
  const paymentReferenceInputId = useId();

  // Builder state
  const [occasion, setOccasion] = useState<string>('Cumpleaños Infantil');
  // Dough flavors: Vainilla, Chocolate, Mixta, Otra (especifique)
  const [dough, setDough] = useState<DoughFlavor>('Vainilla');
  const [customDoughText, setCustomDoughText] = useState<string>('');
  const [shape, setShape] = useState<CakeShape>('Redondo');
  
  // Desvinculación de cantidad de pasteles y porciones
  const [cakeCount, setCakeCount] = useState<number>(1);
  const [portions, setPortions] = useState<number>(20);
  
  // Moldes sugeridos con selección múltiple
  const [selectedMolds, setSelectedMolds] = useState<string[]>(['Molde 20']);
  const [customMoldText, setCustomMoldText] = useState<string>('');
  
  // Specific fillings: Manjar, Gelatina, Durazno, CREMA MOCCA, Otros
  const [selectedFillings, setSelectedFillings] = useState<string[]>(['Manjar', 'Durazno']);
  const [customFillingText, setCustomFillingText] = useState<string>('');

  // Extras: Exact 3 Topper options (Papel comestible, Topper personalizados sin texto, Otros especifique)
  const [hasEdiblePaper, setHasEdiblePaper] = useState<boolean>(false);
  const [hasTopper, setHasTopper] = useState<boolean>(true);
  const [hasCustomTopper, setHasCustomTopper] = useState<boolean>(false);
  const [customTopperText, setCustomTopperText] = useState<string>('');
  
  const [decorationNotes, setDecorationNotes] = useState<string>(
    'Decoración en tonos rosa y celeste pastel con crema suave, bordes decorados y detalles delicados.'
  );
  const [cakeMessage, setCakeMessage] = useState<string>('¡Feliz Día!');

  // Customer info
  const [customerIdNumber, setCustomerIdNumber] = useState<string>('');
  const [customerName, setCustomerName] = useState<string>('');
  const [customerPhone, setCustomerPhone] = useState<string>('');
  const [matchedClientInfo, setMatchedClientInfo] = useState<{
    idNumber: string;
    name: string;
  } | null>(null);
  // Modalidad de entrega: Solo retiro en tienda
  const deliveryType: 'pickup' = 'pickup';

  const {
    needsAuth,
    isLoggingIn,
    authError,
    handleLogin: handleGoogleLogin,
    clientesDirectory,
    clientesLoaded,
    isLoadingClientes,
    clientesError,
    clientesSourceLabel,
    loadClientesDirectory,
    findClienteByIdNumber,
    requestAppendOrder,
    syncStatusMessage,
    isSyncing,
  } = useGoogleSheets();

  useEffect(() => {
    if (!customerIdNumber.trim()) {
      setMatchedClientInfo(null);
      return;
    }
    const matched = findClienteByIdNumber(customerIdNumber);
    if (matched) {
      if (matched.name) setCustomerName(matched.name);
      if (matched.phone) setCustomerPhone(matched.phone);
      setMatchedClientInfo({
        idNumber: matched.idNumber,
        name: matched.name,
      });
    } else {
      setMatchedClientInfo(null);
    }
  }, [customerIdNumber, clientesDirectory, findClienteByIdNumber]);

  // Dates
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const defaultDateStr = tomorrow.toISOString().split('T')[0];
  const [deliveryDate, setDeliveryDate] = useState<string>(defaultDateStr);
  const [deliveryTime, setDeliveryTime] = useState<string>('15:30');

  // Formas de pago (Efectivo, Ahorita Banco de Loja, De Una Banco Pichincha, Pago Mego, JEP Fast)
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('deuna');
  const [paymentReference, setPaymentReference] = useState<string>('TX-882194');
  
  // Desglose financiero: Valor total del pedido colocado de manera manual
  const [totalValue, setTotalValue] = useState<number>(28.00);
  const [hasManuallyEditedTotal, setHasManuallyEditedTotal] = useState<boolean>(false);
  // Abono: Únicamente opción personalizada de valor (no 50%)
  const [customDeposit, setCustomDeposit] = useState<number>(15);
  const [isProcessingPayment, setIsProcessingPayment] = useState<boolean>(false);
  const [acceptedTerms, setAcceptedTerms] = useState<boolean>(true);

  // Modal for official receipt generated with customer WhatsApp option
  const [completedOrderModal, setCompletedOrderModal] = useState<Order | null>(null);
  const [modalPhone, setModalPhone] = useState<string>('');
  const [isPosModalOpen, setIsPosModalOpen] = useState<boolean>(false);

  const handlePortionsChange = (newPortions: number) => {
    setPortions(newPortions);
  };

  const handleShapeChange = (newShape: CakeShape) => {
    setShape(newShape);
  };

  const toggleMold = (moldName: string) => {
    if (selectedMolds.includes(moldName)) {
      setSelectedMolds(selectedMolds.filter(m => m !== moldName));
    } else {
      setSelectedMolds([...selectedMolds, moldName]);
    }
  };

  const toggleFilling = (fillingName: string) => {
    if (selectedFillings.includes(fillingName)) {
      setSelectedFillings(selectedFillings.filter(f => f !== fillingName));
    } else {
      if (selectedFillings.length >= 3) {
        alert('Puede seleccionar hasta 3 combinaciones de rellenos.');
        return;
      }
      setSelectedFillings([...selectedFillings, fillingName]);
    }
  };

  // Pricing calculations:
  // 1. Total porciones y pasteles desvinculados de precios
  // 2. Topper personalizado eliminado del desglose financiero (sin recargo adicional)
  // 3. Modalidad de entrega únicamente retiro en tienda (sin costo de envío)
  // 4. Valor total del pedido colocado de manera manual y personalizada (sin valor sugerido)

  // Deposit calculation: únicamente opción personalizada de valor (sin 50%)
  const depositPaid = Number(Math.min(totalValue, Math.max(0, customDeposit)).toFixed(2));
  const balanceDue = Number(Math.max(0, totalValue - depositPaid).toFixed(2));

  // Form submission / Payment simulation
  const handleConfirmOrder = (e: React.FormEvent) => {
    e.preventDefault();

    if (totalValue <= 0) {
      alert('Por favor ingrese el Valor Total del Pedido en el desglose financiero (debe ser mayor a $0.00).');
      return;
    }
    if (!customerName.trim()) {
      alert('Por favor ingrese el nombre del cliente (Sr. / es) para la Nota de Pedido.');
      return;
    }
    if (!customerPhone.trim()) {
      alert('Por favor ingrese un número de teléfono de contacto.');
      return;
    }
    if (dough === 'Otra' && !customDoughText.trim()) {
      alert('Ha seleccionado la opción "Otra" en masa. Por favor especifique cuál masa desea.');
      return;
    }
    if (selectedMolds.length === 0) {
      alert('Por favor seleccione al menos un molde sugerido para el taller.');
      return;
    }
    if (selectedMolds.includes('Otro especifique') && !customMoldText.trim()) {
      alert('Ha seleccionado "Otro especifique" en moldes. Por favor detalle el molde deseado.');
      return;
    }
    if (selectedFillings.includes('Otros (Especifique)') && !customFillingText.trim()) {
      alert('Ha seleccionado "Otros" en rellenos. Por favor especifique cuál relleno desea.');
      return;
    }
    if (hasCustomTopper && !customTopperText.trim()) {
      alert('Ha seleccionado "Otros especifique" en Topper. Por favor detalle el topper deseado.');
      return;
    }
    if (!paymentReference.trim()) {
      alert('Por favor ingrese el número de transacción o comprobante emitido por el sistema bancario o de caja.');
      return;
    }
    if (!acceptedTerms) {
      alert('Debe aceptar las condiciones de pedido y política de anticipo de La Viña Dulce.');
      return;
    }

    setIsProcessingPayment(true);

    setTimeout(() => {
      setIsProcessingPayment(false);

      const randomSeq = Math.floor(51407 + Math.random() * 800);
      const generatedOrderNumber = `0000${randomSeq}`.slice(-9);

      // Consolidate fillings array including custom text
      const finalFillings = selectedFillings.map(f => 
        f === 'Otros (Especifique)' ? (customFillingText ? `Otro: ${customFillingText}` : 'Otro especial') : f
      );

      const formattedMolds = selectedMolds.map(m =>
        m === 'Otro especifique' ? (customMoldText ? `Otro: ${customMoldText}` : 'Molde personalizado') : m
      ).join(', ');

      const newOrder: Order = {
        id: `ord-${Date.now()}`,
        orderNumber: generatedOrderNumber,
        customer: {
          name: customerName,
          idNumber: customerIdNumber || '1100000000',
          phone: customerPhone,
          address: 'Retiro en Local (18 de Noviembre 211-11 y Mercadillo)'
        },
        cake: {
          occasion,
          cakeCount,
          portions,
          moldType: formattedMolds,
          customMoldText: customMoldText || undefined,
          dough,
          customDoughText: dough === 'Otra' ? customDoughText : undefined,
          shape,
          fillings: finalFillings,
          customFillingText: customFillingText || undefined,
          hasEdiblePaper,
          hasTopper,
          topperText: undefined,
          hasCustomTopper,
          customTopperText: hasCustomTopper ? customTopperText : undefined,
          decorationNotes,
          cakeMessage
        },
        deliveryDate,
        deliveryTime,
        deliveryType: 'pickup',
        financials: {
          totalValue,
          depositPaid,
          balanceDue,
          currency: 'USD',
          paymentMethod,
          paymentReference: paymentReference.trim(),
          isPaidInFull: balanceDue <= 0
        },
        status: 'anticipo_confirmado',
        statusHistory: [
          {
            status: 'recibido',
            timestamp: new Date().toISOString().replace('T', ' ').slice(0, 16),
            comment: 'Nota de pedido generada digitalmente con formato oficial La Viña Dulce.',
            updatedBy: currentUserName || 'App Móvil'
          },
          {
            status: 'anticipo_confirmado',
            timestamp: new Date().toISOString().replace('T', ' ').slice(0, 16),
            comment: `Anticipo de $${depositPaid.toFixed(2)} acreditado mediante comprobante Nº ${paymentReference.trim()} (${paymentMethod.toUpperCase()}).`,
            updatedBy: 'Pasarela / Caja'
          }
        ],
        createdAt: new Date().toISOString().replace('T', ' ').slice(0, 16),
        updatedAt: new Date().toISOString().replace('T', ' ').slice(0, 16),
        vendedor: currentUserName || undefined,
        notes: `Pedido recibido vía App Móvil. Pasteles: ${cakeCount}, Porciones totales: ${portions}. Masa ${dough === 'Otra' ? (customDoughText || 'Otra') : dough}, Moldes: ${formattedMolds}. Tx: ${paymentReference.trim()}.`
      };

      playSuccessChime();
      try {
        confetti({
          particleCount: 80,
          spread: 60,
          origin: { y: 0.6 },
          colors: ['#6d3b47', '#3a6b5c', '#c9a27e', '#8c5362']
        });
      } catch {
        // Safe fallback
      }

      setIsProcessingPayment(false);
      onOrderCreated(newOrder);
      setCompletedOrderModal(newOrder);
      setModalPhone(newOrder.customer.phone);
    }, 1200);
  };

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      {/* Header Banner - Editorial Patisserie Studio with Original Logo & TOMA PEDIDOS */}
      <div className="bg-white rounded-xl border border-[#e3e0d8] p-6 md:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
        <div className="max-w-2xl space-y-3">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#57534e]">
            <span className="font-semibold uppercase tracking-wider text-[#6d3b47]">
              Sistema Oficial
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1.5 font-bold uppercase tracking-wider text-[#2d5649]">
              <ClipboardCheck className="w-3.5 h-3.5 stroke-[2.25]" />
              <span>TOMA PEDIDOS</span>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <BakeryLogo variant="horizontal" size="lg" showSubtitle={true} showTomaPedidos={true} />
          </div>

          <p className="text-sm text-[#57534e] leading-relaxed pt-1">
            Módulo oficial para toma de pedidos de pastelería: seleccione opciones de masa, cantidad de pasteles (hasta 10), porciones contratadas (5 a +100), moldes, rellenos y registre el valor personalizado y comprobante de pago.
          </p>
        </div>

        <div className="hidden sm:flex shrink-0 p-4 bg-[#faf8f5] rounded-xl border border-[#e3e0d8] items-center justify-center">
          <BakeryLogo variant="full" size="md" showTomaPedidos={true} />
        </div>
      </div>

      <form onSubmit={handleConfirmOrder} className="space-y-6">
        {/* SECTION 1: MASA, CANTIDAD HASTA 10, PORCIONES 5 EN 5 Y MOLDES */}
        <div className="bg-white rounded-xl border border-[#e3e0d8] p-6 md:p-8 space-y-6">
          <div className="flex items-center justify-between border-b border-[#ece9e2] pb-4">
            <div>
              <h3 className="font-serif-title text-xl font-bold text-[#1f1e1c] flex items-center gap-2.5">
                <span className="w-6 h-6 rounded-md bg-[#f5eef0] text-[#6d3b47] flex items-center justify-center text-xs font-bold font-mono">1</span>
                <span>Base del Pastel & Masa</span>
              </h3>
              <p className="text-xs text-[#57534e] mt-1">Opciones de masa, porciones (5 a +100) y molde sugerido</p>
            </div>
            <span className="text-xs font-medium text-[#57534e]">
              Masa Especializada
            </span>
          </div>

          {/* Dough Flavor Selection */}
          <div className="space-y-3">
            <label className="block text-xs font-bold uppercase tracking-wider text-[#44403c]">
              Opciones de Masa (Selecciona 1):
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {DOUGH_FLAVORS.map((flavor) => {
                const isSelected = dough === flavor.id;
                return (
                  <button
                    key={flavor.id}
                    type="button"
                    onClick={() => setDough(flavor.id)}
                    className={`p-4 text-left rounded-xl border transition-all cursor-pointer ${
                      isSelected
                        ? 'border-[#6d3b47] bg-[#f5eef0] text-[#1f1e1c] ring-1 ring-[#6d3b47]'
                        : 'border-[#e3e0d8] bg-white hover:border-[#c8b9be] hover:bg-[#faf8f5] text-[#44403c]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-base text-[#1f1e1c]">{flavor.name}</span>
                      <span className={`text-[11px] font-medium ${isSelected ? 'text-[#6d3b47]' : 'text-[#78716c]'}`}>
                        Masa
                      </span>
                    </div>
                    <p className="text-xs mt-1.5 leading-snug text-[#57534e]">
                      {flavor.description}
                    </p>
                    {isSelected && (
                      <div className="mt-3 inline-flex items-center gap-1 text-[11px] font-bold text-[#6d3b47]">
                        <Check className="w-3.5 h-3.5 stroke-[2.5]" /> Seleccionado
                      </div>
                    )}
                  </button>
                );
              })}
            </div>

            {dough === 'Otra' && (
              <div className="p-4 bg-[#faf8f5] rounded-xl border border-[#e3e0d8] space-y-2 animate-in fade-in duration-200 mt-2">
                <label htmlFor={customDoughInputId} className="block text-xs font-bold text-[#6d3b47] uppercase tracking-wide">
                  Especifique el Tipo de Masa *:
                </label>
                <input
                  id={customDoughInputId}
                  type="text"
                  required
                  value={customDoughText}
                  onChange={(e) => setCustomDoughText(e.target.value)}
                  placeholder="Ej: Red Velvet con cacao fino / Zanahoria y nueces / Tres leches artesanal..."
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#d6d1c7] rounded-lg focus:ring-2 focus:ring-[#6d3b47]/30 focus:border-[#6d3b47] focus:outline-none"
                />
                <span className="text-[11px] text-[#57534e] block">
                  El maestro pastelero preparará esta masa personalizada para su pedido.
                </span>
              </div>
            )}
          </div>

          {/* Occasion / Motivo and Quantity (Hasta 10 pasteles) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
            <div className="space-y-2">
              <label htmlFor={occasionSelectId} className="block text-xs font-bold uppercase tracking-wider text-[#44403c]">
                Motivo de la Celebración *
              </label>
              <select
                id={occasionSelectId}
                value={occasion}
                onChange={(e) => setOccasion(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-[#faf8f5] border border-[#d6d1c7] rounded-lg focus:ring-2 focus:ring-[#6d3b47]/25 focus:border-[#6d3b47] focus:outline-none"
              >
                {OCCASIONS.map((occ) => (
                  <option key={occ} value={occ}>
                    {occ}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <label htmlFor={cakeCountSelectId} className="block text-xs font-bold uppercase tracking-wider text-[#44403c]">
                # Pasteles (Cantidad: 1 a 10)
              </label>
              <select
                id={cakeCountSelectId}
                value={cakeCount}
                onChange={(e) => setCakeCount(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 text-sm bg-[#faf8f5] border border-[#d6d1c7] rounded-lg focus:ring-2 focus:ring-[#3a6b5c]/25 focus:border-[#3a6b5c] focus:outline-none font-semibold text-[#1f1e1c]"
              >
                {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
                  <option key={n} value={n}>
                    {n} {n === 1 ? 'Pastel' : 'Pasteles'}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Portions selector */}
          <div className="space-y-3 pt-2">
            <div className="flex justify-between items-baseline">
              <label htmlFor="portions-select" className="text-xs font-bold uppercase tracking-wider text-[#44403c]">
                # Porciones Totales Contratadas (De 5 en 5, 5 a +100):{' '}
                <span className="text-[#6d3b47] text-sm font-bold">
                  {portions > 100 ? '+ de 100 personas' : `${portions} personas`}
                </span>
              </label>
              <span className="text-xs text-[#57534e]">
                Total para {cakeCount} {cakeCount === 1 ? 'pastel' : 'pasteles'} contratados
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
              <div>
                <select
                  id="portions-select"
                  value={portions > 100 ? 105 : portions}
                  onChange={(e) => handlePortionsChange(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 text-sm bg-[#faf8f5] border border-[#d6d1c7] rounded-lg focus:ring-2 focus:ring-[#6d3b47]/25 focus:border-[#6d3b47] focus:outline-none font-semibold text-[#1f1e1c]"
                >
                  {PORTION_OPTIONS.map((qty) => (
                    <option key={qty} value={qty}>
                      {qty > 100 ? 'Más de 100 porciones (Evento / Gran Celebración)' : `${qty} porciones totales`}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <input
                  id="portions-range"
                  type="range"
                  min="5"
                  max="105"
                  step="5"
                  value={portions > 100 ? 105 : portions}
                  onChange={(e) => handlePortionsChange(Number(e.target.value))}
                  className="w-full h-2 bg-[#e8e4dc] rounded-lg appearance-none cursor-pointer accent-[#6d3b47]"
                />
              </div>
            </div>

            {/* Quick portions buttons */}
            <div className="flex flex-wrap gap-1.5 pt-1">
              {[5, 10, 15, 20, 25, 30, 35, 40, 50, 60, 75, 100, 105].map((qty) => (
                <button
                  key={qty}
                  type="button"
                  onClick={() => handlePortionsChange(qty)}
                  className={`px-2.5 py-1 text-xs rounded-md font-mono font-medium transition-colors cursor-pointer ${
                    (qty === 105 && portions > 100) || portions === qty
                      ? 'bg-[#6d3b47] text-white font-bold'
                      : 'bg-[#faf8f5] text-[#44403c] hover:bg-[#efece6] border border-[#e3e0d8]'
                  }`}
                >
                  {qty > 100 ? '+100' : `${qty}p`}
                </button>
              ))}
            </div>
          </div>

          {/* Shape / Molde Principal Selection */}
          <div className="space-y-3 pt-2">
            <label className="block text-xs font-bold uppercase tracking-wider text-[#44403c]">
              Molde / Forma Principal del Pastel:
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              {CAKE_SHAPES.map((shp) => {
                const isSelected = shape === shp.id;
                return (
                  <button
                    key={shp.id}
                    type="button"
                    onClick={() => handleShapeChange(shp.id)}
                    className={`p-3 text-center rounded-lg border text-sm font-medium transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-[#3a6b5c] bg-[#eef5f2] text-[#1f1e1c] font-bold ring-1 ring-[#3a6b5c]'
                        : 'border-[#e3e0d8] bg-white hover:bg-[#faf8f5] text-[#44403c]'
                    }`}
                  >
                    {shp.name}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Mold Preset Selection - Selección Múltiple Habilitada */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="block text-xs font-bold uppercase tracking-wider text-[#44403c]">
                # Moldes Sugeridos para Taller (Selección Múltiple):
              </label>
              <span className="text-xs font-semibold text-[#2d5649]">
                {selectedMolds.length} {selectedMolds.length === 1 ? 'molde seleccionado' : 'moldes seleccionados'}
              </span>
            </div>

            {selectedMolds.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 p-2.5 bg-[#faf8f5] rounded-lg border border-[#e3e0d8]">
                <span className="text-[11px] text-[#57534e] font-medium mr-1">Seleccionados:</span>
                {selectedMolds.map((m) => (
                  <span
                    key={m}
                    className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-semibold bg-white text-[#2d5649] rounded border border-[#c8ded6]"
                  >
                    <Check className="w-3 h-3 text-[#3a6b5c] stroke-[2.5]" />
                    <span>{m}</span>
                    <button
                      type="button"
                      onClick={() => toggleMold(m)}
                      className="ml-1 text-[#78716c] hover:text-rose-700 font-bold cursor-pointer"
                      title="Quitar molde"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
              {SUGGESTED_MOLDS.map((mold) => {
                const isChecked = selectedMolds.includes(mold);
                return (
                  <button
                    key={mold}
                    type="button"
                    onClick={() => toggleMold(mold)}
                    className={`p-2.5 text-xs text-left rounded-lg border transition-colors cursor-pointer flex items-center justify-between ${
                      isChecked
                        ? 'border-[#3a6b5c] bg-[#eef5f2] text-[#1f1e1c] font-semibold'
                        : 'border-[#e3e0d8] bg-white hover:bg-[#faf8f5] text-[#44403c]'
                    }`}
                  >
                    <span className="truncate pr-1">{mold}</span>
                    <div
                      className={`w-4 h-4 rounded-sm border flex items-center justify-center shrink-0 ${
                        isChecked ? 'bg-[#3a6b5c] border-[#3a6b5c] text-white' : 'border-[#d6d1c7] bg-white'
                      }`}
                    >
                      {isChecked && <Check className="w-3 h-3 stroke-[2.5]" />}
                    </div>
                  </button>
                );
              })}
            </div>

            {selectedMolds.includes('Otro especifique') && (
              <div className="pt-2 animate-in fade-in duration-150 space-y-1">
                <label htmlFor={customMoldInputId} className="block text-xs font-bold text-[#44403c]">
                  Especifique el Molde Personalizado *:
                </label>
                <input
                  id={customMoldInputId}
                  type="text"
                  required
                  value={customMoldText}
                  onChange={(e) => setCustomMoldText(e.target.value)}
                  placeholder="Ej: Molde 35 redondo / Estructura especial de 3 pisos / Molde corazón 24cm..."
                  className="w-full px-3.5 py-2 text-sm bg-white border border-[#d6d1c7] rounded-lg focus:ring-2 focus:ring-[#6d3b47]/25 focus:border-[#6d3b47] focus:outline-none"
                />
              </div>
            )}
          </div>
        </div>

        {/* SECTION 2: RELLENOS */}
        <div className="bg-white rounded-xl border border-[#e3e0d8] p-6 md:p-8 space-y-6">
          <div className="flex items-center justify-between border-b border-[#ece9e2] pb-4">
            <div>
              <h3 className="font-serif-title text-xl font-bold text-[#1f1e1c] flex items-center gap-2.5">
                <span className="w-6 h-6 rounded-md bg-[#eef5f2] text-[#2d5649] flex items-center justify-center text-xs font-bold font-mono">2</span>
                <span>Selección de Rellenos</span>
              </h3>
              <p className="text-xs text-[#57534e] mt-1">Opciones oficiales: Manjar, Gelatina, Durazno, CREMA MOCCA y Otros</p>
            </div>
            <span className="text-xs font-semibold text-[#2d5649]">
              {selectedFillings.length} seleccionados
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {AVAILABLE_FILLINGS.map((filling) => {
              const isChecked = selectedFillings.includes(filling.name);
              return (
                <button
                  key={filling.id}
                  type="button"
                  onClick={() => toggleFilling(filling.name)}
                  className={`p-3.5 rounded-xl border text-left flex items-center justify-between transition-colors cursor-pointer ${
                    isChecked
                      ? 'border-[#3a6b5c] bg-[#eef5f2] text-[#1f1e1c] ring-1 ring-[#3a6b5c]'
                      : 'border-[#e3e0d8] bg-white hover:bg-[#faf8f5] text-[#44403c]'
                  }`}
                >
                  <div>
                    <span className="text-sm font-bold block text-[#1f1e1c]">{filling.name}</span>
                    <span className="text-[11px] text-[#3a6b5c] font-medium">{filling.tag}</span>
                  </div>
                  <div
                    className={`w-5 h-5 rounded border flex items-center justify-center transition-colors ${
                      isChecked ? 'bg-[#3a6b5c] border-[#3a6b5c] text-white' : 'border-[#d6d1c7]'
                    }`}
                  >
                    {isChecked && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                  </div>
                </button>
              );
            })}
          </div>

          {selectedFillings.includes('Otros (Especifique)') && (
            <div className="p-4 bg-[#faf8f5] rounded-xl border border-[#e3e0d8] space-y-2 animate-in fade-in duration-200">
              <label htmlFor={customFillingInputId} className="block text-xs font-bold text-[#2d5649] uppercase tracking-wide">
                Especifique el Relleno Deseado *:
              </label>
              <input
                id={customFillingInputId}
                type="text"
                required
                value={customFillingText}
                onChange={(e) => setCustomFillingText(e.target.value)}
                placeholder="Ej: Nutella con trozos de fresa / Fruta de la pasión / Crema de avellana..."
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#d6d1c7] rounded-lg focus:ring-2 focus:ring-[#3a6b5c]/25 focus:border-[#3a6b5c] focus:outline-none"
              />
              <span className="text-[11px] text-[#57534e] block">
                El maestro pastelero preparará esta combinación personalizada para tu pedido.
              </span>
            </div>
          )}
        </div>

        {/* SECTION 3: TOPPER & ACABADOS */}
        <div className="bg-white rounded-xl border border-[#e3e0d8] p-6 md:p-8 space-y-6">
          <div className="flex items-center justify-between border-b border-[#ece9e2] pb-4">
            <div>
              <h3 className="font-serif-title text-xl font-bold text-[#1f1e1c] flex items-center gap-2.5">
                <span className="w-6 h-6 rounded-md bg-[#f5eef0] text-[#6d3b47] flex items-center justify-center text-xs font-bold font-mono">3</span>
                <span>Opciones de Topper & Acabados</span>
              </h3>
              <p className="text-xs text-[#57534e] mt-1">Opciones oficiales: Papel comestible, Topper personalizados y Otros</p>
            </div>
            <Sparkles className="w-4 h-4 text-[#6d3b47]" />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className={`p-4 rounded-xl border transition-colors cursor-pointer ${hasEdiblePaper ? 'border-[#3a6b5c] bg-[#eef5f2] ring-1 ring-[#3a6b5c]' : 'border-[#e3e0d8] bg-white hover:bg-[#faf8f5]'}`}>
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={hasEdiblePaper}
                  onChange={(e) => setHasEdiblePaper(e.target.checked)}
                  className="mt-1 w-4 h-4 accent-[#3a6b5c] rounded cursor-pointer"
                />
                <div>
                  <span className="font-bold text-sm block text-[#1f1e1c]">Papel Comestible</span>
                  <span className="text-xs text-[#2d5649] font-semibold block mt-0.5">+$4.00</span>
                  <span className="text-[11px] text-[#57534e] leading-tight block mt-1">
                    Lámina de arroz impresa con foto o diseño para el pastel
                  </span>
                </div>
              </label>
            </div>

            <div className={`p-4 rounded-xl border transition-colors cursor-pointer ${hasTopper ? 'border-[#6d3b47] bg-[#f5eef0] ring-1 ring-[#6d3b47]' : 'border-[#e3e0d8] bg-white hover:bg-[#faf8f5]'}`}>
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={hasTopper}
                  onChange={(e) => setHasTopper(e.target.checked)}
                  className="mt-1 w-4 h-4 accent-[#6d3b47] rounded cursor-pointer"
                />
                <div>
                  <span className="font-bold text-sm block text-[#1f1e1c]">Topper Personalizados</span>
                  <span className="text-xs text-[#6d3b47] font-semibold block mt-0.5">Incluido en el pedido</span>
                  <span className="text-[11px] text-[#57534e] leading-tight block mt-1">
                    Cake topper temático con motivo de la fiesta (sin recargo en el desglose financiero)
                  </span>
                </div>
              </label>
            </div>

            <div className={`p-4 rounded-xl border transition-colors cursor-pointer ${hasCustomTopper ? 'border-[#6d3b47] bg-[#f5eef0] ring-1 ring-[#6d3b47]' : 'border-[#e3e0d8] bg-white hover:bg-[#faf8f5]'}`}>
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={hasCustomTopper}
                  onChange={(e) => setHasCustomTopper(e.target.checked)}
                  className="mt-1 w-4 h-4 accent-[#6d3b47] rounded cursor-pointer"
                />
                <div>
                  <span className="font-bold text-sm block text-[#1f1e1c]">Otros (Especifique)</span>
                  <span className="text-xs text-[#6d3b47] font-semibold block mt-0.5">Accesorio especial</span>
                  <span className="text-[11px] text-[#57534e] leading-tight block mt-1">
                    Topper en acrílico, flores, corona o accesorio personalizado
                  </span>
                </div>
              </label>
            </div>
          </div>

          {hasCustomTopper && (
            <div className="space-y-1.5 p-3.5 bg-[#faf8f5] rounded-xl border border-[#e3e0d8] animate-in fade-in duration-200">
              <label htmlFor={customTopperTextInputId} className="block text-xs font-bold text-[#6d3b47]">
                Especifique el Topper Deseado *:
              </label>
              <input
                id={customTopperTextInputId}
                type="text"
                required
                value={customTopperText}
                onChange={(e) => setCustomTopperText(e.target.value)}
                placeholder="Ej: Topper acrílico dorado espejo / Corona de princesa / Figuras temáticas..."
                className="w-full px-3 py-2 text-sm bg-white border border-[#d6d1c7] rounded-lg focus:ring-2 focus:ring-[#6d3b47]/25 focus:border-[#6d3b47] focus:outline-none"
              />
            </div>
          )}

          {/* Mensaje en el pastel */}
          <div className="space-y-2">
            <label htmlFor={cakeMessageInputId} className="block text-xs font-bold uppercase tracking-wider text-[#44403c]">
              Mensaje Escrito sobre el Pastel:
            </label>
            <input
              id={cakeMessageInputId}
              type="text"
              value={cakeMessage}
              onChange={(e) => setCakeMessage(e.target.value)}
              placeholder="Ej: ¡Feliz Cumpleaños Mamá!"
              className="w-full px-3.5 py-2.5 text-sm bg-[#faf8f5] border border-[#d6d1c7] rounded-lg focus:ring-2 focus:ring-[#6d3b47]/25 focus:border-[#6d3b47] focus:outline-none"
            />
          </div>

          {/* Líneas de Decoración */}
          <div className="space-y-2">
            <label htmlFor={decorationNotesInputId} className="block text-xs font-bold uppercase tracking-wider text-[#44403c]">
              Decorado (Temática, colores, texto en torta o referencias):
            </label>
            <textarea
              id={decorationNotesInputId}
              rows={3}
              value={decorationNotes}
              onChange={(e) => setDecorationNotes(e.target.value)}
              placeholder="Describa temática, colores predominantes, cobertura, texto en torta, referencias o detalles de acabado para taller..."
              className="w-full px-3.5 py-2.5 text-sm bg-[#faf8f5] border border-[#d6d1c7] rounded-lg focus:ring-2 focus:ring-[#6d3b47]/25 focus:border-[#6d3b47] focus:outline-none leading-relaxed"
            />
          </div>
        </div>

        {/* SECTION 4: DATOS DEL CLIENTE Y FECHA DE ENTREGA */}
        <div className="bg-white rounded-xl border border-[#e3e0d8] p-6 md:p-8 space-y-6">
          <div className="flex items-center justify-between border-b border-[#ece9e2] pb-4">
            <div>
              <h3 className="font-serif-title text-xl font-bold text-[#1f1e1c] flex items-center gap-2.5">
                <span className="w-6 h-6 rounded-md bg-[#eef5f2] text-[#2d5649] flex items-center justify-center text-xs font-bold font-mono">4</span>
                <span>Datos del Cliente & Retiro</span>
              </h3>
              <p className="text-xs text-[#57534e] mt-1">Impresión en el encabezado de la Nota de Pedido</p>
            </div>
            <User className="w-4 h-4 text-[#3a6b5c]" />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* 1. Primero: RUC o Cédula de Identificación con búsqueda automática en Base de Datos Pedidos -> Clientes (Columna A) */}
            <div className="md:col-span-2 space-y-2.5 p-4 bg-[#faf8f5] rounded-xl border border-[#e3e0d8]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor={customerIdNumberInputId} className="block text-xs font-bold uppercase tracking-wider text-[#1f1e1c]">
                  RUC / C.I. (Identificación)
                </label>

                {!needsAuth ? (
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#2d5649]">
                      <FileSpreadsheet className="w-3.5 h-3.5 text-[#3a6b5c]" />
                      {isLoadingClientes
                        ? 'Cargando hoja Clientes...'
                        : clientesLoaded
                          ? `${clientesSourceLabel || 'Base de Datos Pedidos · Clientes'} (${clientesDirectory.length})`
                          : 'Google Sheets conectado'}
                    </span>
                    <button
                      type="button"
                      disabled={isLoadingClientes}
                      onClick={() => loadClientesDirectory(true)}
                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-[#44403c] bg-white hover:bg-[#efece6] border border-[#d6d1c7] rounded-md transition-colors cursor-pointer disabled:opacity-50"
                      title="Actualizar clientes desde Google Sheets"
                    >
                      <RefreshCw className={`w-3 h-3 ${isLoadingClientes ? 'animate-spin' : ''}`} />
                      <span>Actualizar</span>
                    </button>
                  </div>
                ) : (
                  <span className="text-[11px] text-[#57534e]">
                    Búsqueda automática en Base de Datos Pedidos (hoja Clientes)
                  </span>
                )}
              </div>

              <div className="relative">
                <input
                  id={customerIdNumberInputId}
                  type="text"
                  value={customerIdNumber}
                  onChange={(e) => setCustomerIdNumber(e.target.value)}
                  placeholder="Ingresa el RUC o Cédula de Identificación (Ej: 1104829102)"
                  className="w-full pl-9 pr-3.5 py-2.5 text-sm bg-white border border-[#d6d1c7] rounded-lg focus:ring-2 focus:ring-[#6d3b47]/25 focus:border-[#6d3b47] focus:outline-none font-mono font-semibold text-[#1f1e1c]"
                />
                <CreditCard className="w-4 h-4 text-[#78716c] absolute left-3 top-3" />
              </div>

              {matchedClientInfo && (
                <div className="flex items-center gap-2 p-2.5 rounded-lg bg-[#eef5f2] border border-[#c8ded6] text-xs text-[#2d5649]">
                  <Check className="w-4 h-4 text-[#3a6b5c] shrink-0 stroke-[2.5]" />
                  <span>
                    Cliente encontrado en <strong>Clientes</strong>: <strong>{matchedClientInfo.name || 'Registrado'}</strong>. Nombre y Teléfono cargados automáticamente.
                  </span>
                </div>
              )}

              {needsAuth && (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1 border-t border-[#e3e0d8]">
                  <div className="text-[11px] text-[#57534e] leading-snug">
                    Conecta tu cuenta de Google para autocompletar Nombre y Teléfono al ingresar la cédula o RUC desde <strong>Base de Datos Pedidos</strong>.
                    {authError && (
                      <span className="block text-rose-700 font-medium mt-0.5">{authError}</span>
                    )}
                  </div>
                  <div className="shrink-0">
                    <GoogleSignInButton onClick={handleGoogleLogin} isLoading={isLoggingIn} />
                  </div>
                </div>
              )}

              {!needsAuth && clientesError && (
                <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg bg-[#fef2f2] border border-[#fecaca] text-xs text-[#991b1b]">
                  <span>{clientesError}</span>
                  <button
                    type="button"
                    onClick={() => loadClientesDirectory(true)}
                    className="px-2.5 py-1 bg-white border border-[#fca5a5] rounded-md text-[11px] font-semibold hover:bg-[#fff5f5] cursor-pointer"
                  >
                    Reintentar
                  </button>
                </div>
              )}
            </div>

            {/* 2. Nombre y Apellido */}
            <div className="space-y-2">
              <label htmlFor={customerNameInputId} className="block text-xs font-bold uppercase tracking-wider text-[#44403c]">
                Sr. (es) - Nombre y Apellido *
              </label>
              <div className="relative">
                <input
                  id={customerNameInputId}
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Ej: Ing. Patricia Quezada"
                  className="w-full pl-9 pr-3.5 py-2.5 text-sm bg-[#faf8f5] border border-[#d6d1c7] rounded-lg focus:ring-2 focus:ring-[#6d3b47]/25 focus:border-[#6d3b47] focus:outline-none"
                />
                <User className="w-4 h-4 text-[#78716c] absolute left-3 top-3" />
              </div>
            </div>

            {/* 3. Teléfono */}
            <div className="space-y-2">
              <label htmlFor={customerPhoneInputId} className="block text-xs font-bold uppercase tracking-wider text-[#44403c]">
                Teléfono / WhatsApp de Contacto *
              </label>
              <div className="relative">
                <input
                  id={customerPhoneInputId}
                  type="tel"
                  required
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="Ej: 0995639050"
                  className="w-full pl-9 pr-3.5 py-2.5 text-sm bg-[#faf8f5] border border-[#d6d1c7] rounded-lg focus:ring-2 focus:ring-[#6d3b47]/25 focus:border-[#6d3b47] focus:outline-none font-mono"
                />
                <Phone className="w-4 h-4 text-[#78716c] absolute left-3 top-3" />
              </div>
            </div>

            {/* 4. Modalidad de Entrega: Solo retiro en tienda */}
            <div className="md:col-span-2 space-y-2">
              <label className="block text-xs font-bold uppercase tracking-wider text-[#44403c]">
                Modalidad de Entrega
              </label>
              <div className="p-3 bg-[#faf8f5] rounded-lg border border-[#e3e0d8] flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-[#f5eef0] flex items-center justify-center text-[#6d3b47] shrink-0">
                  <Store className="w-5 h-5" />
                </div>
                <div className="text-xs">
                  <span className="font-bold text-[#1f1e1c] block">Retiro en Tienda (Local Central Loja)</span>
                  <span className="text-[#57534e] block text-[11px] leading-tight">
                    18 de Noviembre 211-11 y Mercadillo · Sin costo de envío
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Date & Time */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-2">
            <div className="space-y-2">
              <label htmlFor="delivery-date-input" className="block text-xs font-bold uppercase tracking-wider text-[#44403c]">
                Fecha de Entrega:
              </label>
              <div className="relative">
                <input
                  id="delivery-date-input"
                  type="date"
                  required
                  min={new Date().toISOString().split('T')[0]}
                  value={deliveryDate}
                  onChange={(e) => setDeliveryDate(e.target.value)}
                  className="w-full pl-9 pr-3.5 py-2.5 text-sm bg-[#faf8f5] border border-[#d6d1c7] rounded-lg focus:ring-2 focus:ring-[#6d3b47]/25 focus:border-[#6d3b47] focus:outline-none"
                />
                <Calendar className="w-4 h-4 text-[#78716c] absolute left-3 top-3" />
              </div>
            </div>

            <div className="space-y-2">
              <label htmlFor={deliveryTimeInputId} className="block text-xs font-bold uppercase tracking-wider text-[#44403c]">
                Hora de Entrega:
              </label>
              <div className="relative">
                <input
                  id={deliveryTimeInputId}
                  type="time"
                  required
                  value={deliveryTime}
                  onChange={(e) => setDeliveryTime(e.target.value)}
                  className="w-full pl-9 pr-3.5 py-2.5 text-sm bg-[#faf8f5] border border-[#d6d1c7] rounded-lg focus:ring-2 focus:ring-[#3a6b5c]/25 focus:border-[#3a6b5c] focus:outline-none"
                />
                <Clock className="w-4 h-4 text-[#78716c] absolute left-3 top-3" />
              </div>
            </div>
          </div>
        </div>

        {/* SECTION 5: VALOR, ABONO PERSONALIZADO Y FORMAS DE PAGO CON Nº TRANSACCIÓN */}
        <div className="bg-white rounded-xl border border-[#e3e0d8] p-6 md:p-8 space-y-6">
          <div className="flex items-center justify-between border-b border-[#ece9e2] pb-4">
            <div>
              <h3 className="font-serif-title text-xl font-bold text-[#1f1e1c] flex items-center gap-2.5">
                <span className="w-6 h-6 rounded-md bg-[#f5eef0] text-[#6d3b47] flex items-center justify-center text-xs font-bold font-mono">5</span>
                <span>Desglose Financiero & Pago</span>
              </h3>
              <p className="text-xs text-[#57534e] mt-1">Abono personalizado y comprobante de transacción oficial</p>
            </div>
            <div className="flex items-center gap-1.5 text-[#2d5649] text-xs font-medium">
              <ShieldCheck className="w-4 h-4 text-[#3a6b5c]" />
              <span>Transacción Protegida</span>
            </div>
          </div>

          {/* Pricing Ledger */}
          <div className="bg-[#faf8f5] rounded-xl border border-[#e3e0d8] p-5 space-y-5">
            {/* Detalle del Pedido */}
            <div className="flex justify-between items-center text-sm text-[#44403c] bg-white p-3.5 rounded-lg border border-[#e3e0d8]">
              <div>
                <span className="font-bold text-[#1f1e1c]">Pastel artesanal (Masa {dough === 'Otra' ? (customDoughText || 'Otra') : dough})</span>
                <span className="text-xs text-[#57534e] block mt-0.5">
                  {portions > 100 ? '+ de 100 porciones contratadas' : `${portions} porciones contratadas`} · {cakeCount} {cakeCount === 1 ? 'pastel' : 'pasteles'}
                </span>
              </div>
              <span className="text-xs font-semibold text-[#6d3b47]">
                Masa Seleccionada
              </span>
            </div>

            {hasEdiblePaper && (
              <div className="flex justify-between items-center text-sm text-[#44403c] bg-white p-3 rounded-lg border border-[#e3e0d8]">
                <span className="font-medium text-[#1f1e1c]">Lámina de arroz comestible (Papel):</span>
                <span className="text-xs font-semibold text-[#2d5649]">Incluido en Pedido</span>
              </div>
            )}

            {/* VALOR TOTAL DEL PEDIDO - MÁXIMO REALCE PERSONALIZADO (MANUAL) */}
            <div className="p-5 sm:p-6 bg-white rounded-xl border-2 border-[#6d3b47] space-y-3.5 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#ece9e2] pb-3">
                <label htmlFor={totalValueInputId} className="block text-sm sm:text-base font-bold uppercase tracking-wider text-[#1f1e1c]">
                  Valor Total del Pedido ($ USD) *:
                </label>
                <span className="text-xs font-bold text-[#6d3b47] uppercase tracking-wider">
                  Valor Personalizado (Manual)
                </span>
              </div>

              <div className="relative">
                <span className="absolute left-4 top-3 text-3xl font-bold text-[#6d3b47] select-none font-mono">$</span>
                <input
                  id={totalValueInputId}
                  type="number"
                  min="0"
                  step="0.5"
                  required
                  value={totalValue}
                  onChange={(e) => {
                    setHasManuallyEditedTotal(true);
                    setTotalValue(Math.max(0, Number(e.target.value)));
                  }}
                  className="w-full pl-12 pr-5 py-3.5 text-2xl sm:text-4xl font-bold font-mono text-[#1f1e1c] bg-[#faf8f5] border border-[#cbbbc0] rounded-lg focus:ring-2 focus:ring-[#6d3b47]/30 focus:border-[#6d3b47] focus:outline-none transition-colors"
                  placeholder="0.00"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#44403c] bg-[#f5eef0] p-3 rounded-lg border border-[#e2cfd4]">
                <span className="font-medium text-[#542136]">
                  Monto total acordado con el cliente para este pedido (ingresado manualmente)
                </span>
                <span className="font-mono font-bold text-[#1f1e1c] text-base">
                  ${totalValue.toFixed(2)} USD
                </span>
              </div>
            </div>

            {/* Deposit choice */}
            <div className="pt-2 border-t border-dashed border-[#d6d1c7] space-y-3">
              <div className="flex items-center justify-between">
                <label htmlFor={customDepositInputId} className="block text-xs font-bold uppercase tracking-wider text-[#44403c]">
                  Abono / Anticipo Personalizado ($ USD) *:
                </label>
                <span className="text-[11px] font-semibold text-[#6d3b47]">
                  Monto Libre
                </span>
              </div>

              <div className="relative">
                <span className="absolute left-3.5 top-2.5 text-base font-bold text-[#6d3b47] font-mono">$</span>
                <input
                  id={customDepositInputId}
                  type="number"
                  min="0"
                  max={totalValue}
                  step="0.5"
                  value={customDeposit}
                  onChange={(e) => setCustomDeposit(Math.max(0, Number(e.target.value)))}
                  className="w-full pl-9 pr-4 py-2.5 text-base font-bold font-mono text-[#1f1e1c] bg-white border border-[#d6d1c7] rounded-lg focus:ring-2 focus:ring-[#6d3b47]/25 focus:border-[#6d3b47] focus:outline-none"
                  placeholder="0.00"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <span className="text-[11px] text-[#57534e] mr-1">Montos rápidos de abono:</span>
                {[10, 15, 20, 25, 30, 40, 50].filter(v => v < totalValue).map((quickVal) => (
                  <button
                    key={quickVal}
                    type="button"
                    onClick={() => setCustomDeposit(quickVal)}
                    className={`px-2.5 py-1 text-xs rounded-md font-mono font-semibold transition-colors cursor-pointer ${
                      customDeposit === quickVal
                        ? 'bg-[#6d3b47] text-white'
                        : 'bg-white hover:bg-[#efece6] text-[#44403c] border border-[#e3e0d8]'
                    }`}
                  >
                    ${quickVal}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setCustomDeposit(totalValue)}
                  className={`px-2.5 py-1 text-xs rounded-md font-mono font-semibold transition-colors cursor-pointer ${
                    customDeposit === totalValue
                      ? 'bg-[#3a6b5c] text-white'
                      : 'bg-white hover:bg-[#eef5f2] text-[#2d5649] border border-[#c8ded6]'
                  }`}
                >
                  Total (${totalValue.toFixed(2)})
                </button>
              </div>

              <p className="text-[11px] text-[#57534e] leading-snug">
                El valor restante de <strong className="text-[#1f1e1c] font-mono">${balanceDue.toFixed(2)}</strong> queda registrado como saldo a liquidar al retirar el pastel en tienda.
              </p>
            </div>

            {/* Summary strip of Abono and Saldo */}
            <div className="p-3.5 bg-[#292524] text-white rounded-lg flex items-center justify-between text-xs font-mono">
              <div>
                <span className="text-[#a8a29e] block text-[10px] uppercase font-sans">Abono a Pagar Ahora:</span>
                <span className="text-base font-bold text-[#f3d5dc]">${depositPaid.toFixed(2)}</span>
              </div>
              <div className="text-right">
                <span className="text-[#a8a29e] block text-[10px] uppercase font-sans">Saldo Pendiente al Retirar:</span>
                <span className="text-base font-bold text-[#bce0d4]">${balanceDue.toFixed(2)}</span>
              </div>
            </div>
          </div>

          {/* Formas de Pago Oficiales con Número de Transacción */}
          <div className="space-y-4">
            <label className="block text-xs font-bold uppercase tracking-wider text-[#44403c]">
              Forma de Pago Oficial:
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {PAYMENT_METHODS_LIST.map((method) => {
                const isSelected = paymentMethod === method.id;
                return (
                  <button
                    key={method.id}
                    type="button"
                    onClick={() => {
                      setPaymentMethod(method.id);
                      if (!paymentReference || paymentReference.startsWith('TX-') || paymentReference.startsWith('DEU-') || paymentReference.startsWith('AHO-') || paymentReference.startsWith('MEGO-') || paymentReference.startsWith('JEP-') || paymentReference.startsWith('CAJA-')) {
                        setPaymentReference(method.placeholderTx);
                      }
                    }}
                    className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer relative ${
                      isSelected
                        ? 'border-[#6d3b47] bg-[#6d3b47] text-white'
                        : 'border-[#e3e0d8] bg-[#faf8f5] hover:bg-[#efece6] text-[#1f1e1c]'
                    }`}
                  >
                    <span className="font-bold text-xs uppercase block tracking-wider">{method.name}</span>
                    <span className={`text-[11px] block mt-1 ${isSelected ? 'text-[#f3d5dc]' : 'text-[#57534e]'}`}>
                      {method.desc}
                    </span>
                    {isSelected && (
                      <div className="absolute top-2.5 right-2.5 bg-white text-[#6d3b47] rounded-full p-0.5">
                        <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                      </div>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Campo obligatorio de Número de Transacción */}
            <div className="p-4 bg-[#faf8f5] rounded-xl border border-[#e3e0d8] space-y-2.5 animate-in fade-in duration-150">
              <div className="flex items-center justify-between">
                <label htmlFor={paymentReferenceInputId} className="block text-xs font-bold text-[#1f1e1c] uppercase tracking-wide flex items-center gap-1.5">
                  <Receipt className="w-4 h-4 text-[#3a6b5c]" />
                  <span>Número de Transacción / Comprobante de Pago *:</span>
                </label>
                <span className="text-[11px] font-semibold text-[#2d5649] uppercase">
                  {PAYMENT_METHODS_LIST.find(p => p.id === paymentMethod)?.bankLabel || 'Bancario'}
                </span>
              </div>
              <input
                id={paymentReferenceInputId}
                type="text"
                required
                value={paymentReference}
                onChange={(e) => setPaymentReference(e.target.value)}
                placeholder={`Ej: ${PAYMENT_METHODS_LIST.find(p => p.id === paymentMethod)?.placeholderTx || '123456789'}`}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#d6d1c7] rounded-lg focus:ring-2 focus:ring-[#3a6b5c]/25 focus:border-[#3a6b5c] focus:outline-none font-mono font-bold text-[#1f1e1c]"
              />
              <p className="text-[11px] text-[#57534e]">
                Ingrese el número de transacción o comprobante emitido por el sistema de <strong>{PAYMENT_METHODS_LIST.find(p => p.id === paymentMethod)?.name}</strong> para asentar en el registro oficial.
              </p>
            </div>
          </div>

          {/* Bakery Policy Box */}
          <div className="p-3.5 bg-[#fef7ec] rounded-xl border border-[#f3dfc1] text-xs text-[#44403c] space-y-2">
            <div className="flex items-center gap-2 font-bold text-[#9a5b13]">
              <AlertTriangle className="w-4 h-4 text-[#9a5b13] shrink-0" />
              <span>Condiciones Oficiales de la Nota de Pedido:</span>
            </div>
            <p className="text-[11px] leading-relaxed">
              {BAKERY_INFO.legalWarning}
            </p>
            <label className="flex items-center gap-2 pt-1 font-semibold text-[#1f1e1c] cursor-pointer">
              <input
                type="checkbox"
                checked={acceptedTerms}
                onChange={(e) => setAcceptedTerms(e.target.checked)}
                className="w-4 h-4 accent-[#6d3b47] rounded cursor-pointer"
              />
              <span className="text-xs">He leído y acepto los términos de anticipo y entrega.</span>
            </label>
          </div>

          {/* Submit Action */}
          <div className="pt-2">
            <button
              type="submit"
              disabled={isProcessingPayment}
              className="w-full py-4 px-6 rounded-xl bg-[#6d3b47] hover:bg-[#572d37] active:scale-[0.99] text-white font-bold text-base flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-50"
            >
              {isProcessingPayment ? (
                <>
                  <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>Procesando Anticipo de ${depositPaid.toFixed(2)}...</span>
                </>
              ) : (
                <>
                  <FileText className="w-5 h-5" />
                  <span>Generar Nota de Pedido Oficial (${depositPaid.toFixed(2)})</span>
                  <ChevronRight className="w-5 h-5 ml-1" />
                </>
              )}
            </button>
            <p className="text-center text-[11px] text-[#57534e] mt-2">
              Se emitirá el talón oficial de <strong>La Viña Dulce</strong> con número de serie único y copia para taller.
            </p>
          </div>
        </div>
      </form>

      {/* Modal: Opción de enviar el recibo al WhatsApp del cliente al generar la nota oficial */}
      {completedOrderModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-in fade-in duration-200 no-print">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 sm:p-7 shadow-xl border border-[#e3e0d8] text-center relative overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="absolute top-0 left-0 right-0 h-2 bg-[#6d3b47]" />

            <button
              type="button"
              onClick={() => {
                if (canViewReceiptTab) {
                  onViewReceipt(completedOrderModal);
                }
                setCompletedOrderModal(null);
              }}
              className="absolute top-4 right-4 p-1.5 rounded-full text-[#78716c] hover:text-[#1f1e1c] hover:bg-[#f6f5f1] transition-colors cursor-pointer"
              title={canViewReceiptTab ? 'Cerrar y ver nota de pedido' : 'Cerrar'}
            >
              <X className="w-5 h-5" />
            </button>

            <div className="w-16 h-16 mx-auto mt-2 mb-3 rounded-xl bg-[#faf8f5] p-2 border border-[#e3e0d8] flex items-center justify-center">
              <BakeryLogo variant="icon" size="sm" />
            </div>

            <div className="text-[11px] font-bold uppercase tracking-wider text-[#2d5649]">
              ¡Nota de Pedido Oficial Generada!
            </div>

            <h3 className="font-serif-title text-2xl font-bold text-[#1f1e1c] mt-1">
              Nº {completedOrderModal.orderNumber}
            </h3>

            <p className="text-xs text-[#57534e] mt-1.5 leading-relaxed">
              El pedido para <strong>{completedOrderModal.customer.name}</strong> ha sido registrado en el sistema oficial con anticipo de <strong className="font-mono">${completedOrderModal.financials.depositPaid.toFixed(2)}</strong>.
            </p>

            {/* WhatsApp Option Card */}
            <div className="my-5 p-4 rounded-xl bg-[#eef5f2] border border-[#c8ded6] text-left space-y-2.5">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-full bg-[#3a6b5c] text-white flex items-center justify-center shrink-0">
                  <MessageCircle className="w-4 h-4" />
                </div>
                <div>
                  <span className="text-xs font-bold text-[#1f1e1c] block">
                    ¿Enviar recibo al WhatsApp del cliente?
                  </span>
                  <span className="text-[10px] text-[#2d5649]">
                    Envío instantáneo del comprobante digital y resumen oficial
                  </span>
                </div>
              </div>

              <div className="space-y-1 pt-1">
                <label className="block text-[10px] font-bold text-[#2d5649] uppercase tracking-wider">
                  Número de WhatsApp del Cliente:
                </label>
                <div className="relative">
                  <input
                    type="tel"
                    value={modalPhone}
                    onChange={(e) => setModalPhone(e.target.value)}
                    placeholder="Ej: 0995639050"
                    className="w-full px-3 py-2 bg-white border border-[#b4d1c7] rounded-lg text-xs font-mono font-bold text-[#1f1e1c] focus:ring-2 focus:ring-[#3a6b5c]/30 focus:outline-none"
                  />
                  <Phone className="w-3.5 h-3.5 text-[#3a6b5c] absolute right-3 top-2.5 pointer-events-none" />
                </div>
              </div>
            </div>

            {/* Action buttons */}
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => {
                  const finalOrder = {
                    ...completedOrderModal,
                    customer: {
                      ...completedOrderModal.customer,
                      phone: modalPhone || completedOrderModal.customer.phone
                    }
                  };
                  openCustomerWhatsAppReceipt(finalOrder);
                  if (canViewReceiptTab) {
                    onViewReceipt(finalOrder);
                  }
                  setCompletedOrderModal(null);
                }}
                className="w-full py-3.5 px-4 bg-[#3a6b5c] hover:bg-[#2d5649] active:scale-[0.98] text-white font-bold text-sm rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                <Send className="w-4 h-4" />
                <span>Enviar Recibo al WhatsApp del Cliente</span>
              </button>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const finalOrder = {
                      ...completedOrderModal,
                      customer: {
                        ...completedOrderModal.customer,
                        phone: modalPhone || completedOrderModal.customer.phone
                      }
                    };
                    printThermalViaBrowser(finalOrder, '80mm', 'all');
                  }}
                  className="py-3 px-3 bg-[#6d3b47] hover:bg-[#572d37] active:scale-[0.98] text-white font-bold text-xs rounded-xl transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                  title="Imprimir ticket en impresora térmica de punto de venta"
                >
                  <Printer className="w-4 h-4" />
                  <span>Imprimir Ticket POS (Corto)</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsPosModalOpen(true)}
                  className="py-3 px-3 bg-[#faf8f5] hover:bg-[#efece6] text-[#1f1e1c] border border-[#d6d1c7] font-bold text-xs rounded-xl transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                  title="Opciones avanzadas y conexión Bluetooth / USB"
                >
                  <Settings2 className="w-4 h-4 text-[#6d3b47]" />
                  <span>Conectar POS / Opciones</span>
                </button>
              </div>

              <button
                type="button"
                disabled={isSyncing || isLoggingIn}
                onClick={async () => {
                  const finalOrder = {
                    ...completedOrderModal,
                    customer: {
                      ...completedOrderModal.customer,
                      phone: modalPhone || completedOrderModal.customer.phone
                    }
                  };
                  if (needsAuth) {
                    const ok = await handleGoogleLogin();
                    if (!ok) return;
                  }
                  requestAppendOrder(finalOrder);
                }}
                className="w-full py-2.5 px-4 bg-[#eef5f2] hover:bg-[#dfeee7] text-[#2d5649] border border-[#c8ded6] font-bold text-xs rounded-xl transition-colors flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <FileSpreadsheet className="w-4 h-4 text-[#3a6b5c]" />
                <span>
                  {needsAuth
                    ? 'Conectar Google y Guardar en Sheets'
                    : 'Enviar Pedido a Google Sheets'}
                </span>
              </button>

              {syncStatusMessage && (
                <p className="text-[11px] font-medium text-[#2d5649] bg-[#eef5f2] border border-[#c8ded6] rounded-lg px-3 py-1.5">
                  {syncStatusMessage}
                </p>
              )}

              {canViewReceiptTab ? (
                <button
                  type="button"
                  onClick={() => {
                    onViewReceipt(completedOrderModal);
                    setCompletedOrderModal(null);
                  }}
                  className="w-full py-2.5 px-4 bg-[#f6f5f1] hover:bg-[#efece6] text-[#44403c] font-semibold text-xs rounded-xl transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <FileText className="w-4 h-4 text-[#78716c]" />
                  <span>Ver Nota de Pedido Oficial (Talón Físico A4)</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setCompletedOrderModal(null)}
                  className="w-full py-2.5 px-4 bg-[#f6f5f1] hover:bg-[#efece6] text-[#44403c] font-semibold text-xs rounded-xl transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <span>Cerrar y Registrar Otro Pedido</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* POS Printer Modal from CakeBuilder */}
      {completedOrderModal && (
        <PosPrinterModal
          order={completedOrderModal}
          isOpen={isPosModalOpen}
          onClose={() => setIsPosModalOpen(false)}
        />
      )}
    </div>
  );
};
