import {
  getFirestore,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  setDoc,
  updateDoc,
  collection,
  query,
  where,
  onSnapshot,
  serverTimestamp,
  writeBatch,
  Timestamp,
  Unsubscribe,
} from 'firebase/firestore';
import { User } from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import { app, auth } from './googleAuth';
import { Order, OrderStatus, DoughFlavor, CakeShape, PaymentMethod, OrderChangeLog } from '../types/order';
import { UserRole } from './sessionAuth';
import { isOrderInProductionOrReady } from '../data/constants';
import { calculateAutomaticCakePrice } from '../utils/pricing';
import { SheetConfig } from './googleSheets';

export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const ADMIN_EMAIL = 'geomunoz@gmail.com';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();

function clampString(val: unknown, maxLen: number, fallback = ''): string {
  const s = typeof val === 'string' ? val.trim() : String(val ?? '').trim();
  const effective = s || fallback;
  return effective.slice(0, maxLen);
}

function sanitizeOrderId(raw: string): string {
  const cleaned = (raw || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  return cleaned || `ord-${Date.now()}`;
}

function sanitizeOrderNumber(raw: string): string {
  const cleaned = (raw || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32);
  return cleaned || String(Date.now()).slice(-9);
}

function sanitizeDeliveryDate(raw: string): string {
  const val = (raw || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(val)) return val;
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function sanitizeDough(val: DoughFlavor): DoughFlavor {
  const allowed: DoughFlavor[] = ['Vainilla', 'Chocolate', 'Mixta', 'Otra'];
  return allowed.includes(val) ? val : 'Vainilla';
}

function sanitizeShape(val: CakeShape): CakeShape {
  const allowed: CakeShape[] = ['Redondo', 'Cuadrado', 'Rectangular', 'Pisos', 'Corazón'];
  return allowed.includes(val) ? val : 'Redondo';
}

function sanitizePaymentMethod(val: PaymentMethod): PaymentMethod {
  const allowed: PaymentMethod[] = ['efectivo', 'ahorita', 'deuna', 'pago_mego', 'jep_fast'];
  return allowed.includes(val) ? val : 'efectivo';
}

function sanitizeStatusHistory(history: Order['statusHistory']): Order['statusHistory'] {
  const base =
    Array.isArray(history) && history.length > 0
      ? history
      : [
          {
            status: 'recibido' as OrderStatus,
            timestamp: new Date().toISOString().replace('T', ' ').slice(0, 16),
            comment: 'Pedido registrado.',
            updatedBy: 'Sistema',
          },
        ];

  return base.slice(-30).map((entry) => ({
    status: entry.status,
    timestamp: clampString(entry.timestamp, 40, new Date().toISOString().slice(0, 16)),
    comment: clampString(entry.comment, 300, 'Actualización de estado'),
    updatedBy: clampString(entry.updatedBy, 120, 'Sistema'),
  }));
}

function sanitizeHistorialCambios(logs: OrderChangeLog[] | undefined): OrderChangeLog[] {
  if (!Array.isArray(logs)) return [];
  return logs.slice(-50).map((entry) => ({
    fechaHora: clampString(entry.fechaHora, 40, new Date().toISOString().replace('T', ' ').slice(0, 19)),
    usuarioNombre: clampString(entry.usuarioNombre, 120, 'Usuario'),
    usuarioRol: clampString(entry.usuarioRol, 40, 'vendedor'),
    cambios: (Array.isArray(entry.cambios) ? entry.cambios : [])
      .slice(0, 20)
      .map((c) => clampString(c, 220))
      .filter(Boolean),
    resumen: clampString(entry.resumen, 500, 'Edición de pedido'),
  }));
}

export function formatExactLocalDateTime(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${y}-${m}-${day} ${hh}:${mm}:${ss}`;
}

function formatShortDateDiff(dateStr: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr || 'Sin fecha';
  const [, m, d] = dateStr.split('-');
  return `${d}/${m}`;
}

export function buildFirestoreOrderCreatePayload(order: Order, user: User) {
  const orderNumber = sanitizeOrderNumber(order.orderNumber);
  const nowLabel = new Date().toISOString().replace('T', ' ').slice(0, 16);

  const cakePayload: Record<string, unknown> = {
    occasion: clampString(order.cake.occasion, 100, 'Pedido Personalizado'),
    cakeCount: Math.min(100, Math.max(1, Number(order.cake.cakeCount) || 1)),
    portions: Math.min(2000, Math.max(1, Number(order.cake.portions) || 5)),
    moldType: clampString(order.cake.moldType, 240, 'Estándar'),
    dough: sanitizeDough(order.cake.dough),
    shape: sanitizeShape(order.cake.shape),
    fillings: (Array.isArray(order.cake.fillings) ? order.cake.fillings : [])
      .slice(0, 10)
      .map((f) => clampString(f, 100))
      .filter(Boolean),
    hasEdiblePaper: Boolean(order.cake.hasEdiblePaper),
    hasTopper: Boolean(order.cake.hasTopper),
    decorationNotes: clampString(order.cake.decorationNotes, 1000, ''),
    cakeMessage: clampString(order.cake.cakeMessage, 300, ''),
  };

  if (order.cake.customMoldText?.trim()) {
    cakePayload.customMoldText = clampString(order.cake.customMoldText, 200);
  }
  if (order.cake.customDoughText?.trim()) {
    cakePayload.customDoughText = clampString(order.cake.customDoughText, 160);
  }
  if (order.cake.customFillingText?.trim()) {
    cakePayload.customFillingText = clampString(order.cake.customFillingText, 200);
  }
  if (order.cake.topperText?.trim()) {
    cakePayload.topperText = clampString(order.cake.topperText, 160);
  }
  if (typeof order.cake.hasCustomTopper === 'boolean') {
    cakePayload.hasCustomTopper = order.cake.hasCustomTopper;
  }
  if (order.cake.customTopperText?.trim()) {
    cakePayload.customTopperText = clampString(order.cake.customTopperText, 200);
  }

  const totalValue = Math.min(100000, Math.max(0, Number(order.financials.totalValue) || 0));
  const depositPaid = Math.min(100000, Math.max(0, Number(order.financials.depositPaid) || 0));
  const balanceDue = Math.min(100000, Math.max(0, Number(order.financials.balanceDue) || 0));

  const financialsPayload: Record<string, unknown> = {
    totalValue,
    depositPaid,
    balanceDue,
    currency: 'USD',
    paymentMethod: sanitizePaymentMethod(order.financials.paymentMethod),
    isPaidInFull: Boolean(order.financials.isPaidInFull),
  };
  if (order.financials.paymentReference?.trim()) {
    financialsPayload.paymentReference = clampString(order.financials.paymentReference, 100);
  }

  const payload: Record<string, unknown> = {
    orderNumber,
    createdByUid: user.uid,
    customer: {
      name: clampString(order.customer.name, 160, 'Cliente'),
      idNumber: clampString(order.customer.idNumber, 40, 'Consumidor Final'),
      phone: clampString(order.customer.phone, 40, '0000000000'),
      address: clampString(order.customer.address, 240, 'Retiro en tienda'),
    },
    cake: cakePayload,
    deliveryDate: sanitizeDeliveryDate(order.deliveryDate),
    deliveryTime: clampString(order.deliveryTime, 10, '15:00'),
    deliveryType: order.deliveryType === 'delivery' ? 'delivery' : 'pickup',
    financials: financialsPayload,
    status: order.status === 'cancelado' ? 'recibido' : order.status,
    statusHistory: sanitizeStatusHistory(order.statusHistory),
    createdAt: clampString(order.createdAt, 40, nowLabel),
    updatedAt: clampString(order.updatedAt, 40, nowLabel),
    serverCreatedAt: serverTimestamp(),
    serverUpdatedAt: serverTimestamp(),
    sheetsSynced: Boolean(order.sheetsSynced),
  };

  if (user.email) {
    payload.createdByEmail = clampString(user.email, 160);
  }
  if (order.vendedor?.trim()) {
    payload.vendedor = clampString(order.vendedor, 120);
  }
  if (order.notes?.trim()) {
    payload.notes = clampString(order.notes, 1000);
  }
  if (order.sheetsSyncedAt?.trim()) {
    payload.sheetsSyncedAt = clampString(order.sheetsSyncedAt, 40);
  }

  return { docId: sanitizeOrderId(order.id || `ord-${orderNumber}`), payload };
}

function docToOrder(id: string, data: Record<string, unknown>): Order {
  const customer = (data.customer as Order['customer']) || {
    name: 'Cliente',
    idNumber: 'Consumidor Final',
    phone: '',
    address: '',
  };
  const cake = (data.cake as Order['cake']) || {
    occasion: 'Pedido Personalizado',
    cakeCount: 1,
    portions: 20,
    moldType: 'Estándar',
    dough: 'Vainilla',
    shape: 'Redondo',
    fillings: [],
    hasEdiblePaper: false,
    hasTopper: false,
    decorationNotes: '',
    cakeMessage: '',
  };
  const financials = (data.financials as Order['financials']) || {
    totalValue: 0,
    depositPaid: 0,
    balanceDue: 0,
    currency: 'USD',
    paymentMethod: 'efectivo',
    isPaidInFull: false,
  };

  return {
    id,
    orderNumber: String(data.orderNumber || id),
    customer,
    cake,
    deliveryDate: String(data.deliveryDate || ''),
    deliveryTime: String(data.deliveryTime || ''),
    deliveryType: data.deliveryType === 'delivery' ? 'delivery' : 'pickup',
    financials,
    status: (data.status as OrderStatus) || 'recibido',
    statusHistory: Array.isArray(data.statusHistory)
      ? (data.statusHistory as Order['statusHistory'])
      : [],
    historial_cambios: (() => {
      const explicit = Array.isArray(data.historial_cambios)
        ? (data.historial_cambios as OrderChangeLog[])
        : [];
      const rawHistory = Array.isArray(data.statusHistory)
        ? (data.statusHistory as Order['statusHistory'])
        : [];
      const parsedFromStatus: OrderChangeLog[] = [];
      for (const st of rawHistory) {
        if (st && typeof st.comment === 'string' && st.comment.startsWith('[EDICIÓN ')) {
          const match = st.comment.match(/^\[EDICIÓN ([^\]]+)\]\s*(.*)$/);
          const rol = match?.[1]?.trim() || 'admin';
          const resumen = match?.[2]?.trim() || st.comment;
          parsedFromStatus.push({
            fechaHora: String(st.timestamp || ''),
            usuarioNombre: String(st.updatedBy || 'Usuario'),
            usuarioRol: rol,
            cambios: resumen.split(' | ').map((s) => s.trim()).filter(Boolean),
            resumen,
          });
        }
      }
      if (parsedFromStatus.length === 0) return explicit;
      const seen = new Set(explicit.map((e) => `${e.fechaHora}|${e.resumen}`));
      const merged = [...explicit];
      for (const p of parsedFromStatus) {
        const key = `${p.fechaHora}|${p.resumen}`;
        if (!seen.has(key)) {
          merged.push(p);
          seen.add(key);
        }
      }
      return merged;
    })(),
    createdAt: String(data.createdAt || ''),
    updatedAt: String(data.updatedAt || ''),
    vendedor: typeof data.vendedor === 'string' ? data.vendedor : undefined,
    cancellationReason:
      typeof data.cancellationReason === 'string' ? data.cancellationReason : undefined,
    cancelledBy: typeof data.cancelledBy === 'string' ? data.cancelledBy : undefined,
    cancelledAt: typeof data.cancelledAt === 'string' ? data.cancelledAt : undefined,
    notes: typeof data.notes === 'string' ? data.notes : undefined,
    createdByUid: typeof data.createdByUid === 'string' ? data.createdByUid : undefined,
    createdByEmail: typeof data.createdByEmail === 'string' ? data.createdByEmail : undefined,
    sheetsSynced: Boolean(data.sheetsSynced),
    sheetsSyncedAt: typeof data.sheetsSyncedAt === 'string' ? data.sheetsSyncedAt : undefined,
    sheetsRowError: typeof data.sheetsRowError === 'string' ? data.sheetsRowError : undefined,
  };
}

export function isUserBootstrappedAdmin(user: User | null): boolean {
  return Boolean(
    user &&
      user.emailVerified &&
      user.email &&
      user.email.toLowerCase() === ADMIN_EMAIL.toLowerCase()
  );
}

export function subscribeOrders(
  user: User,
  onOrders: (orders: Order[]) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  const ordersRef = collection(db, 'orders');
  const q = isUserBootstrappedAdmin(user)
    ? ordersRef
    : query(ordersRef, where('createdByUid', '==', user.uid));

  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) => docToOrder(d.id, d.data() as Record<string, unknown>));
      list.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      onOrders(list);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, 'orders');
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) {
          onError(wrapped);
        } else {
          throw wrapped;
        }
      }
    }
  );
}

export async function createOrderInFirestore(order: Order, user: User): Promise<Order> {
  const { docId, payload } = buildFirestoreOrderCreatePayload(order, user);
  const path = `orders/${docId}`;
  try {
    await setDoc(doc(db, 'orders', docId), payload);
    return {
      ...order,
      id: docId,
      orderNumber: String(payload.orderNumber),
      createdByUid: user.uid,
      createdByEmail: user.email || undefined,
      sheetsSynced: Boolean(payload.sheetsSynced),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateOrderStatusInFirestore(
  order: Order,
  newStatus: OrderStatus,
  comment: string,
  updatedBy: string
): Promise<void> {
  const docId = sanitizeOrderId(order.id);
  const path = `orders/${docId}`;
  const nowStr = new Date().toISOString().replace('T', ' ').slice(0, 16);
  const updatedLogs = sanitizeStatusHistory([
    ...order.statusHistory,
    {
      status: newStatus,
      timestamp: nowStr,
      comment,
      updatedBy,
    },
  ]);

  try {
    await updateDoc(doc(db, 'orders', docId), {
      status: newStatus,
      statusHistory: updatedLogs,
      updatedAt: nowStr,
      serverUpdatedAt: serverTimestamp(),
      sheetsSynced: false,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function cancelOrderInFirestore(
  order: Order,
  reason: string,
  cancelledBy: string,
  cancelledAt: string
): Promise<void> {
  const docId = sanitizeOrderId(order.id);
  const path = `orders/${docId}`;
  const cleanReason = clampString(reason, 500);
  const cleanBy = clampString(cancelledBy, 120, 'Administrador');
  const cleanAt = clampString(cancelledAt, 40, new Date().toISOString().replace('T', ' ').slice(0, 16));

  const updatedLogs = sanitizeStatusHistory([
    ...order.statusHistory,
    {
      status: 'cancelado',
      timestamp: cleanAt,
      comment: `Pedido anulado: ${cleanReason}`,
      updatedBy: cleanBy,
    },
  ]);

  try {
    await updateDoc(doc(db, 'orders', docId), {
      status: 'cancelado',
      cancellationReason: cleanReason,
      cancelledBy: cleanBy,
      cancelledAt: cleanAt,
      statusHistory: updatedLogs,
      updatedAt: cleanAt,
      serverUpdatedAt: serverTimestamp(),
      sheetsSynced: false,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export interface OrderEditInput {
  customerName: string;
  customerIdNumber: string;
  customerPhone: string;
  deliveryDate: string;
  deliveryTime: string;
  occasion: string;
  dough: DoughFlavor;
  customDoughText?: string;
  shape: CakeShape;
  cakeCount: number;
  portions: number;
  moldType: string;
  fillings: string[];
  hasEdiblePaper: boolean;
  hasTopper: boolean;
  cakeMessage: string;
  decorationNotes: string;
  totalValue: number;
  depositPaid: number;
  paymentMethod: PaymentMethod;
  paymentReference?: string;
  notes?: string;
}

export function computeOrderEditDiff(original: Order, next: OrderEditInput): string[] {
  const changes: string[] = [];

  if (original.customer.name.trim() !== next.customerName.trim()) {
    changes.push(`Cliente: ${original.customer.name || '—'} -> ${next.customerName.trim()}`);
  }
  if ((original.customer.idNumber || '').trim() !== next.customerIdNumber.trim()) {
    changes.push(`RUC/CI: ${original.customer.idNumber || '—'} -> ${next.customerIdNumber.trim() || '—'}`);
  }
  if (original.customer.phone.trim() !== next.customerPhone.trim()) {
    changes.push(`Teléfono: ${original.customer.phone || '—'} -> ${next.customerPhone.trim()}`);
  }
  if (original.deliveryDate !== next.deliveryDate) {
    changes.push(
      `Fecha: ${formatShortDateDiff(original.deliveryDate)} -> ${formatShortDateDiff(next.deliveryDate)}`
    );
  }
  if (original.deliveryTime !== next.deliveryTime) {
    changes.push(`Hora: ${original.deliveryTime || '—'} -> ${next.deliveryTime}`);
  }
  if (original.cake.occasion !== next.occasion) {
    changes.push(`Motivo: ${original.cake.occasion} -> ${next.occasion}`);
  }
  const origDough = original.cake.dough === 'Otra' ? (original.cake.customDoughText || 'Otra') : original.cake.dough;
  const nextDough = next.dough === 'Otra' ? (next.customDoughText?.trim() || 'Otra') : next.dough;
  if (origDough !== nextDough) {
    changes.push(`Producto/Masa: ${origDough} -> ${nextDough}`);
  }
  if (original.cake.shape !== next.shape) {
    changes.push(`Forma: ${original.cake.shape} -> ${next.shape}`);
  }
  if (Number(original.cake.cakeCount) !== Number(next.cakeCount)) {
    changes.push(`Cantidad: ${original.cake.cakeCount} -> ${next.cakeCount}`);
  }
  if (Number(original.cake.portions) !== Number(next.portions)) {
    changes.push(`Tamaño/Porciones: ${original.cake.portions}p -> ${next.portions}p`);
  }
  if ((original.cake.moldType || '').trim() !== next.moldType.trim()) {
    changes.push(`Molde: ${original.cake.moldType || '—'} -> ${next.moldType.trim()}`);
  }
  const origFillings = (original.cake.fillings || []).join(', ');
  const nextFillings = (next.fillings || []).join(', ');
  if (origFillings !== nextFillings) {
    changes.push(`Rellenos: ${origFillings || 'Ninguno'} -> ${nextFillings || 'Ninguno'}`);
  }
  if (Boolean(original.cake.hasEdiblePaper) !== Boolean(next.hasEdiblePaper)) {
    changes.push(`Papel comestible: ${original.cake.hasEdiblePaper ? 'Sí' : 'No'} -> ${next.hasEdiblePaper ? 'Sí' : 'No'}`);
  }
  if (Boolean(original.cake.hasTopper) !== Boolean(next.hasTopper)) {
    changes.push(`Topper: ${original.cake.hasTopper ? 'Sí' : 'No'} -> ${next.hasTopper ? 'Sí' : 'No'}`);
  }
  if ((original.cake.cakeMessage || '').trim() !== next.cakeMessage.trim()) {
    changes.push(`Mensaje: "${original.cake.cakeMessage || '—'}" -> "${next.cakeMessage.trim() || '—'}"`);
  }
  if ((original.cake.decorationNotes || '').trim() !== next.decorationNotes.trim()) {
    changes.push('Decoración actualizada');
  }
  const origTotal = Number(original.financials.totalValue || 0);
  const nextTotal = Number(next.totalValue || 0);
  if (Math.abs(origTotal - nextTotal) > 0.001) {
    changes.push(`Precio Total: $${origTotal.toFixed(2)} -> $${nextTotal.toFixed(2)}`);
  }
  const origDeposit = Number(original.financials.depositPaid || 0);
  const nextDeposit = Number(next.depositPaid || 0);
  if (Math.abs(origDeposit - nextDeposit) > 0.001) {
    changes.push(`Abono: $${origDeposit.toFixed(2)} -> $${nextDeposit.toFixed(2)}`);
  }
  const origBalance = Number(original.financials.balanceDue || 0);
  const nextBalance = Number(Math.max(0, nextTotal - nextDeposit).toFixed(2));
  if (Math.abs(origBalance - nextBalance) > 0.001) {
    changes.push(`Saldo: $${origBalance.toFixed(2)} -> $${nextBalance.toFixed(2)}`);
  }
  if (original.financials.paymentMethod !== next.paymentMethod) {
    changes.push(`Pago: ${original.financials.paymentMethod} -> ${next.paymentMethod}`);
  }
  if ((original.financials.paymentReference || '').trim() !== (next.paymentReference || '').trim()) {
    changes.push(`Comprobante: ${original.financials.paymentReference || '—'} -> ${(next.paymentReference || '').trim() || '—'}`);
  }
  if ((original.notes || '').trim() !== (next.notes || '').trim()) {
    changes.push('Notas actualizadas');
  }

  return changes;
}

export async function updateOrderDetailsInFirestore(
  originalOrder: Order,
  rawPatch: OrderEditInput,
  editor: { nombre: string; rol: UserRole }
): Promise<Order> {
  if (editor.rol === 'produccion') {
    throw new Error('El rol Producción no tiene permisos para editar pedidos.');
  }

  const isLockedForVendedor =
    editor.rol === 'vendedor' &&
    (isOrderInProductionOrReady(originalOrder.status) || originalOrder.status === 'entregado');

  // Enforce role & status constraints defensively before computing diff / writing
  const effectivePatch: OrderEditInput = isLockedForVendedor
    ? {
        ...rawPatch,
        deliveryDate: originalOrder.deliveryDate,
        deliveryTime: originalOrder.deliveryTime,
        occasion: originalOrder.cake.occasion,
        dough: originalOrder.cake.dough,
        customDoughText: originalOrder.cake.customDoughText,
        shape: originalOrder.cake.shape,
        cakeCount: originalOrder.cake.cakeCount,
        portions: originalOrder.cake.portions,
        moldType: originalOrder.cake.moldType,
        fillings: originalOrder.cake.fillings,
        hasEdiblePaper: originalOrder.cake.hasEdiblePaper,
        totalValue: originalOrder.financials.totalValue,
      }
    : editor.rol === 'vendedor'
      ? {
          ...rawPatch,
          totalValue: calculateAutomaticCakePrice({
            dough: rawPatch.dough,
            portions: rawPatch.portions,
            hasEdiblePaper: rawPatch.hasEdiblePaper,
          }),
        }
      : rawPatch;

  const cleanTotal = Number(Math.min(100000, Math.max(0, Number(effectivePatch.totalValue) || 0)).toFixed(2));
  const cleanDeposit = Number(Math.min(100000, Math.max(0, Number(effectivePatch.depositPaid) || 0)).toFixed(2));
  const balanceDue = Number(Math.max(0, cleanTotal - cleanDeposit).toFixed(2));
  const isPaidInFull = balanceDue <= 0;

  const cambios = computeOrderEditDiff(originalOrder, {
    ...effectivePatch,
    totalValue: cleanTotal,
    depositPaid: cleanDeposit,
  });

  const exactNow = formatExactLocalDateTime(new Date());
  const shortNow = exactNow.slice(0, 16);

  const newChangeLog: OrderChangeLog = {
    fechaHora: exactNow,
    usuarioNombre: clampString(editor.nombre, 120, 'Usuario'),
    usuarioRol: editor.rol,
    cambios: cambios.length > 0 ? cambios : ['Actualización de ficha del pedido'],
    resumen:
      cambios.length > 0
        ? clampString(cambios.join(' | '), 500)
        : 'Actualización de ficha del pedido',
  };

  const nextHistorialCambios = sanitizeHistorialCambios([
    ...(originalOrder.historial_cambios || []),
    newChangeLog,
  ]);

  const nextCustomer: Order['customer'] = {
    name: clampString(effectivePatch.customerName, 160, originalOrder.customer.name || 'Cliente'),
    idNumber: clampString(effectivePatch.customerIdNumber, 40, originalOrder.customer.idNumber || 'Consumidor Final'),
    phone: clampString(effectivePatch.customerPhone, 40, originalOrder.customer.phone || '0000000000'),
    address: clampString(originalOrder.customer.address, 240, 'Retiro en tienda'),
  };

  const nextCake: Record<string, unknown> = {
    occasion: clampString(
      effectivePatch.occasion,
      100,
      originalOrder.cake.occasion || 'Pedido Personalizado'
    ),
    cakeCount: Math.min(100, Math.max(1, Number(effectivePatch.cakeCount) || 1)),
    portions: Math.min(2000, Math.max(1, Number(effectivePatch.portions) || 5)),
    moldType: clampString(effectivePatch.moldType, 240, 'Estándar'),
    dough: sanitizeDough(effectivePatch.dough),
    shape: sanitizeShape(effectivePatch.shape),
    fillings: (Array.isArray(effectivePatch.fillings) ? effectivePatch.fillings : [])
      .slice(0, 10)
      .map((f) => clampString(f, 100))
      .filter(Boolean),
    hasEdiblePaper: Boolean(effectivePatch.hasEdiblePaper),
    hasTopper: Boolean(effectivePatch.hasTopper),
    decorationNotes: clampString(effectivePatch.decorationNotes, 1000, ''),
    cakeMessage: clampString(effectivePatch.cakeMessage, 300, ''),
  };
  if (effectivePatch.dough === 'Otra' && effectivePatch.customDoughText?.trim()) {
    nextCake.customDoughText = clampString(effectivePatch.customDoughText, 160);
  }
  if (originalOrder.cake.customMoldText?.trim()) {
    nextCake.customMoldText = clampString(originalOrder.cake.customMoldText, 200);
  }
  if (originalOrder.cake.customFillingText?.trim()) {
    nextCake.customFillingText = clampString(originalOrder.cake.customFillingText, 200);
  }
  if (typeof originalOrder.cake.hasCustomTopper === 'boolean') {
    nextCake.hasCustomTopper = originalOrder.cake.hasCustomTopper;
  }
  if (originalOrder.cake.customTopperText?.trim()) {
    nextCake.customTopperText = clampString(originalOrder.cake.customTopperText, 200);
  }

  const nextFinancials: Record<string, unknown> = {
    totalValue: cleanTotal,
    depositPaid: cleanDeposit,
    balanceDue,
    currency: 'USD',
    paymentMethod: sanitizePaymentMethod(effectivePatch.paymentMethod),
    isPaidInFull,
  };
  if (effectivePatch.paymentReference?.trim()) {
    nextFinancials.paymentReference = clampString(effectivePatch.paymentReference, 100);
  }

  const cleanDeliveryDate = sanitizeDeliveryDate(effectivePatch.deliveryDate);
  const cleanDeliveryTime = clampString(effectivePatch.deliveryTime, 10, originalOrder.deliveryTime || '15:00');
  const cleanNotes = clampString(effectivePatch.notes, 1000, '');

  const docId = sanitizeOrderId(originalOrder.id);
  const path = `orders/${docId}`;

  const updatedOrderObj: Order = {
    ...originalOrder,
    id: docId,
    customer: nextCustomer,
    cake: {
      ...originalOrder.cake,
      occasion: String(nextCake.occasion),
      cakeCount: Number(nextCake.cakeCount),
      portions: Number(nextCake.portions),
      moldType: String(nextCake.moldType),
      dough: sanitizeDough(effectivePatch.dough),
      customDoughText:
        effectivePatch.dough === 'Otra' ? effectivePatch.customDoughText?.trim() : undefined,
      shape: sanitizeShape(effectivePatch.shape),
      fillings: (nextCake.fillings as string[]) || [],
      hasEdiblePaper: Boolean(effectivePatch.hasEdiblePaper),
      hasTopper: Boolean(effectivePatch.hasTopper),
      decorationNotes: String(nextCake.decorationNotes),
      cakeMessage: String(nextCake.cakeMessage),
    },
    deliveryDate: cleanDeliveryDate,
    deliveryTime: cleanDeliveryTime,
    financials: {
      totalValue: cleanTotal,
      depositPaid: cleanDeposit,
      balanceDue,
      currency: 'USD',
      paymentMethod: sanitizePaymentMethod(effectivePatch.paymentMethod),
      paymentReference: effectivePatch.paymentReference?.trim() || undefined,
      isPaidInFull,
    },
    notes: cleanNotes || undefined,
    updatedAt: shortNow,
    historial_cambios: nextHistorialCambios,
    sheetsSynced: false,
  };

  if (auth.currentUser) {
    const updatePayload = {
      customer: nextCustomer,
      cake: nextCake,
      deliveryDate: cleanDeliveryDate,
      deliveryTime: cleanDeliveryTime,
      financials: nextFinancials,
      notes: cleanNotes,
      updatedAt: shortNow,
      serverUpdatedAt: serverTimestamp(),
      historial_cambios: nextHistorialCambios,
      sheetsSynced: false,
    };

    try {
      await updateDoc(doc(db, 'orders', docId), updatePayload);
    } catch (err) {
      let diagnosticDetail = '';
      try {
        const snap = await getDoc(doc(db, 'orders', docId));
        if (snap.exists()) {
          const raw = snap.data() as Record<string, unknown>;
          const merged: Record<string, unknown> = { ...raw, ...updatePayload };
          const fails: string[] = [];

          const reqTop = [
            'orderNumber', 'createdByUid', 'customer', 'cake',
            'deliveryDate', 'deliveryTime', 'deliveryType', 'financials',
            'status', 'statusHistory', 'createdAt', 'updatedAt',
            'serverCreatedAt', 'sheetsSynced',
          ];
          const allowedTop = [
            ...reqTop,
            'createdByEmail', 'vendedor', 'historial_cambios', 'serverUpdatedAt',
            'cancellationReason', 'cancelledBy', 'cancelledAt', 'notes',
            'sheetsSyncedAt', 'sheetsRowError',
          ];
          const mKeys = Object.keys(merged);
          const missingTop = reqTop.filter((k) => !(k in merged));
          const extraTop = mKeys.filter((k) => !allowedTop.includes(k));
          if (missingTop.length) fails.push(`missingTop:${missingTop.join(',')}`);
          if (extraTop.length) fails.push(`extraTop:${extraTop.join(',')}`);

          const checkStr = (name: string, v: unknown, min: number, max: number, re?: RegExp) => {
            if (typeof v !== 'string') fails.push(`${name}:notStr(${typeof v})`);
            else {
              if (v.length < min || v.length > max) fails.push(`${name}:len(${v.length})`);
              if (re && !re.test(v)) fails.push(`${name}:regex`);
            }
          };

          checkStr('orderNumber', merged.orderNumber, 1, 32, /^[a-zA-Z0-9_-]+$/);
          checkStr('createdByUid', merged.createdByUid, 1, 128);
          if ('createdByEmail' in merged) checkStr('createdByEmail', merged.createdByEmail, 0, 160);
          if ('vendedor' in merged) checkStr('vendedor', merged.vendedor, 0, 120);
          checkStr('deliveryDate', merged.deliveryDate, 10, 20, /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/);
          checkStr('deliveryTime', merged.deliveryTime, 1, 10);
          if (!['pickup', 'delivery'].includes(String(merged.deliveryType))) {
            fails.push(`deliveryType:${String(merged.deliveryType)}`);
          }
          checkStr('createdAt', merged.createdAt, 1, 40);
          checkStr('updatedAt', merged.updatedAt, 1, 40);
          if (!(raw.serverCreatedAt instanceof Timestamp)) {
            fails.push(`serverCreatedAt:notTimestamp(${typeof raw.serverCreatedAt})`);
          }
          if ('notes' in merged) checkStr('notes', merged.notes, 0, 1000);
          if (typeof merged.sheetsSynced !== 'boolean') fails.push(`sheetsSynced:${typeof merged.sheetsSynced}`);
          if ('sheetsSyncedAt' in merged) checkStr('sheetsSyncedAt', merged.sheetsSyncedAt, 0, 40);
          if ('sheetsRowError' in merged) checkStr('sheetsRowError', merged.sheetsRowError, 0, 300);

          const cust = merged.customer as Record<string, unknown> | undefined;
          if (!cust || typeof cust !== 'object') fails.push('customer:notMap');
          else {
            const cKeys = Object.keys(cust);
            const cAllowed = ['name', 'idNumber', 'phone', 'address'];
            const cMiss = cAllowed.filter((k) => !(k in cust));
            const cExtra = cKeys.filter((k) => !cAllowed.includes(k));
            if (cMiss.length) fails.push(`cust.miss:${cMiss.join(',')}`);
            if (cExtra.length) fails.push(`cust.extra:${cExtra.join(',')}`);
            checkStr('cust.name', cust.name, 1, 160);
            checkStr('cust.idNumber', cust.idNumber, 0, 40);
            checkStr('cust.phone', cust.phone, 1, 40);
            checkStr('cust.address', cust.address, 0, 240);
          }

          const ck = merged.cake as Record<string, unknown> | undefined;
          if (!ck || typeof ck !== 'object') fails.push('cake:notMap');
          else {
            const kReq = [
              'occasion', 'cakeCount', 'portions', 'moldType', 'dough',
              'shape', 'fillings', 'hasEdiblePaper', 'hasTopper',
              'decorationNotes', 'cakeMessage',
            ];
            const kAllowed = [
              ...kReq, 'customMoldText', 'customDoughText', 'customFillingText',
              'topperText', 'hasCustomTopper', 'customTopperText',
            ];
            const kKeys = Object.keys(ck);
            const kMiss = kReq.filter((k) => !(k in ck));
            const kExtra = kKeys.filter((k) => !kAllowed.includes(k));
            if (kMiss.length) fails.push(`cake.miss:${kMiss.join(',')}`);
            if (kExtra.length) fails.push(`cake.extra:${kExtra.join(',')}`);
            checkStr('cake.occasion', ck.occasion, 1, 100);
            if (typeof ck.cakeCount !== 'number' || Number.isNaN(ck.cakeCount) || ck.cakeCount < 1 || ck.cakeCount > 100) fails.push(`cake.count:${String(ck.cakeCount)}`);
            if (typeof ck.portions !== 'number' || Number.isNaN(ck.portions) || ck.portions < 1 || ck.portions > 2000) fails.push(`cake.portions:${String(ck.portions)}`);
            checkStr('cake.moldType', ck.moldType, 0, 240);
            if ('customMoldText' in ck) checkStr('cake.customMoldText', ck.customMoldText, 0, 200);
            if (!['Vainilla', 'Chocolate', 'Mixta', 'Otra'].includes(String(ck.dough))) fails.push(`cake.dough:${String(ck.dough)}`);
            if ('customDoughText' in ck) checkStr('cake.customDoughText', ck.customDoughText, 0, 160);
            if (!['Redondo', 'Cuadrado', 'Rectangular', 'Pisos', 'Corazón'].includes(String(ck.shape))) fails.push(`cake.shape:${String(ck.shape)}`);
            if (!Array.isArray(ck.fillings) || ck.fillings.length > 10) fails.push('cake.fillings');
            else if (ck.fillings.length > 0 && (typeof ck.fillings[0] !== 'string' || ck.fillings[0].length > 100)) fails.push('cake.fillings[0]');
            if ('customFillingText' in ck) checkStr('cake.customFillingText', ck.customFillingText, 0, 200);
            if (typeof ck.hasEdiblePaper !== 'boolean') fails.push('cake.ediblePaper');
            if (typeof ck.hasTopper !== 'boolean') fails.push('cake.topper');
            if ('topperText' in ck) checkStr('cake.topperText', ck.topperText, 0, 160);
            if ('hasCustomTopper' in ck && typeof ck.hasCustomTopper !== 'boolean') fails.push('cake.hasCustomTopper');
            if ('customTopperText' in ck) checkStr('cake.customTopperText', ck.customTopperText, 0, 200);
            checkStr('cake.decorationNotes', ck.decorationNotes, 0, 1000);
            checkStr('cake.cakeMessage', ck.cakeMessage, 0, 300);
          }

          const fin = merged.financials as Record<string, unknown> | undefined;
          if (!fin || typeof fin !== 'object') fails.push('fin:notMap');
          else {
            const fReq = ['totalValue', 'depositPaid', 'balanceDue', 'currency', 'paymentMethod', 'isPaidInFull'];
            const fAllowed = [...fReq, 'paymentReference'];
            const fKeys = Object.keys(fin);
            const fMiss = fReq.filter((k) => !(k in fin));
            const fExtra = fKeys.filter((k) => !fAllowed.includes(k));
            if (fMiss.length) fails.push(`fin.miss:${fMiss.join(',')}`);
            if (fExtra.length) fails.push(`fin.extra:${fExtra.join(',')}`);
            if (typeof fin.totalValue !== 'number' || Number.isNaN(fin.totalValue) || fin.totalValue < 0 || fin.totalValue > 100000) fails.push(`fin.total:${String(fin.totalValue)}`);
            if (typeof fin.depositPaid !== 'number' || Number.isNaN(fin.depositPaid) || fin.depositPaid < 0 || fin.depositPaid > 100000) fails.push(`fin.dep:${String(fin.depositPaid)}`);
            if (typeof fin.balanceDue !== 'number' || Number.isNaN(fin.balanceDue) || fin.balanceDue < 0 || fin.balanceDue > 100000) fails.push(`fin.bal:${String(fin.balanceDue)}`);
            if (fin.currency !== 'USD') fails.push(`fin.currency:${String(fin.currency)}`);
            if (!['efectivo', 'ahorita', 'deuna', 'pago_mego', 'jep_fast'].includes(String(fin.paymentMethod))) {
              fails.push(`fin.method:${String(fin.paymentMethod)}`);
            }
            if ('paymentReference' in fin) checkStr('fin.ref', fin.paymentReference, 0, 100);
            if (typeof fin.isPaidInFull !== 'boolean') fails.push('fin.paidInFull');
          }

          const validStatuses = ['recibido', 'anticipo_confirmado', 'en_produccion', 'en_horneado', 'en_decoracion', 'control_calidad', 'listo_despacho', 'entregado', 'cancelado'];
          if (!validStatuses.includes(String(merged.status))) fails.push(`status:${String(merged.status)}`);
          if (!Array.isArray(merged.statusHistory) || merged.statusHistory.length < 1 || merged.statusHistory.length > 30 || typeof merged.statusHistory[0] !== 'object' || merged.statusHistory[0] === null) {
            fails.push('statusHistory');
          }
          if ('historial_cambios' in merged) {
            if (!Array.isArray(merged.historial_cambios) || merged.historial_cambios.length > 50 || (merged.historial_cambios.length > 0 && (typeof merged.historial_cambios[0] !== 'object' || merged.historial_cambios[0] === null))) {
              fails.push('historial_cambios');
            }
          }

          const sameOwner = raw.createdByUid === auth.currentUser?.uid;

          // If all local schema/permission checks passed, the live ruleset may not yet expose `historial_cambios`:
          // persist the exact same update & audit trail inside `statusHistory` so the edit is never lost.
          if (fails.length === 0) {
            const fallbackStatusEntry = {
              status: originalOrder.status,
              timestamp: exactNow,
              comment: clampString(`[EDICIÓN ${editor.rol}] ${newChangeLog.resumen}`, 300),
              updatedBy: clampString(editor.nombre, 120, 'Usuario'),
            };
            const fallbackStatusHistory = sanitizeStatusHistory([
              ...(Array.isArray(raw.statusHistory)
                ? (raw.statusHistory as Order['statusHistory'])
                : originalOrder.statusHistory),
              fallbackStatusEntry,
            ]);
            try {
              await updateDoc(doc(db, 'orders', docId), {
                customer: nextCustomer,
                cake: nextCake,
                deliveryDate: cleanDeliveryDate,
                deliveryTime: cleanDeliveryTime,
                financials: nextFinancials,
                notes: cleanNotes,
                statusHistory: fallbackStatusHistory,
                updatedAt: shortNow,
                serverUpdatedAt: serverTimestamp(),
                sheetsSynced: false,
              });
              return {
                ...updatedOrderObj,
                statusHistory: fallbackStatusHistory,
              };
            } catch (fallbackErr) {
              const fbMsg = fallbackErr instanceof Error ? fallbackErr.message : String(fallbackErr);
              diagnosticDetail = ` [fails=NONE; sameOwner=${String(sameOwner)}; fallbackErr=${fbMsg}; status=${String(raw.status)}; docKeys=${Object.keys(raw).sort().join(',')}]`;
            }
          } else {
            diagnosticDetail = ` [fails=${fails.join('|')}; sameOwner=${String(sameOwner)}; status=${String(raw.status)}; docKeys=${Object.keys(raw).sort().join(',')}]`;
          }
        } else {
          diagnosticDetail = ' [docNotFound]';
        }
      } catch {
        // Ignore diagnostic read failure
      }
      const wrappedErr =
        err instanceof Error
          ? new Error(`${err.message}${diagnosticDetail}`)
          : new Error(`${String(err)}${diagnosticDetail}`);
      handleFirestoreError(wrappedErr, OperationType.UPDATE, path);
    }
  }

  return updatedOrderObj;
}

export async function markOrderSheetsSyncInFirestore(
  orderId: string,
  synced: boolean,
  errorMsg?: string
): Promise<void> {
  const docId = sanitizeOrderId(orderId);
  const path = `orders/${docId}`;
  const nowStr = new Date().toISOString().replace('T', ' ').slice(0, 16);

  try {
    const updatePayload: Record<string, unknown> = {
      sheetsSynced: synced,
      serverUpdatedAt: serverTimestamp(),
    };
    if (synced) {
      updatePayload.sheetsSyncedAt = nowStr;
      updatePayload.sheetsRowError = '';
    } else if (errorMsg) {
      updatePayload.sheetsRowError = clampString(errorMsg, 300);
    }
    await updateDoc(doc(db, 'orders', docId), updatePayload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function clearAllOrdersInFirestore(): Promise<number> {
  const path = 'orders';
  try {
    const snap = await getDocs(collection(db, 'orders'));
    if (snap.empty) return 0;

    let deletedCount = 0;
    let batch = writeBatch(db);
    let batchOps = 0;

    for (const d of snap.docs) {
      batch.delete(d.ref);
      batchOps++;
      deletedCount++;
      if (batchOps >= 450) {
        await batch.commit();
        batch = writeBatch(db);
        batchOps = 0;
      }
    }

    if (batchOps > 0) {
      await batch.commit();
    }
    return deletedCount;
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function saveSheetsTargetSetting(config: SheetConfig, user: User): Promise<void> {
  const path = 'settings/sheets_target';
  try {
    await setDoc(doc(db, 'settings', 'sheets_target'), {
      spreadsheetId: clampString(config.spreadsheetId, 160),
      spreadsheetTitle: clampString(config.spreadsheetTitle, 200),
      spreadsheetUrl: clampString(config.spreadsheetUrl, 400),
      sheetTitle: clampString(config.sheetTitle, 100),
      updatedByUid: user.uid,
      serverUpdatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function loadSheetsTargetSetting(): Promise<SheetConfig | null> {
  const path = 'settings/sheets_target';
  try {
    const snap = await getDoc(doc(db, 'settings', 'sheets_target'));
    if (!snap.exists()) return null;
    const data = snap.data() as {
      spreadsheetId?: string;
      spreadsheetTitle?: string;
      spreadsheetUrl?: string;
      sheetTitle?: string;
      serverUpdatedAt?: Timestamp;
    };
    if (!data.spreadsheetId || !data.sheetTitle) return null;
    return {
      spreadsheetId: data.spreadsheetId,
      spreadsheetTitle: data.spreadsheetTitle || 'Base de Datos Pedidos',
      spreadsheetUrl:
        data.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${data.spreadsheetId}/edit`,
      sheetTitle: data.sheetTitle,
    };
  } catch {
    // Non-admin roles do not read settings/sheets_target; return null gracefully
    return null;
  }
}

export function generateNextOrderNumber(existingOrders: Order[]): string {
  let maxNum = 0;
  for (const ord of existingOrders) {
    const digits = (ord.orderNumber || '').replace(/\D/g, '');
    if (digits) {
      const parsed = Number.parseInt(digits, 10);
      if (Number.isFinite(parsed) && parsed > maxNum && parsed < 99999999) {
        maxNum = parsed;
      }
    }
  }
  return String(maxNum + 1).padStart(9, '0');
}
