/**
 * Phase 0 Security Rules Verification Specification ("Dirty Dozen" Payloads)
 * Designed for @firebase/rules-unit-testing against firestore.rules.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  operation: 'create' | 'get' | 'list' | 'update' | 'delete';
  path: string;
  auth: {
    uid: string;
    email?: string;
    email_verified?: boolean;
  } | null;
  payload?: Record<string, unknown>;
  expectedResult: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Unauthenticated order creation',
    operation: 'create',
    path: '/orders/ord-000001',
    auth: null,
    payload: { orderNumber: '000001', createdByUid: 'anon' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Unverified admin email spoof attack',
    operation: 'list',
    path: '/orders',
    auth: { uid: 'spoofer-1', email: 'geomunoz@gmail.com', email_verified: false },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Blanket list scraping by non-admin user',
    operation: 'list',
    path: '/orders',
    auth: { uid: 'stranger-uid', email: 'stranger@gmail.com', email_verified: true },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Cross-user PII get read on another seller order',
    operation: 'get',
    path: '/orders/ord-seller-a-1',
    auth: { uid: 'seller-b-uid', email: 'sellerb@gmail.com', email_verified: true },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Identity spoofing createdByUid mismatch on create',
    operation: 'create',
    path: '/orders/ord-spoof-uid',
    auth: { uid: 'seller-b-uid', email: 'sellerb@gmail.com', email_verified: true },
    payload: { orderNumber: '000099', createdByUid: 'seller-a-uid' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Shadow ghost field injection (isFreeOverride)',
    operation: 'create',
    path: '/orders/ord-ghost-field',
    auth: { uid: 'seller-a-uid', email: 'sellera@gmail.com', email_verified: true },
    payload: { orderNumber: '000100', createdByUid: 'seller-a-uid', isFreeOverride: true },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Document ID poisoning (invalid path / oversized ID)',
    operation: 'create',
    path: `/orders/${'x'.repeat(200)}`,
    auth: { uid: 'seller-a-uid', email: 'sellera@gmail.com', email_verified: true },
    payload: { orderNumber: '000101', createdByUid: 'seller-a-uid' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Client timestamp forgery on serverCreatedAt',
    operation: 'create',
    path: '/orders/ord-bad-time',
    auth: { uid: 'seller-a-uid', email: 'sellera@gmail.com', email_verified: true },
    payload: {
      orderNumber: '000102',
      createdByUid: 'seller-a-uid',
      serverCreatedAt: '1999-01-01T00:00:00Z',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Immutable orderNumber tampering during update',
    operation: 'update',
    path: '/orders/ord-seller-a-1',
    auth: { uid: 'seller-a-uid', email: 'sellera@gmail.com', email_verified: true },
    payload: { orderNumber: '999999' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Terminal state bypass (non-admin reverting cancelled order)',
    operation: 'update',
    path: '/orders/ord-cancelled-1',
    auth: { uid: 'seller-a-uid', email: 'sellera@gmail.com', email_verified: true },
    payload: { status: 'recibido' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Order cancellation without justification reason',
    operation: 'update',
    path: '/orders/ord-seller-a-1',
    auth: { uid: 'seller-a-uid', email: 'sellera@gmail.com', email_verified: true },
    payload: { status: 'cancelado', cancellationReason: '' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Self-assigned privilege escalation into /admins or /settings',
    operation: 'create',
    path: '/admins/attacker-uid',
    auth: { uid: 'attacker-uid', email: 'attacker@gmail.com', email_verified: true },
    payload: { uid: 'attacker-uid', label: 'Fake Admin', grantedByUid: 'attacker-uid' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 13,
    name: 'Non-admin modifying deliveryDate or portions when order is already en_produccion',
    operation: 'update',
    path: '/orders/ord-in-production-1',
    auth: { uid: 'seller-a-uid', email: 'sellera@gmail.com', email_verified: true },
    payload: { deliveryDate: '2026-12-20', status: 'en_produccion' },
    expectedResult: 'PERMISSION_DENIED',
  },
];
