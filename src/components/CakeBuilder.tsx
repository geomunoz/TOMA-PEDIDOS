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
  ChevronLeft,
  AlertTriangle,
  FileText,
  MessageCircle,
  Send,
  X,
  Store,
  Receipt,
  RefreshCw,
  FileSpreadsheet,
  Minus,
  Plus,
  RotateCcw,
  CakeSlice,
  Layers,
  Wand2,
  Wallet
} from 'lucide-react';
import { openCustomerWhatsAppReceipt } from '../utils/whatsapp';
import { BakeryLogo } from './BakeryLogo';
import { PosPrintOptionsPanel } from './PosPrintOptionsPanel';
import { GoogleSignInButton } from './GoogleSignInButton';
import { useGoogleSheets } from '../context/GoogleSheetsContext';
import { generateNextOrderNumber } from '../services/firebaseDb';

import catBaseMasaImg from '../assets/images/cat_base_masa_1796356631189.jpg';
import catRellenosImg from '../assets/images/cat_rellenos_1796356630348.jpg';
import catTopperAcabadosImg from '../assets/images/cat_topper_acabados_1796356631030.jpg';
import catClienteRetiroImg from '../assets/images/cat_cliente_retiro_1796356632156.jpg';
import catPagoFinanzasImg from '../assets/images/cat_pago_finanzas_1796356632262.jpg';

type BuilderCategoryId =
  | 'base_masa'
  | 'rellenos'
  | 'topper_acabados'
  | 'cliente_retiro'
  | 'financiero_pago';

interface CakeBuilderProps {
  existingOrders?: Order[];
  onOrderCreated: (newOrder: Order) => Promise<Order | void> | void;
  onViewReceipt: (order: Order) => void;
  currentUserName?: string;
  canViewReceiptTab?: boolean;
}

