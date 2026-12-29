import { Order, DoughFlavor, CakeShape, PaymentMethod, OrderStatus } from '../types/order';

export const BAKERY_INFO = {
  name: 'La Viña Dulce',
  subtitle: 'Pastelería y Panadería',
  address: 'Loja, 18 de Noviembre 211-11 y Mercadillo',
  city: 'Loja, Ecuador',
  phone: '0995639050',
  whatsappUrl: 'https://wa.me/593995639050',
  legalWarning: 'CUALQUIER CAMBIO DE PEDIDO MÁXIMO CON 24 HORAS DE ANTICIPACIÓN EN CASO DE ANULAR SU PEDIDO, EL CLIENTE PERDERÁ UN VALOR DE $5.00 DE SU ANTICIPO. PRECAUCIÓN: ALGUNOS PASTELES PUEDEN CONTENER EN SU INTERIOR PALILLOS DE SOPORTE. ALGUNOS PASTELES NO SE DESPACHAN CON CAJAS.',
  acceptedPaymentMethods: 'PAGUE CON: EFECTIVO, AHORITA BANCO DE LOJA, DE UNA BANCO PICHINCHA, PAGO MEGO O JEP FAST'
};

export const PAYMENT_METHODS_LIST: { id: PaymentMethod; name: string; bankLabel: string; desc: string; placeholderTx: string }[] = [
  { id: 'efectivo', name: 'EFECTIVO', bankLabel: 'Caja Taller', desc: 'Pago directo en mostrador', placeholderTx: 'CAJA-004128' },
  { id: 'ahorita', name: 'AHORITA BANCO DE LOJA', bankLabel: 'Banco de Loja', desc: 'Transferencia / QR Ahorita!', placeholderTx: 'AHO-981240' },
  { id: 'deuna', name: 'DE UNA BANCO PICHINCHA', bankLabel: 'Banco Pichincha', desc: 'App Deuna! o QR Pichincha', placeholderTx: 'DEU-772910' },
  { id: 'pago_mego', name: 'PAGO MEGO', bankLabel: 'Coop. Mego', desc: 'Transferencia directa CoopMego', placeholderTx: 'MEGO-491204' },
  { id: 'jep_fast', name: 'JEP FAST', bankLabel: 'Coop. JEP', desc: 'Canal digital JEP Fast', placeholderTx: 'JEP-330192' },
];

export const CAKE_IMAGES = {
  chocolate: '/src/assets/images/cake_chocolate_truffle_1791899773810.jpg',
  vanilla: '/src/assets/images/cake_vanilla_floral_1791899774042.jpg',
  birthdayTopper: '/src/assets/images/cake_red_velvet_topper_1791899774886.jpg',
  workshop: '/src/assets/images/bakery_workshop_artisan_1791899775815.jpg',
};

export const OCCASIONS = [
  'Cumpleaños Infantil',
  'Cumpleaños Adulto',
  'Bautizo',
  'Primera Comunión',
  'Boda / Matrimonio',
  'Baby Shower',
  'Aniversario',
  'Graduación',
  'Quinceañera',
  'Evento Corporativo',
  'Otro Motivo Especial'
];

// Dough flavors: Vainilla, Chocolate, Mixta, and Otra (con especificación)
export const DOUGH_FLAVORS: { id: DoughFlavor; name: string; pricePerPortion: number; description: string }[] = [
  { id: 'Vainilla', name: 'Vainilla', pricePerPortion: 1.40, description: 'Bizcocho clásico y suave perfumado con vainilla pura' },
  { id: 'Chocolate', name: 'Chocolate', pricePerPortion: 1.50, description: 'Bizcocho húmedo e intenso de cacao fino artesanal' },
  { id: 'Mixta', name: 'Mixta', pricePerPortion: 1.45, description: 'Deliciosa combinación de bizcocho de vainilla y chocolate' },
  { id: 'Otra', name: 'Otra (Especifique)', pricePerPortion: 1.50, description: 'Sabor especial personalizado (Red Velvet, Zanahoria, Naranja, etc.)' },
];

export const CAKE_SHAPES: { id: CakeShape; name: string }[] = [
  { id: 'Redondo', name: 'Redondo' },
  { id: 'Cuadrado', name: 'Cuadrado' },
  { id: 'Rectangular', name: 'Rectangular' },
  { id: 'Pisos', name: 'Pisos' },
  { id: 'Corazón', name: 'Corazón' },
];