export const CakeBuilder: React.FC<CakeBuilderProps> = ({
  existingOrders = [],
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
  const customFillingInputId = useId();
  const customDoughInputId = useId();
  const customMoldInputId = useId();
  const customDepositInputId = useId();
  const totalValueInputId = useId();
  const cakeMessageInputId = useId();
  const decorationNotesInputId = useId();
  const paymentReferenceInputId = useId();

  // Active category tab (5 structured categories)
  const [activeCategory, setActiveCategory] = useState<BuilderCategoryId>('base_masa');
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const [formAlert, setFormAlert] = useState<{
    message: string;
    targetCategory?: BuilderCategoryId;
  } | null>(null);

  // Builder state
  const [occasion, setOccasion] = useState<string>('Cumpleaños Infantil');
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

  // Extras: Papel Comestible y Topper Personalizado
  const [hasEdiblePaper, setHasEdiblePaper] = useState<boolean>(false);
  const [hasTopper, setHasTopper] = useState<boolean>(true);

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

  const {
    isFirestoreConnected,
    hasSheetsAccess,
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
    autoMirrorOrderToSheets,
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

  // Formas de pago
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('deuna');
  const [paymentReference, setPaymentReference] = useState<string>('TX-882194');

  // Desglose financiero
  const [totalValue, setTotalValue] = useState<number>(28.00);
  const [customDeposit, setCustomDeposit] = useState<number>(15);
  const [isProcessingPayment, setIsProcessingPayment] = useState<boolean>(false);
  const [acceptedTerms, setAcceptedTerms] = useState<boolean>(true);

  // Modal for official receipt generated
  const [completedOrderModal, setCompletedOrderModal] = useState<Order | null>(null);
  const [modalPhone, setModalPhone] = useState<string>('');

  const handlePortionsChange = (newPortions: number) => {
    const clamped = Math.min(105, Math.max(5, Math.round(newPortions / 5) * 5));
    setPortions(clamped);
  };

  const handleCakeCountChange = (nextCount: number) => {
    setCakeCount(Math.min(10, Math.max(1, nextCount)));
  };

  const handleShapeChange = (newShape: CakeShape) => {
    setShape(newShape);
  };

  const toggleMold = (moldName: string) => {
    setFormAlert(null);
    if (selectedMolds.includes(moldName)) {
      setSelectedMolds(selectedMolds.filter((m) => m !== moldName));
    } else {
      setSelectedMolds([...selectedMolds, moldName]);
    }
  };

  const toggleFilling = (fillingName: string) => {
    setFormAlert(null);
    if (selectedFillings.includes(fillingName)) {
      setSelectedFillings(selectedFillings.filter((f) => f !== fillingName));
    } else {
      if (selectedFillings.length >= 3) {
        setFormAlert({
          message: 'Puede seleccionar hasta 3 combinaciones de rellenos como máximo.',
          targetCategory: 'rellenos',
        });
        return;
      }
      setSelectedFillings([...selectedFillings, fillingName]);
    }
  };

  const handleResetBuilder = () => {
    setOccasion('Cumpleaños Infantil');
    setDough('Vainilla');
    setCustomDoughText('');
    setShape('Redondo');
    setCakeCount(1);
    setPortions(20);
    setSelectedMolds(['Molde 20']);
    setCustomMoldText('');
    setSelectedFillings(['Manjar', 'Durazno']);
    setCustomFillingText('');
    setHasEdiblePaper(false);
    setHasTopper(true);
    setDecorationNotes('');
    setCakeMessage('');
    setCustomerIdNumber('');
    setCustomerName('');
    setCustomerPhone('');
    setMatchedClientInfo(null);
    setDeliveryDate(defaultDateStr);
    setDeliveryTime('15:30');
    setPaymentMethod('deuna');
    setPaymentReference('TX-882194');
    setTotalValue(28.0);
    setCustomDeposit(15);
    setAcceptedTerms(true);
    setFormAlert(null);
    setActiveCategory('base_masa');
  };

  // Deposit calculation: únicamente opción personalizada de valor
  const depositPaid = Number(Math.min(totalValue, Math.max(0, customDeposit)).toFixed(2));
  const balanceDue = Number(Math.max(0, totalValue - depositPaid).toFixed(2));

  // Form submission
  const handleConfirmOrder = (e: React.FormEvent) => {
    e.preventDefault();
    setFormAlert(null);

    if (dough === 'Otra' && !customDoughText.trim()) {
      setActiveCategory('base_masa');
      setFormAlert({
        message: 'Ha seleccionado "Otra" en masa. Por favor especifique cuál masa desea.',
        targetCategory: 'base_masa',
      });
      return;
    }
    if (selectedMolds.length === 0) {
      setActiveCategory('base_masa');
      setFormAlert({
        message: 'Por favor seleccione al menos un molde sugerido para el taller.',
        targetCategory: 'base_masa',
      });
      return;
    }
    if (selectedMolds.includes('Otro especifique') && !customMoldText.trim()) {
      setActiveCategory('base_masa');
      setFormAlert({
        message: 'Ha seleccionado "Otro especifique" en moldes. Por favor detalle el molde deseado.',
        targetCategory: 'base_masa',
      });
      return;
    }
    if (selectedFillings.includes('Otros (Especifique)') && !customFillingText.trim()) {
      setActiveCategory('rellenos');
      setFormAlert({
        message: 'Ha seleccionado "Otros" en rellenos. Por favor especifique cuál relleno desea.',
        targetCategory: 'rellenos',
      });
      return;
    }
    if (!customerName.trim()) {
      setActiveCategory('cliente_retiro');
      setFormAlert({
        message: 'Por favor ingrese el nombre del cliente (Sr. / es) para la Nota de Pedido.',
        targetCategory: 'cliente_retiro',
      });
      return;
    }
    if (!customerPhone.trim()) {
      setActiveCategory('cliente_retiro');
      setFormAlert({
        message: 'Por favor ingrese un número de teléfono de contacto del cliente.',
        targetCategory: 'cliente_retiro',
      });
      return;
    }
    if (totalValue <= 0) {
      setActiveCategory('financiero_pago');
      setFormAlert({
        message: 'Por favor ingrese el Valor Total del Pedido en el desglose financiero (mayor a $0.00).',
        targetCategory: 'financiero_pago',
      });
      return;
    }
    if (!paymentReference.trim()) {
      setActiveCategory('financiero_pago');
      setFormAlert({
        message: 'Por favor ingrese el número de transacción o comprobante emitido por el sistema bancario o de caja.',
        targetCategory: 'financiero_pago',
      });
      return;
    }
    if (!acceptedTerms) {
      setActiveCategory('financiero_pago');
      setFormAlert({
        message: 'Debe aceptar las condiciones de pedido y política de anticipo de La Viña Dulce.',
        targetCategory: 'financiero_pago',
      });
      return;
    }

    setIsProcessingPayment(true);

    setTimeout(async () => {
      try {
        const generatedOrderNumber = generateNextOrderNumber(existingOrders);

        const finalFillings = selectedFillings.map((f) =>
          f === 'Otros (Especifique)' ? (customFillingText ? `Otro: ${customFillingText}` : 'Otro especial') : f
        );

        const formattedMolds = selectedMolds
          .map((m) => (m === 'Otro especifique' ? (customMoldText ? `Otro: ${customMoldText}` : 'Molde personalizado') : m))
          .join(', ');

        const nowLabel = new Date().toISOString().replace('T', ' ').slice(0, 16);
        const newOrder: Order = {
          id: `ord-${generatedOrderNumber}-${Date.now()}`,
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
            hasCustomTopper: false,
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
              timestamp: nowLabel,
              comment: 'Nota de pedido generada digitalmente con formato oficial La Viña Dulce.',
              updatedBy: currentUserName || 'App Móvil'
            },
            {
              status: 'anticipo_confirmado',
              timestamp: nowLabel,
              comment: `Anticipo de $${depositPaid.toFixed(2)} acreditado mediante comprobante Nº ${paymentReference.trim()} (${paymentMethod.toUpperCase()}).`,
              updatedBy: 'Pasarela / Caja'
            }
          ],
          createdAt: nowLabel,
          updatedAt: nowLabel,
          vendedor: currentUserName || undefined,
          notes: `Pedido recibido vía App Móvil. Pasteles: ${cakeCount}, Porciones totales: ${portions}. Masa ${dough === 'Otra' ? (customDoughText || 'Otra') : dough}, Moldes: ${formattedMolds}. Tx: ${paymentReference.trim()}.`
        };

        const savedResult = await onOrderCreated(newOrder);
        const finalSavedOrder = savedResult || newOrder;

        playSuccessChime();
        try {
          confetti({
            particleCount: 80,
            spread: 60,
            origin: { y: 0.6 },
            colors: ['#6d28a6', '#186053', '#38bdf8', '#f59e0b']
          });
        } catch {
          // Safe fallback
        }

        setCompletedOrderModal(finalSavedOrder);
        setModalPhone(finalSavedOrder.customer.phone);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Error al guardar el pedido en la base de datos.';
        setFormAlert({ message: msg });
      } finally {
        setIsProcessingPayment(false);
      }
    }, 600);
  };

  const activeExtrasCount = (hasEdiblePaper ? 1 : 0) + (hasTopper ? 1 : 0);

  const doughLabel = dough === 'Otra' ? (customDoughText.trim() || 'Otra') : dough;

  const categories: {
    id: BuilderCategoryId;
    step: number;
    title: string;
    shortSummary: string;
    subtitle: string;
    image: string;
    isReady: boolean;
    icon: React.ReactNode;
  }[] = [
    {
      id: 'base_masa',
      step: 1,
      title: 'BASE DEL PASTEL Y MASA',
      shortSummary: `${doughLabel} · ${portions > 100 ? '+100p' : `${portions}p`} · ${cakeCount}u`,
      subtitle: 'Opciones de masa, cantidad de pasteles, porciones y moldes',
      image: catBaseMasaImg,
      isReady: selectedMolds.length > 0 && (dough !== 'Otra' || Boolean(customDoughText.trim())),
      icon: <CakeSlice className="w-5 h-5 text-[#6d28a6]" />,
    },
    {
      id: 'rellenos',
      step: 2,
      title: 'SELECCIÓN DE RELLENOS',
      shortSummary: `${selectedFillings.length}/3 · ${selectedFillings[0] || 'Ninguno'}`,
      subtitle: 'Hasta 3 combinaciones de rellenos oficiales para el pastel',
      image: catRellenosImg,
      isReady:
        selectedFillings.length > 0 &&
        (!selectedFillings.includes('Otros (Especifique)') || Boolean(customFillingText.trim())),
      icon: <Layers className="w-5 h-5 text-[#217868]" />,
    },
    {
      id: 'topper_acabados',
      step: 3,
      title: 'OPCIONES DE TOPPER Y ACABADOS',
      shortSummary: `${activeExtrasCount} extras · ${cakeMessage.trim() ? 'Con texto' : 'Sin texto'}`,
      subtitle: 'Papel comestible, toppers, dedicatoria y notas de decoración',
      image: catTopperAcabadosImg,
      isReady: true,
      icon: <Wand2 className="w-5 h-5 text-[#6d28a6]" />,
    },
    {
      id: 'cliente_retiro',
      step: 4,
      title: 'DATOS DEL CLIENTE Y RETIRO',
      shortSummary: `${customerName.trim() ? customerName.trim().split(' ')[0] : 'Pendiente'} · ${deliveryDate}`,
      subtitle: 'Identificación, contacto, fecha y hora de retiro en tienda',
      image: catClienteRetiroImg,
      isReady: Boolean(customerName.trim() && customerPhone.trim() && deliveryDate && deliveryTime),
      icon: <User className="w-5 h-5 text-[#217868]" />,
    },
    {
      id: 'financiero_pago',
      step: 5,
      title: 'DESGLOSE FINANCIERO Y PAGO',
      shortSummary: `$${totalValue.toFixed(2)} · Abono $${depositPaid.toFixed(2)}`,
      subtitle: 'Valor total, abono personalizado, forma de pago y comprobante',
      image: catPagoFinanzasImg,
      isReady: totalValue > 0 && Boolean(paymentReference.trim()) && acceptedTerms,
      icon: <Wallet className="w-5 h-5 text-[#6d28a6]" />,
    },
  ];

  const activeCategoryIndex = categories.findIndex((c) => c.id === activeCategory);
  const currentCategoryMeta = categories[activeCategoryIndex] || categories[0];

  const handlePrevCategory = () => {
    setFormAlert(null);
    if (activeCategoryIndex > 0) {
      setActiveCategory(categories[activeCategoryIndex - 1].id);
    }
  };

  const handleNextCategory = () => {
    setFormAlert(null);
    if (activeCategoryIndex < categories.length - 1) {
      setActiveCategory(categories[activeCategoryIndex + 1].id);
    }
  };

  return (
    <div className="max-w-7xl mx-auto">
      <div className="grid grid-cols-1 lg:grid-cols-[264px_minmax(0,1fr)] xl:grid-cols-[292px_minmax(0,1fr)] gap-4 sm:gap-5 items-start">
        {/* Vertical 5 Category Cards (stacked vertically on mobile, left rail on desktop) */}
        <div
          role="tablist"
          aria-label="Categorías de pedido"
          aria-orientation="vertical"
          className="flex flex-col gap-2 sm:gap-2.5 lg:sticky lg:top-4"
        >
          {categories.map((cat) => {
            const isActive = cat.id === activeCategory;
            const imgFailed = Boolean(brokenImages[cat.id]);
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => {
                  setFormAlert(null);
                  setActiveCategory(cat.id);
                }}
                className={`group w-full rounded-2xl bg-white/95 backdrop-blur-md p-2.5 sm:p-3 text-left transition-all cursor-pointer flex items-center gap-3 relative ${
                  isActive
                    ? 'border-2 border-[#6d28a6] ring-2 ring-[#6d28a6]/15 shadow-sm'
                    : 'border border-[#dcd9ea] hover:border-[#b9a6df] hover:bg-white'
                }`}
              >
                {/* Category photo thumbnail */}
                <div
                  className={`w-12 h-12 sm:w-14 sm:h-14 rounded-xl overflow-hidden border shrink-0 transition-colors ${
                    isActive
                      ? 'border-[#dfd2f4] bg-[#f4effc]'
                      : 'border-[#e7e5f2] bg-[#f7f6fc] group-hover:border-[#dcd9ea]'
                  }`}
                >
                  {!imgFailed ? (
                    <img
                      src={cat.image}
                      alt={cat.title}
                      referrerPolicy="no-referrer"
                      onError={() => setBrokenImages((prev) => ({ ...prev, [cat.id]: true }))}
                      className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center gap-0.5 bg-gradient-to-br from-[#f4effc] to-[#ecf7f4] p-1">
                      {cat.icon}
                      <span className="text-[9px] font-bold text-[#3e3a52]">{cat.step}</span>
                    </div>
                  )}
                </div>

                {/* Title & Summary */}
                <div className="min-w-0 flex-1 pr-1">
                  <div className="flex items-center gap-1.5 mb-0.5">
                    <span
                      className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded ${
                        isActive
                          ? 'bg-[#f4effc] text-[#6d28a6]'
                          : 'bg-[#f5f4fa] text-[#6d6882]'
                      }`}
                    >
                      #{cat.step}
                    </span>
                  </div>
                  <span
                    className={`block text-xs font-extrabold uppercase tracking-tight leading-snug line-clamp-2 ${
                      isActive ? 'text-[#6d28a6]' : 'text-[#1a1826]'
                    }`}
                  >
                    {cat.title}
                  </span>
                  <span className="mt-0.5 block text-[11px] font-medium text-[#544f69] truncate tabular-nums">
                    {cat.shortSummary}
                  </span>
                </div>

                {/* Completion checkmark indicator */}
                {cat.isReady && (
                  <span
                    aria-label="Categoría completa"
                    className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 shadow-xs ${
                      isActive
                        ? 'bg-[#6d28a6] text-white'
                        : 'bg-[#ecf7f4] text-[#186053] border border-[#a7d6c8]'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5 stroke-[2.75]" />
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Active Category Workspace */}
        <div className="min-w-0 space-y-4 sm:space-y-5">

      {/* Category Control & Action Toolbar Bar (matching Maestro / Limpiar Todo bar in reference) */}
      <div className="bg-white/95 backdrop-blur-md rounded-xl border border-[#dcd9ea] shadow-xs px-3.5 sm:px-5 py-2.5 sm:py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-7 h-7 rounded-lg bg-[#f4effc] border border-[#dfd2f4] text-[#6d28a6] font-mono text-xs font-bold flex items-center justify-center shrink-0">
            #{currentCategoryMeta.step}
          </span>
          <div className="min-w-0">
            <h2 className="text-xs sm:text-sm font-extrabold uppercase tracking-wide text-[#1a1826] truncate">
              {currentCategoryMeta.title}
            </h2>
            <p className="text-[11px] text-[#544f69] truncate">
              {currentCategoryMeta.subtitle}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={handleResetBuilder}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#fef2f2] hover:bg-[#fee2e2] text-[#991b1b] border border-[#fecaca] text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Limpiar Todo</span>
          </button>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handlePrevCategory}
              disabled={activeCategoryIndex === 0}
              className="min-h-[38px] inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#f7f6fc] hover:bg-[#eeecf7] text-[#3e3a52] border border-[#cfcbe0] text-xs font-semibold transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Anterior</span>
            </button>

            {activeCategoryIndex < categories.length - 1 && (
              <button
                type="button"
                onClick={handleNextCategory}
                className="min-h-[38px] inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-[#6d28a6] hover:bg-[#561e85] text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>Siguiente</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Inline Validation / Action Feedback Banner */}
      {formAlert && (
        <div
          role="alert"
          className="bg-[#fef2f2] border border-[#fecaca] rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#991b1b] animate-in fade-in duration-150"
        >
          <div className="flex items-center gap-2 font-medium">
            <AlertTriangle className="w-4 h-4 shrink-0 text-[#b91c1c]" />
            <span>{formAlert.message}</span>
          </div>
          <div className="flex items-center gap-2">
            {formAlert.targetCategory && formAlert.targetCategory !== activeCategory && (
              <button
                type="button"
                onClick={() => {
                  setActiveCategory(formAlert.targetCategory!);
                  setFormAlert(null);
                }}
                className="px-2.5 py-1 rounded-md bg-white border border-[#fca5a5] text-[#991b1b] font-bold hover:bg-[#fff5f5] cursor-pointer"
              >
                Ir a sección
              </button>
            )}
            <button
              type="button"
              onClick={() => setFormAlert(null)}
              className="p-1 rounded hover:bg-[#fee2e2] cursor-pointer"
              aria-label="Cerrar aviso"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      <form onSubmit={handleConfirmOrder} className="space-y-4 sm:space-y-5">
        {/* ============================================================ */}
        {/* CATEGORY 1: BASE DEL PASTEL Y MASA                           */}
        {/* ============================================================ */}
        {activeCategory === 'base_masa' && (
          <div className="space-y-5 animate-in fade-in duration-150">
            {/* Sub-grid 1: Opciones de Masa (card layout matching reference #1..#4 cards) */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between px-1">
                <span className="text-xs font-extrabold uppercase tracking-wider text-[#1a1826]">
                  Opciones de Masa (Selecciona 1)
                </span>
                <span className="text-xs font-semibold text-[#6d28a6]">
                  Activa: {doughLabel}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                {DOUGH_FLAVORS.map((flavor, idx) => {
                  const isSelected = dough === flavor.id;
                  return (
                    <button
                      key={flavor.id}
                      type="button"
                      onClick={() => {
                        setFormAlert(null);
                        setDough(flavor.id);
                      }}
                      className={`rounded-xl bg-white/95 backdrop-blur-md p-3.5 text-left transition-all cursor-pointer flex items-start justify-between gap-3 ${
                        isSelected
                          ? 'border-2 border-[#6d28a6] ring-1 ring-[#6d28a6]/15 shadow-xs'
                          : 'border border-[#dcd9ea] hover:border-[#b9a6df]'
                      }`}
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="w-11 h-11 rounded-lg bg-[#f7f6fc] border border-[#e7e5f2] overflow-hidden shrink-0 relative flex items-center justify-center">
                          <img
                            src={catBaseMasaImg}
                            alt=""
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover opacity-85"
                          />
                          <span className="absolute top-0.5 left-0.5 px-1 rounded bg-white/90 text-[10px] font-mono font-bold text-[#3e3a52]">
                            #{idx + 1}
                          </span>
                        </div>
                        <div className="min-w-0">
                          <span className="font-extrabold text-xs sm:text-sm uppercase text-[#1a1826] block truncate">
                            {flavor.name}
                          </span>
                          <span
                            className={`text-xs font-semibold block mt-0.5 ${
                              isSelected ? 'text-[#6d28a6]' : 'text-[#6d6882]'
                            }`}
                          >
                            Seleccionado: {isSelected ? 'SÍ' : 'NO'}
                          </span>
                          <p className="text-[11px] text-[#544f69] mt-1 leading-snug line-clamp-2">
                            {flavor.description}
                          </p>
                        </div>
                      </div>

                      <div
                        className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 transition-colors ${
                          isSelected
                            ? 'bg-[#6d28a6] border-[#6d28a6] text-white'
                            : 'bg-[#f7f6fc] border-[#dcd9ea] text-[#6d6882]'
                        }`}
                      >
                        <Check className="w-4 h-4 stroke-[2.5]" />
                      </div>
                    </button>
                  );
                })}
              </div>

              {dough === 'Otra' && (
                <div className="p-4 bg-white/95 rounded-xl border border-[#6d28a6] space-y-2">
                  <label
                    htmlFor={customDoughInputId}
                    className="block text-xs font-bold text-[#6d28a6] uppercase tracking-wide"
                  >
                    Especifique el Tipo de Masa *:
                  </label>
                  <input
                    id={customDoughInputId}
                    type="text"
                    required
                    value={customDoughText}
                    onChange={(e) => setCustomDoughText(e.target.value)}
                    placeholder="Ej: Red Velvet con cacao fino / Zanahoria y nueces / Tres leches artesanal..."
                    className="w-full px-3.5 py-2.5 text-sm bg-[#f7f6fc] border border-[#cfcbe0] rounded-lg focus:ring-2 focus:ring-[#6d28a6]/30 focus:border-[#6d28a6] focus:outline-none"
                  />
                </div>
              )}
            </div>

            {/* Sub-grid 2: Cantidad de Pasteles, Porciones Totales (with - / + steppers!), y Motivo */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              {/* Card #5: Cantidad de Pasteles */}
              <div className="rounded-xl bg-white/95 backdrop-blur-md border border-[#6d28a6] p-4 flex flex-col justify-between gap-3 shadow-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[10px] font-mono font-bold text-[#6d6882]">#5 · CANTIDAD</span>
                    <h3 className="text-sm font-extrabold uppercase text-[#1a1826]">
                      Pasteles (1 a 10)
                    </h3>
                    <span className="text-xs font-semibold text-[#6d28a6]">
                      Producir: {cakeCount} {cakeCount === 1 ? 'unidad' : 'unidades'}
                    </span>
                  </div>
                  <select
                    id={cakeCountSelectId}
                    aria-label="Cantidad de pasteles"
                    value={cakeCount}
                    onChange={(e) => handleCakeCountChange(Number(e.target.value))}
                    className="px-2 py-1 text-xs bg-[#f7f6fc] border border-[#cfcbe0] rounded-lg font-mono font-bold text-[#1a1826] cursor-pointer"
                  >
                    {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
                      <option key={n} value={n}>
                        {n}u
                      </option>
                    ))}
                  </select>
                </div>

                {/* Stepper - [ value ] + matching screenshot */}
                <div className="flex items-center justify-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => handleCakeCountChange(cakeCount - 1)}
                    disabled={cakeCount <= 1}
                    aria-label="Disminuir cantidad de pasteles"
                    className="w-10 h-10 rounded-lg border border-[#dcd9ea] bg-[#f7f6fc] hover:bg-[#f4effc] text-[#6d28a6] flex items-center justify-center cursor-pointer disabled:opacity-40"
                  >
                    <Minus className="w-4 h-4 stroke-[2.5]" />
                  </button>
                  <div className="min-w-[76px] text-center border-b-2 border-[#6d28a6] pb-1 font-mono text-xl font-bold text-[#1a1826]">
                    {cakeCount}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCakeCountChange(cakeCount + 1)}
                    disabled={cakeCount >= 10}
                    aria-label="Aumentar cantidad de pasteles"
                    className="w-10 h-10 rounded-lg border border-[#dcd9ea] bg-[#f7f6fc] hover:bg-[#f4effc] text-[#6d28a6] flex items-center justify-center cursor-pointer disabled:opacity-40"
                  >
                    <Plus className="w-4 h-4 stroke-[2.5]" />
                  </button>
                </div>
              </div>

              {/* Card #6: Porciones Totales (5 en 5 hasta +100) */}
              <div className="rounded-xl bg-white/95 backdrop-blur-md border border-[#6d28a6] p-4 flex flex-col justify-between gap-3 shadow-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[10px] font-mono font-bold text-[#6d6882]">#6 · TAMAÑO</span>
                    <h3 className="text-sm font-extrabold uppercase text-[#1a1826]">
                      Porciones Totales
                    </h3>
                    <span className="text-xs font-semibold text-[#6d28a6]">
                      {portions > 100 ? 'Más de 100 personas' : `${portions} personas`}
                    </span>
                  </div>
                  <select
                    id="portions-select"
                    aria-label="Seleccionar porciones"
                    value={portions > 100 ? 105 : portions}
                    onChange={(e) => handlePortionsChange(Number(e.target.value))}
                    className="px-2 py-1 text-xs bg-[#f7f6fc] border border-[#cfcbe0] rounded-lg font-mono font-bold text-[#1a1826] cursor-pointer"
                  >
                    {PORTION_OPTIONS.map((qty) => (
                      <option key={qty} value={qty}>
                        {qty > 100 ? '+100p' : `${qty}p`}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => handlePortionsChange(portions - 5)}
                    disabled={portions <= 5}
                    aria-label="Restar 5 porciones"
                    className="w-10 h-10 rounded-lg border border-[#dcd9ea] bg-[#f7f6fc] hover:bg-[#f4effc] text-[#6d28a6] flex items-center justify-center cursor-pointer disabled:opacity-40"
                  >
                    <Minus className="w-4 h-4 stroke-[2.5]" />
                  </button>
                  <div className="min-w-[84px] text-center border-b-2 border-[#6d28a6] pb-1 font-mono text-xl font-bold text-[#1a1826]">
                    {portions > 100 ? '+100' : portions}
                  </div>
                  <button
                    type="button"
                    onClick={() => handlePortionsChange(portions + 5)}
                    disabled={portions >= 105}
                    aria-label="Sumar 5 porciones"
                    className="w-10 h-10 rounded-lg border border-[#dcd9ea] bg-[#f7f6fc] hover:bg-[#f4effc] text-[#6d28a6] flex items-center justify-center cursor-pointer disabled:opacity-40"
                  >
                    <Plus className="w-4 h-4 stroke-[2.5]" />
                  </button>
                </div>

                <div className="flex flex-wrap gap-1 pt-0.5">
                  {[10, 15, 20, 30, 50, 100, 105].map((qty) => (
                    <button
                      key={qty}
                      type="button"
                      onClick={() => handlePortionsChange(qty)}
                      className={`px-2 py-1 text-[11px] rounded font-mono font-semibold transition-colors cursor-pointer ${
                        (qty === 105 && portions > 100) || portions === qty
                          ? 'bg-[#6d28a6] text-white'
                          : 'bg-[#f7f6fc] text-[#3e3a52] hover:bg-[#eeecf7] border border-[#dcd9ea]'
                      }`}
                    >
                      {qty > 100 ? '+100' : `${qty}p`}
                    </button>
                  ))}
                </div>
              </div>

              {/* Card #7: Motivo & Forma Principal */}
              <div className="rounded-xl bg-white/95 backdrop-blur-md border border-[#dcd9ea] p-4 flex flex-col justify-between gap-3">
                <div>
                  <span className="text-[10px] font-mono font-bold text-[#6d6882]">#7 · MOTIVO Y FORMA</span>
                  <label
                    htmlFor={occasionSelectId}
                    className="block text-sm font-extrabold uppercase text-[#1a1826] mb-1.5"
                  >
                    Celebración *
                  </label>
                  <select
                    id={occasionSelectId}
                    value={occasion}
                    onChange={(e) => setOccasion(e.target.value)}
                    className="w-full px-3 py-2 text-xs sm:text-sm bg-[#f7f6fc] border border-[#cfcbe0] rounded-lg focus:ring-2 focus:ring-[#6d28a6]/25 focus:border-[#6d28a6] focus:outline-none font-medium text-[#1a1826]"
                  >
                    {OCCASIONS.map((occ) => (
                      <option key={occ} value={occ}>
                        {occ}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <span className="block text-[11px] font-bold uppercase tracking-wider text-[#544f69]">
                    Forma Principal:
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {CAKE_SHAPES.map((shp) => {
                      const isSelected = shape === shp.id;
                      return (
                        <button
                          key={shp.id}
                          type="button"
                          onClick={() => handleShapeChange(shp.id)}
                          className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                            isSelected
                              ? 'border-[#186053] bg-[#ecf7f4] text-[#186053] font-bold'
                              : 'border-[#dcd9ea] bg-[#f7f6fc] hover:bg-white text-[#3e3a52]'
                          }`}
                        >
                          {shp.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            {/* Sub-grid 3: Moldes Sugeridos para Taller (Selección Múltiple) */}
            <div className="bg-white/95 backdrop-blur-md rounded-xl border border-[#dcd9ea] p-4 sm:p-5 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-extrabold uppercase tracking-wider text-[#1a1826]">
                    Moldes Sugeridos para Taller (Selección Múltiple)
                  </span>
                  <p className="text-[11px] text-[#544f69]">
                    Elija uno o varios moldes que utilizará producción
                  </p>
                </div>
                <span className="text-xs font-bold text-[#186053]">
                  {selectedMolds.length} {selectedMolds.length === 1 ? 'molde seleccionado' : 'moldes seleccionados'}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-4 gap-2.5">
                {SUGGESTED_MOLDS.map((mold, idx) => {
                  const isChecked = selectedMolds.includes(mold);
                  return (
                    <button
                      key={mold}
                      type="button"
                      onClick={() => toggleMold(mold)}
                      className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between gap-2 ${
                        isChecked
                          ? 'border-[#217868] bg-[#ecf7f4] text-[#1a1826] font-bold ring-1 ring-[#217868]/20'
                          : 'border-[#dcd9ea] bg-white hover:bg-[#f7f6fc] text-[#3e3a52]'
                      }`}
                    >
                      <div className="min-w-0">
                        <span className="block text-[10px] font-mono text-[#6d6882]">#{idx + 1}</span>
                        <span className="text-xs truncate block">{mold}</span>
                      </div>
                      <div
                        className={`w-6 h-6 rounded-md border flex items-center justify-center shrink-0 ${
                          isChecked
                            ? 'bg-[#217868] border-[#217868] text-white'
                            : 'border-[#cfcbe0] bg-[#f7f6fc] text-transparent'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                      </div>
                    </button>
                  );
                })}
              </div>

              {selectedMolds.includes('Otro especifique') && (
                <div className="pt-2 space-y-1.5">
                  <label htmlFor={customMoldInputId} className="block text-xs font-bold text-[#186053]">
                    Especifique el Molde Personalizado *:
                  </label>
                  <input
                    id={customMoldInputId}
                    type="text"
                    required
                    value={customMoldText}
                    onChange={(e) => setCustomMoldText(e.target.value)}
                    placeholder="Ej: Molde 35 redondo / Estructura especial de 3 pisos / Molde corazón 24cm..."
                    className="w-full px-3.5 py-2.5 text-sm bg-[#f7f6fc] border border-[#cfcbe0] rounded-lg focus:ring-2 focus:ring-[#217868]/25 focus:border-[#217868] focus:outline-none"
                  />
                </div>
              )}
            </div>
          </div>
        )}

        {/* ============================================================ */}
        {/* CATEGORY 2: SELECCIÓN DE RELLENOS                            */}
        {/* ============================================================ */}
        {activeCategory === 'rellenos' && (
          <div className="space-y-4 animate-in fade-in duration-150">
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <span className="text-xs font-extrabold uppercase tracking-wider text-[#1a1826]">
                Opciones Oficiales de Relleno (Hasta 3 combinaciones)
              </span>
              <span className="text-xs font-bold text-[#186053]">
                {selectedFillings.length} / 3 seleccionados
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {AVAILABLE_FILLINGS.map((filling, idx) => {
                const isChecked = selectedFillings.includes(filling.name);
                return (
                  <button
                    key={filling.id}
                    type="button"
                    onClick={() => toggleFilling(filling.name)}
                    className={`rounded-xl bg-white/95 backdrop-blur-md p-4 text-left flex items-center justify-between gap-3 transition-all cursor-pointer ${
                      isChecked
                        ? 'border-2 border-[#217868] ring-1 ring-[#217868]/15 shadow-xs'
                        : 'border border-[#dcd9ea] hover:border-[#b9a6df]'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-12 h-12 rounded-xl bg-[#f7f6fc] border border-[#e7e5f2] overflow-hidden shrink-0 relative">
                        <img
                          src={catRellenosImg}
                          alt=""
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                        <span className="absolute top-0.5 left-0.5 px-1 rounded bg-white/90 text-[10px] font-mono font-bold text-[#3e3a52]">
                          #{idx + 1}
                        </span>
                      </div>
                      <div className="min-w-0">
                        <span className="font-extrabold text-sm uppercase text-[#1a1826] block truncate">
                          {filling.name}
                        </span>
                        <span
                          className={`text-xs font-semibold block ${
                            isChecked ? 'text-[#186053]' : 'text-[#6d6882]'
                          }`}
                        >
                          Incluir: {isChecked ? 'SÍ' : 'NO'}
                        </span>
                        <span className="text-[11px] text-[#544f69] block mt-0.5">
                          {filling.tag}
                        </span>
                      </div>
                    </div>

                    <div
                      className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 transition-colors ${
                        isChecked
                          ? 'bg-[#217868] border-[#217868] text-white'
                          : 'bg-[#f7f6fc] border-[#dcd9ea] text-[#6d6882]'
                      }`}
                    >
                      <Check className="w-4 h-4 stroke-[2.5]" />
                    </div>
                  </button>
                );
              })}
            </div>

            {selectedFillings.includes('Otros (Especifique)') && (
              <div className="p-4 bg-white/95 rounded-xl border border-[#217868] space-y-2 animate-in fade-in duration-150">
                <label
                  htmlFor={customFillingInputId}
                  className="block text-xs font-bold text-[#186053] uppercase tracking-wide"
                >
                  Especifique el Relleno Deseado *:
                </label>
                <input
                  id={customFillingInputId}
                  type="text"
                  required
                  value={customFillingText}
                  onChange={(e) => setCustomFillingText(e.target.value)}
                  placeholder="Ej: Nutella con trozos de fresa / Fruta de la pasión / Crema de avellana..."
                  className="w-full px-3.5 py-2.5 text-sm bg-[#f7f6fc] border border-[#cfcbe0] rounded-lg focus:ring-2 focus:ring-[#217868]/25 focus:border-[#217868] focus:outline-none"
                />
              </div>
            )}
          </div>
        )}

        {/* ============================================================ */}
        {/* CATEGORY 3: OPCIONES DE TOPPER Y ACABADOS                    */}
        {/* ============================================================ */}
        {activeCategory === 'topper_acabados' && (
          <div className="space-y-4 animate-in fade-in duration-150">
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <span className="text-xs font-extrabold uppercase tracking-wider text-[#1a1826]">
                Toppers, Papel Comestible y Acabados
              </span>
              <span className="text-xs font-semibold text-[#6d28a6] inline-flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5" /> {activeExtrasCount} activados
              </span>
            </div>

            {/* 2 Option Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {/* #1 Papel Comestible */}
              <button
                type="button"
                onClick={() => setHasEdiblePaper(!hasEdiblePaper)}
                className={`rounded-xl bg-white/95 backdrop-blur-md p-4 text-left flex items-start justify-between gap-3 transition-all cursor-pointer ${
                  hasEdiblePaper
                    ? 'border-2 border-[#217868] ring-1 ring-[#217868]/15 shadow-xs'
                    : 'border border-[#dcd9ea] hover:border-[#b9a6df]'
                }`}
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-11 h-11 rounded-lg bg-[#f7f6fc] border border-[#e7e5f2] overflow-hidden shrink-0 relative">
                    <img
                      src={catTopperAcabadosImg}
                      alt=""
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    <span className="absolute top-0.5 left-0.5 px-1 rounded bg-white/90 text-[10px] font-mono font-bold text-[#3e3a52]">
                      #1
                    </span>
                  </div>
                  <div className="min-w-0">
                    <span className="font-extrabold text-sm uppercase text-[#1a1826] block">
                      Papel Comestible
                    </span>
                    <span
                      className={`text-xs font-semibold block ${
                        hasEdiblePaper ? 'text-[#186053]' : 'text-[#6d6882]'
                      }`}
                    >
                      Incluir: {hasEdiblePaper ? 'SÍ (+$4.00 ref.)' : 'NO'}
                    </span>
                    <span className="text-[11px] text-[#544f69] leading-tight block mt-1">
                      Lámina de arroz impresa con foto o diseño
                    </span>
                  </div>
                </div>
                <div
                  className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${
                    hasEdiblePaper
                      ? 'bg-[#217868] border-[#217868] text-white'
                      : 'bg-[#f7f6fc] border-[#dcd9ea] text-[#6d6882]'
                  }`}
                >
                  <Check className="w-4 h-4 stroke-[2.5]" />
                </div>
              </button>

              {/* #2 Topper Personalizados */}
              <button
                type="button"
                onClick={() => setHasTopper(!hasTopper)}
                className={`rounded-xl bg-white/95 backdrop-blur-md p-4 text-left flex items-start justify-between gap-3 transition-all cursor-pointer ${
                  hasTopper
                    ? 'border-2 border-[#6d28a6] ring-1 ring-[#6d28a6]/15 shadow-xs'
                    : 'border border-[#dcd9ea] hover:border-[#b9a6df]'
                }`}
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-11 h-11 rounded-lg bg-[#f7f6fc] border border-[#e7e5f2] overflow-hidden shrink-0 relative">
                    <img
                      src={catTopperAcabadosImg}
                      alt=""
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    <span className="absolute top-0.5 left-0.5 px-1 rounded bg-white/90 text-[10px] font-mono font-bold text-[#3e3a52]">
                      #2
                    </span>
                  </div>
                  <div className="min-w-0">
                    <span className="font-extrabold text-sm uppercase text-[#1a1826] block">
                      Topper Personalizados
                    </span>
                    <span
                      className={`text-xs font-semibold block ${
                        hasTopper ? 'text-[#6d28a6]' : 'text-[#6d6882]'
                      }`}
                    >
                      Incluir: {hasTopper ? 'SÍ (Incluido)' : 'NO'}
                    </span>
                    <span className="text-[11px] text-[#544f69] leading-tight block mt-1">
                      Cake topper temático acorde al motivo del pastel
                    </span>
                  </div>
                </div>
                <div
                  className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${
                    hasTopper
                      ? 'bg-[#6d28a6] border-[#6d28a6] text-white'
                      : 'bg-[#f7f6fc] border-[#dcd9ea] text-[#6d6882]'
                  }`}
                >
                  <Check className="w-4 h-4 stroke-[2.5]" />
                </div>
              </button>
            </div>

            {/* Text & Decoration Notes Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              <div className="rounded-xl bg-white/95 backdrop-blur-md border border-[#dcd9ea] p-4 space-y-2">
                <label
                  htmlFor={cakeMessageInputId}
                  className="block text-xs font-extrabold uppercase tracking-wider text-[#1a1826]"
                >
                  Mensaje Escrito sobre el Pastel
                </label>
                <input
                  id={cakeMessageInputId}
                  type="text"
                  value={cakeMessage}
                  onChange={(e) => setCakeMessage(e.target.value)}
                  placeholder="Ej: ¡Feliz Cumpleaños Mamá!"
                  className="w-full px-3.5 py-2.5 text-sm bg-[#f7f6fc] border border-[#cfcbe0] rounded-lg focus:ring-2 focus:ring-[#6d28a6]/25 focus:border-[#6d28a6] focus:outline-none"
                />
                <span className="text-[11px] text-[#544f69] block">
                  Se imprimirá en la comanda de decoración del taller.
                </span>
              </div>

              <div className="rounded-xl bg-white/95 backdrop-blur-md border border-[#dcd9ea] p-4 space-y-2">
                <label
                  htmlFor={decorationNotesInputId}
                  className="block text-xs font-extrabold uppercase tracking-wider text-[#1a1826]"
                >
                  Decorado (Temática, colores o referencias)
                </label>
                <textarea
                  id={decorationNotesInputId}
                  rows={3}
                  value={decorationNotes}
                  onChange={(e) => setDecorationNotes(e.target.value)}
                  placeholder="Describa temática, colores predominantes, cobertura o detalles de acabado para taller..."
                  className="w-full px-3.5 py-2.5 text-sm bg-[#f7f6fc] border border-[#cfcbe0] rounded-lg focus:ring-2 focus:ring-[#6d28a6]/25 focus:border-[#6d28a6] focus:outline-none leading-relaxed"
                />
              </div>
            </div>
          </div>
        )}

        {/* ============================================================ */}
        {/* CATEGORY 4: DATOS DEL CLIENTE Y RETIRO                       */}
        {/* ============================================================ */}
        {activeCategory === 'cliente_retiro' && (
          <div className="space-y-4 animate-in fade-in duration-150">
            {/* Auto-lookup Card */}
            <div className="rounded-xl bg-white/95 backdrop-blur-md border border-[#dcd9ea] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor={customerIdNumberInputId}
                  className="block text-xs font-extrabold uppercase tracking-wider text-[#1a1826]"
                >
                  #1 · RUC / C.I. (Búsqueda Automática de Cliente)
                </label>

                {!needsAuth ? (
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#186053]">
                      <FileSpreadsheet className="w-3.5 h-3.5 text-[#217868]" />
                      {isLoadingClientes
                        ? 'Cargando hoja Clientes...'
                        : clientesLoaded
                          ? `${clientesSourceLabel || 'Clientes'} (${clientesDirectory.length})`
                          : 'Google Sheets conectado'}
                    </span>
                    <button
                      type="button"
                      disabled={isLoadingClientes}
                      onClick={() => loadClientesDirectory(true)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-[#3e3a52] bg-[#f7f6fc] hover:bg-[#eeecf7] border border-[#cfcbe0] rounded-md transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw className={`w-3 h-3 ${isLoadingClientes ? 'animate-spin' : ''}`} />
                      <span>Actualizar</span>
                    </button>
                  </div>
                ) : (
                  <span className="text-[11px] text-[#544f69]">
                    Autocompletado con hoja Clientes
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
                  className="w-full pl-9 pr-3.5 py-2.5 text-sm bg-[#f7f6fc] border border-[#cfcbe0] rounded-lg focus:ring-2 focus:ring-[#6d28a6]/25 focus:border-[#6d28a6] focus:outline-none font-mono font-semibold text-[#1a1826]"
                />
                <CreditCard className="w-4 h-4 text-[#6d6882] absolute left-3 top-3" />
              </div>

              {matchedClientInfo && (
                <div className="flex items-center gap-2 p-2.5 rounded-lg bg-[#ecf7f4] border border-[#bfe2d8] text-xs text-[#186053]">
                  <Check className="w-4 h-4 text-[#217868] shrink-0 stroke-[2.5]" />
                  <span>
                    Cliente encontrado en <strong>Clientes</strong>: <strong>{matchedClientInfo.name || 'Registrado'}</strong>. Nombre y Teléfono cargados automáticamente.
                  </span>
                </div>
              )}

              {needsAuth && (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-[#e7e5f2]">
                  <div className="text-[11px] text-[#544f69] leading-snug">
                    Conecta Google para autocompletar Nombre y Teléfono al ingresar cédula o RUC desde <strong>Base de Datos Pedidos</strong>.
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

            {/* 2-Column Grid of Customer & Pickup Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {/* #2 Nombre y Apellido */}
              <div className="rounded-xl bg-white/95 backdrop-blur-md border border-[#dcd9ea] p-4 space-y-2">
                <label
                  htmlFor={customerNameInputId}
                  className="block text-xs font-extrabold uppercase tracking-wider text-[#1a1826]"
                >
                  #2 · Sr.(es) — Nombre y Apellido *
                </label>
                <div className="relative">
                  <input
                    id={customerNameInputId}
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Ej: Ing. Patricia Quezada"
                    className="w-full pl-9 pr-3.5 py-2.5 text-sm bg-[#f7f6fc] border border-[#cfcbe0] rounded-lg focus:ring-2 focus:ring-[#6d28a6]/25 focus:border-[#6d28a6] focus:outline-none"
                  />
                  <User className="w-4 h-4 text-[#6d6882] absolute left-3 top-3" />
                </div>
              </div>

              {/* #3 Teléfono / WhatsApp */}
              <div className="rounded-xl bg-white/95 backdrop-blur-md border border-[#dcd9ea] p-4 space-y-2">
                <label
                  htmlFor={customerPhoneInputId}
                  className="block text-xs font-extrabold uppercase tracking-wider text-[#1a1826]"
                >
                  #3 · Teléfono / WhatsApp de Contacto *
                </label>
                <div className="relative">
                  <input
                    id={customerPhoneInputId}
                    type="tel"
                    required
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="Ej: 0995639050"
                    className="w-full pl-9 pr-3.5 py-2.5 text-sm bg-[#f7f6fc] border border-[#cfcbe0] rounded-lg focus:ring-2 focus:ring-[#6d28a6]/25 focus:border-[#6d28a6] focus:outline-none font-mono"
                  />
                  <Phone className="w-4 h-4 text-[#6d6882] absolute left-3 top-3" />
                </div>
              </div>

              {/* #4 Fecha de Entrega */}
              <div className="rounded-xl bg-white/95 backdrop-blur-md border border-[#dcd9ea] p-4 space-y-2">
                <label
                  htmlFor="delivery-date-input"
                  className="block text-xs font-extrabold uppercase tracking-wider text-[#1a1826]"
                >
                  #4 · Fecha de Retiro / Entrega *
                </label>
                <div className="relative">
                  <input
                    id="delivery-date-input"
                    type="date"
                    required
                    min={new Date().toISOString().split('T')[0]}
                    value={deliveryDate}
                    onChange={(e) => setDeliveryDate(e.target.value)}
                    className="w-full pl-9 pr-3.5 py-2.5 text-sm bg-[#f7f6fc] border border-[#cfcbe0] rounded-lg focus:ring-2 focus:ring-[#6d28a6]/25 focus:border-[#6d28a6] focus:outline-none font-mono"
                  />
                  <Calendar className="w-4 h-4 text-[#6d6882] absolute left-3 top-3" />
                </div>
              </div>

              {/* #5 Hora de Entrega */}
              <div className="rounded-xl bg-white/95 backdrop-blur-md border border-[#dcd9ea] p-4 space-y-2">
                <label
                  htmlFor={deliveryTimeInputId}
                  className="block text-xs font-extrabold uppercase tracking-wider text-[#1a1826]"
                >
                  #5 · Hora de Retiro / Entrega *
                </label>
                <div className="relative">
                  <input
                    id={deliveryTimeInputId}
                    type="time"
                    required
                    value={deliveryTime}
                    onChange={(e) => setDeliveryTime(e.target.value)}
                    className="w-full pl-9 pr-3.5 py-2.5 text-sm bg-[#f7f6fc] border border-[#cfcbe0] rounded-lg focus:ring-2 focus:ring-[#217868]/25 focus:border-[#217868] focus:outline-none font-mono"
                  />
                  <Clock className="w-4 h-4 text-[#6d6882] absolute left-3 top-3" />
                </div>
              </div>
            </div>

            {/* #6 Modalidad de Entrega (Pickup only) */}
            <div className="rounded-xl bg-white/95 backdrop-blur-md border border-[#dcd9ea] p-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-[#f4effc] flex items-center justify-center text-[#6d28a6] shrink-0">
                  <Store className="w-5 h-5" />
                </div>
                <div className="text-xs">
                  <span className="font-extrabold text-[#1a1826] uppercase block">
                    Modalidad: Retiro en Tienda (Local Central Loja)
                  </span>
                  <span className="text-[#544f69] block text-[11px]">
                    18 de Noviembre 211-11 y Mercadillo · Sin costo de envío
                  </span>
                </div>
              </div>
              <span className="text-xs font-bold text-[#186053] shrink-0">Activo</span>
            </div>
          </div>
        )}

        {/* ============================================================ */}
        {/* CATEGORY 5: DESGLOSE FINANCIERO Y PAGO                       */}
        {/* ============================================================ */}
        {activeCategory === 'financiero_pago' && (
          <div className="space-y-4 animate-in fade-in duration-150">
            {/* Compact Review Strip */}
            <div className="rounded-xl bg-white/95 backdrop-blur-md border border-[#dcd9ea] p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="space-y-0.5">
                <span className="font-extrabold text-[#1a1826] block">
                  Resumen: {cakeCount} {cakeCount === 1 ? 'pastel' : 'pasteles'} · Masa {doughLabel} ·{' '}
                  {portions > 100 ? '+100 porciones' : `${portions} porciones`}
                </span>
                <span className="text-[11px] text-[#544f69] block">
                  Rellenos: {selectedFillings.join(', ') || 'Sin seleccionar'} · Retiro:{' '}
                  {customerName.trim() || 'Cliente pendiente'} ({deliveryDate} {deliveryTime})
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-[#186053] font-semibold">
                <ShieldCheck className="w-4 h-4" />
                <span>Transacción Protegida</span>
              </div>
            </div>

            {/* Pricing Grid (2-column cards: Valor Total + Abono Personalizado) */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {/* Valor Total del Pedido */}
              <div className="rounded-xl bg-white/95 backdrop-blur-md border-2 border-[#6d28a6] p-4 sm:p-5 space-y-3 shadow-xs">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor={totalValueInputId}
                    className="text-xs font-extrabold uppercase tracking-wider text-[#1a1826]"
                  >
                    Valor Total del Pedido ($ USD) *
                  </label>
                  <span className="text-[11px] font-bold text-[#6d28a6] uppercase">Manual</span>
                </div>

                <div className="relative">
                  <span className="absolute left-4 top-2.5 text-2xl font-bold text-[#6d28a6] select-none font-mono">
                    $
                  </span>
                  <input
                    id={totalValueInputId}
                    type="number"
                    min="0"
                    step="0.5"
                    required
                    value={totalValue}
                    onChange={(e) => setTotalValue(Math.max(0, Number(e.target.value)))}
                    className="w-full pl-10 pr-4 py-2.5 text-2xl sm:text-3xl font-bold font-mono text-[#1a1826] bg-[#f7f6fc] border border-[#c9b8e6] rounded-lg focus:ring-2 focus:ring-[#6d28a6]/30 focus:border-[#6d28a6] focus:outline-none"
                    placeholder="0.00"
                  />
                </div>

                <p className="text-[11px] text-[#544f69]">
                  Monto total acordado con el cliente: <strong className="font-mono text-[#1a1826]">${totalValue.toFixed(2)} USD</strong>
                </p>
              </div>

              {/* Abono Personalizado & Saldo */}
              <div className="rounded-xl bg-white/95 backdrop-blur-md border border-[#dcd9ea] p-4 sm:p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor={customDepositInputId}
                    className="text-xs font-extrabold uppercase tracking-wider text-[#1a1826]"
                  >
                    Abono / Anticipo ($ USD) *
                  </label>
                  <span className="text-[11px] font-semibold text-[#6d28a6]">Monto Libre</span>
                </div>

                <div className="relative">
                  <span className="absolute left-3.5 top-2.5 text-lg font-bold text-[#6d28a6] font-mono">
                    $
                  </span>
                  <input
                    id={customDepositInputId}
                    type="number"
                    min="0"
                    max={totalValue}
                    step="0.5"
                    value={customDeposit}
                    onChange={(e) => setCustomDeposit(Math.max(0, Number(e.target.value)))}
                    className="w-full pl-9 pr-4 py-2.5 text-lg font-bold font-mono text-[#1a1826] bg-[#f7f6fc] border border-[#cfcbe0] rounded-lg focus:ring-2 focus:ring-[#6d28a6]/25 focus:border-[#6d28a6] focus:outline-none"
                    placeholder="0.00"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {[10, 15, 20, 25, 30, 40, 50]
                    .filter((v) => v < totalValue)
                    .map((quickVal) => (
                      <button
                        key={quickVal}
                        type="button"
                        onClick={() => setCustomDeposit(quickVal)}
                        className={`px-2.5 py-1 text-xs rounded-md font-mono font-semibold transition-colors cursor-pointer ${
                          customDeposit === quickVal
                            ? 'bg-[#6d28a6] text-white'
                            : 'bg-[#f7f6fc] hover:bg-[#eeecf7] text-[#3e3a52] border border-[#dcd9ea]'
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
                        ? 'bg-[#217868] text-white'
                        : 'bg-[#ecf7f4] hover:bg-[#ddf1eb] text-[#186053] border border-[#bfe2d8]'
                    }`}
                  >
                    Total (${totalValue.toFixed(2)})
                  </button>
                </div>

                <div className="p-3 bg-[#1a1826] text-white rounded-lg flex items-center justify-between text-xs font-mono">
                  <div>
                    <span className="text-[#c4bfd6] block text-[10px] uppercase font-sans">Abono Hoy:</span>
                    <span className="text-base font-bold text-[#e9d5ff]">${depositPaid.toFixed(2)}</span>
                  </div>
                  <div className="text-right">
                    <span className="text-[#c4bfd6] block text-[10px] uppercase font-sans">Saldo al Retirar:</span>
                    <span className="text-base font-bold text-[#99f6e4]">${balanceDue.toFixed(2)}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Payment Methods Grid */}
            <div className="rounded-xl bg-white/95 backdrop-blur-md border border-[#dcd9ea] p-4 sm:p-5 space-y-4">
              <span className="block text-xs font-extrabold uppercase tracking-wider text-[#1a1826]">
                Forma de Pago Oficial & Comprobante
              </span>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {PAYMENT_METHODS_LIST.map((method, idx) => {
                  const isSelected = paymentMethod === method.id;
                  return (
                    <button
                      key={method.id}
                      type="button"
                      onClick={() => {
                        setPaymentMethod(method.id);
                        if (
                          !paymentReference ||
                          paymentReference.startsWith('TX-') ||
                          paymentReference.startsWith('DEU-') ||
                          paymentReference.startsWith('AHO-') ||
                          paymentReference.startsWith('MEGO-') ||
                          paymentReference.startsWith('JEP-') ||
                          paymentReference.startsWith('CAJA-')
                        ) {
                          setPaymentReference(method.placeholderTx);
                        }
                      }}
                      className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between gap-2 ${
                        isSelected
                          ? 'border-2 border-[#6d28a6] bg-[#6d28a6] text-white shadow-xs'
                          : 'border-[#dcd9ea] bg-[#f7f6fc] hover:bg-white text-[#1a1826]'
                      }`}
                    >
                      <div className="min-w-0">
                        <span
                          className={`text-[10px] font-mono block ${
                            isSelected ? 'text-[#e9d5ff]' : 'text-[#6d6882]'
                          }`}
                        >
                          #{idx + 1} · {method.bankLabel}
                        </span>
                        <span className="font-bold text-xs uppercase block tracking-wide truncate">
                          {method.name}
                        </span>
                        <span
                          className={`text-[11px] block mt-0.5 truncate ${
                            isSelected ? 'text-[#f4effc]' : 'text-[#544f69]'
                          }`}
                        >
                          {method.desc}
                        </span>
                      </div>
                      <div
                        className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                          isSelected
                            ? 'bg-white text-[#6d28a6]'
                            : 'bg-white border border-[#dcd9ea] text-transparent'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="p-3.5 bg-[#f7f6fc] rounded-xl border border-[#dcd9ea] space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor={paymentReferenceInputId}
                    className="text-xs font-bold text-[#1a1826] uppercase tracking-wide flex items-center gap-1.5"
                  >
                    <Receipt className="w-4 h-4 text-[#217868]" />
                    <span>Número de Transacción / Comprobante *:</span>
                  </label>
                  <span className="text-[11px] font-semibold text-[#186053] uppercase">
                    {PAYMENT_METHODS_LIST.find((p) => p.id === paymentMethod)?.bankLabel || 'Bancario'}
                  </span>
                </div>
                <input
                  id={paymentReferenceInputId}
                  type="text"
                  required
                  value={paymentReference}
                  onChange={(e) => setPaymentReference(e.target.value)}
                  placeholder={`Ej: ${PAYMENT_METHODS_LIST.find((p) => p.id === paymentMethod)?.placeholderTx || '123456789'}`}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#cfcbe0] rounded-lg focus:ring-2 focus:ring-[#217868]/25 focus:border-[#217868] focus:outline-none font-mono font-bold text-[#1a1826]"
                />
              </div>

              {/* Terms & Submit */}
              <div className="p-3.5 bg-[#fef7ec] rounded-xl border border-[#f3dfc1] text-xs text-[#3e3a52] space-y-2">
                <div className="flex items-center gap-2 font-bold text-[#9a5b13]">
                  <AlertTriangle className="w-4 h-4 text-[#9a5b13] shrink-0" />
                  <span>Condiciones Oficiales de la Nota de Pedido:</span>
                </div>
                <p className="text-[11px] leading-relaxed">{BAKERY_INFO.legalWarning}</p>
                <label className="flex items-center gap-2 pt-1 font-semibold text-[#1a1826] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={acceptedTerms}
                    onChange={(e) => setAcceptedTerms(e.target.checked)}
                    className="w-4 h-4 accent-[#6d28a6] rounded cursor-pointer"
                  />
                  <span className="text-xs">He leído y acepto los términos de anticipo y entrega.</span>
                </label>
              </div>

              <button
                type="submit"
                disabled={isProcessingPayment}
                className="w-full py-4 px-6 rounded-xl bg-[#6d28a6] hover:bg-[#561e85] active:scale-[0.99] text-white font-bold text-base flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-50 shadow-sm"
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
            </div>
          </div>
        )}

        {/* Bottom Order Metrics & Step Summary Strip (matching screenshot bottom-right summary strip) */}
        <div className="bg-white/95 backdrop-blur-md rounded-xl border border-[#dcd9ea] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shadow-xs">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#3e3a52] font-mono tabular-nums">
            <span className="font-bold text-[#1a1826]">
              {cakeCount} {cakeCount === 1 ? 'PASTEL' : 'PASTELES'} · {portions > 100 ? '+100' : portions} PORC.
            </span>
            <span aria-hidden="true" className="text-[#9b95ad]">·</span>
            <span>{selectedFillings.length} RELLENOS</span>
            <span aria-hidden="true" className="text-[#9b95ad]">·</span>
            <span className="font-bold text-[#6d28a6]">
              TOTAL ${totalValue.toFixed(2)} / ABONO ${depositPaid.toFixed(2)}
            </span>
          </div>

          <div className="flex items-center justify-end gap-2">
            {activeCategory !== 'financiero_pago' ? (
              <button
                type="button"
                onClick={() => setActiveCategory('financiero_pago')}
                className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-[#f4effc] hover:bg-[#e9dffb] text-[#6d28a6] border border-[#dfd2f4] text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Wallet className="w-3.5 h-3.5" />
                <span>Ir a Pago (${depositPaid.toFixed(2)})</span>
              </button>
            ) : (
              <span className="text-[11px] font-medium text-[#544f69]">
                Paso final listo para emitir nota oficial
              </span>
            )}
          </div>
        </div>
      </form>
        </div>
      </div>

      {/* Modal: Opción de enviar el recibo al WhatsApp del cliente al generar la nota oficial */}
      {completedOrderModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-[#1a1826]/55 backdrop-blur-xs animate-in fade-in duration-200 no-print">
          <div className="bg-white/95 backdrop-blur-lg rounded-t-3xl sm:rounded-2xl max-w-lg w-full max-h-[92vh] overflow-y-auto p-5 sm:p-6 pb-safe shadow-xl border border-[#cfcbe0] text-center relative animate-in zoom-in-95 duration-200">
            <div className="hidden sm:block absolute top-0 left-0 right-0 h-2 bg-[#6d28a6]" />
            <div className="w-10 h-1 bg-[#cfcbe0] rounded-full mx-auto mb-2 sm:hidden" />

            <button
              type="button"
              onClick={() => {
                if (canViewReceiptTab) {
                  onViewReceipt(completedOrderModal);
                }
                setCompletedOrderModal(null);
              }}
              className="absolute top-4 right-4 p-1.5 rounded-full text-[#6d6882] hover:text-[#1a1826] hover:bg-[#f5f4fa] transition-colors cursor-pointer"
              title={canViewReceiptTab ? 'Cerrar y ver nota de pedido' : 'Cerrar'}
            >
              <X className="w-5 h-5" />
            </button>

            <div className="w-16 h-16 mx-auto mt-2 mb-3 rounded-xl bg-[#f7f6fc] p-2 border border-[#dcd9ea] flex items-center justify-center">
              <BakeryLogo variant="icon" size="sm" />
            </div>

            <div className="text-[11px] font-bold uppercase tracking-wider text-[#186053]">
              ¡Nota de Pedido Oficial Generada!
            </div>

            <h3 className="font-serif-title text-2xl font-bold text-[#1a1826] mt-1">
              Nº {completedOrderModal.orderNumber}
            </h3>

            <p className="text-xs text-[#544f69] mt-1.5 leading-relaxed">
              El pedido para <strong>{completedOrderModal.customer.name}</strong> ha sido registrado en el sistema oficial con anticipo de{' '}
              <strong className="font-mono">${completedOrderModal.financials.depositPaid.toFixed(2)}</strong>.
            </p>

            {/* WhatsApp Option Card */}
            <div className="my-5 p-4 rounded-xl bg-[#ecf7f4] border border-[#bfe2d8] text-left space-y-2.5">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-full bg-[#217868] text-white flex items-center justify-center shrink-0">
                  <MessageCircle className="w-4 h-4" />
                </div>
                <div>
                  <span className="text-xs font-bold text-[#1a1826] block">
                    ¿Enviar recibo al WhatsApp del cliente?
                  </span>
                  <span className="text-[10px] text-[#186053]">
                    Envío instantáneo del comprobante digital y resumen oficial
                  </span>
                </div>
              </div>

              <div className="space-y-1 pt-1">
                <label className="block text-[10px] font-bold text-[#186053] uppercase tracking-wider">
                  Número de WhatsApp del Cliente:
                </label>
                <div className="relative">
                  <input
                    type="tel"
                    value={modalPhone}
                    onChange={(e) => setModalPhone(e.target.value)}
                    placeholder="Ej: 0995639050"
                    className="w-full px-3 py-2 bg-white border border-[#a7d6c8] rounded-lg text-xs font-mono font-bold text-[#1a1826] focus:ring-2 focus:ring-[#217868]/30 focus:outline-none"
                  />
                  <Phone className="w-3.5 h-3.5 text-[#217868] absolute right-3 top-2.5 pointer-events-none" />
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
                className="w-full py-3.5 px-4 bg-[#217868] hover:bg-[#186053] active:scale-[0.98] text-white font-bold text-sm rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                <Send className="w-4 h-4" />
                <span>Enviar Recibo al WhatsApp del Cliente</span>
              </button>

              <PosPrintOptionsPanel
                order={{
                  ...completedOrderModal,
                  customer: {
                    ...completedOrderModal.customer,
                    phone: modalPhone || completedOrderModal.customer.phone
                  }
                }}
              />

              <div className="p-3 bg-[#f7f6fc] border border-[#dcd9ea] rounded-xl text-left space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-[#1a1826] flex items-center gap-1.5">
                    <FileSpreadsheet className="w-4 h-4 text-[#186053] shrink-0" />
                    <span>Estado de Guardado</span>
                  </span>
                  {isFirestoreConnected ? (
                    <span className="text-[11px] font-bold text-[#186053] bg-[#ecf7f4] px-2 py-0.5 rounded border border-[#bfe2d8]">
                      En Base de Datos ✓
                    </span>
                  ) : (
                    <span className="text-[11px] font-semibold text-[#9a5b13] bg-[#fef7ec] px-2 py-0.5 rounded border border-[#f3dfc1]">
                      Solo sesión local
                    </span>
                  )}
                </div>

                {completedOrderModal.sheetsSynced ? (
                  <p className="text-[11px] text-[#186053] font-medium">
                    Respaldado automáticamente en Google Sheets (sin pasos adicionales).
                  </p>
                ) : (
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
                      if (!hasSheetsAccess) {
                        const ok = await handleGoogleLogin();
                        if (!ok) return;
                      }
                      const mirrored = await autoMirrorOrderToSheets(finalOrder);
                      if (mirrored) {
                        setCompletedOrderModal({ ...finalOrder, sheetsSynced: true });
                      }
                    }}
                    className="w-full py-2 px-3 bg-[#ecf7f4] hover:bg-[#ddf1eb] text-[#186053] border border-[#bfe2d8] font-bold text-xs rounded-lg transition-colors flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-[#217868]" />
                    <span>
                      {!hasSheetsAccess
                        ? 'Conectar Google y Respaldar en Sheets'
                        : 'Reintentar Respaldo en Google Sheets'}
                    </span>
                  </button>
                )}

                {syncStatusMessage && (
                  <p className="text-[11px] font-medium text-[#186053]">
                    {syncStatusMessage}
                  </p>
                )}
              </div>

              {canViewReceiptTab ? (
                <button
                  type="button"
                  onClick={() => {
                    onViewReceipt(completedOrderModal);
                    setCompletedOrderModal(null);
                  }}
                  className="w-full py-2.5 px-4 bg-[#f5f4fa] hover:bg-[#eeecf7] text-[#3e3a52] font-semibold text-xs rounded-xl transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <FileText className="w-4 h-4 text-[#6d6882]" />
                  <span>Ver Nota de Pedido Oficial (Talón Físico A4)</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setCompletedOrderModal(null)}
                  className="w-full py-2.5 px-4 bg-[#f5f4fa] hover:bg-[#eeecf7] text-[#3e3a52] font-semibold text-xs rounded-xl transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <span>Cerrar y Registrar Otro Pedido</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