// Specific fillings requested: Manjar, Gelatina, Durazno, CREMA MOCCA, Otros especifique
export const AVAILABLE_FILLINGS = [
  { id: 'manjar', name: 'Manjar', tag: 'Clásico Lojano' },
  { id: 'gelatina', name: 'Gelatina', tag: 'Refrescante' },
  { id: 'durazno', name: 'Durazno', tag: 'Fruta Selecta' },
  { id: 'crema_mocca', name: 'CREMA MOCCA', tag: 'Especial Café & Cacao' },
  { id: 'otros', name: 'Otros (Especifique)', tag: 'Personalizado' },
];

// Exact list of suggested molds requested
export const SUGGESTED_MOLDS = [
  'Molde 5',
  'Molde 6',
  'Molde 8',
  'Molde 10',
  'Molde 12',
  'Molde 16',
  'Molde 20',
  'Molde 30',
  'Molde 16 cuadrado',
  'Molde 16 cuadrado 1 relleno',
  'Molde 25 rectangular',
  'Molde 30 rectangular',
  'Molde 40 rectangular',
  'Molde 50 rectangular',
  'Molde 50 1 relleno',
  'Plancha entera',
  'Otro especifique',
] as const;

// Portions in ranges of 5 from 5 up to more than 100
export const PORTION_OPTIONS = [
  5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 85, 90, 95, 100, 105
];

export const STATUS_LABELS: Record<string, { label: string; description: string; step: number; colorClass: string }> = {
  recibido: {
    label: 'Nota Registrada',
    description: 'Pedido recibido en el sistema de La Viña Dulce',
    step: 1,
    colorClass: 'text-[#6d28a6] bg-[#f4effc] border-[#dfd2f4]'
  },
  anticipo_confirmado: {
    label: 'Anticipo Confirmado',
    description: 'Abono validado y reserva confirmada en taller',
    step: 2,
    colorClass: 'text-[#186053] bg-[#ecf7f4] border-[#bfe2d8]'
  },
  en_produccion: {
    label: 'En Producción',
    description: 'Pedido en proceso activo de elaboración en taller',
    step: 3,
    colorClass: 'text-[#92400e] bg-[#fef3c7] border-[#fde68a]'
  },
  en_horneado: {
    label: 'En Horneado',
    description: 'Preparando masa artesanal y bizcochuelo en el horno',
    step: 3,
    colorClass: 'text-[#92400e] bg-[#fef3c7] border-[#fde68a]'
  },
  en_decoracion: {
    label: 'En Decoración',
    description: 'Aplicando rellenos, cubierta, topper y detalles solicitados',
    step: 4,
    colorClass: 'text-[#6d28a6] bg-[#f4effc] border-[#dfd2f4]'
  },
  control_calidad: {
    label: 'Control de Calidad',
    description: 'Inspección final de acabados, refrigeración y empaque seguro',
    step: 5,
    colorClass: 'text-[#334155] bg-[#f1f5f9] border-[#cbd5e1]'
  },
  listo_despacho: {
    label: 'Listo',
    description: 'Listo en mostrador de Loja para retiro del cliente',
    step: 6,
    colorClass: 'text-[#166534] bg-[#dcfce7] border-[#bbf7d0]'
  },
  entregado: {
    label: 'Entregado con Éxito',
    description: 'Pastel entregado al cliente satisfecho',
    step: 7,
    colorClass: 'text-stone-700 bg-stone-100 border-stone-200'
  },
  cancelado: {
    label: 'Anulado',
    description: 'Pedido anulado con constancia de motivo y vendedor',
    step: 0,
    colorClass: 'text-rose-800 bg-rose-50 border-rose-200'
  }
};

export const IN_PRODUCTION_OR_READY_STATUSES: OrderStatus[] = [
  'en_produccion',
  'en_horneado',
  'en_decoracion',
  'control_calidad',
  'listo_despacho',
];

export function isOrderInProductionOrReady(status: OrderStatus): boolean {
  return IN_PRODUCTION_OR_READY_STATUSES.includes(status);
}

export const INITIAL_ORDERS: Order[] = [];

