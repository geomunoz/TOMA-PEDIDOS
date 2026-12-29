import React, { useState, useEffect } from 'react';
import { Header, AppTab } from './components/Header';
import { MobileBottomNav } from './components/MobileBottomNav';
import { CakeBuilder } from './components/CakeBuilder';
import { OfficialReceipt } from './components/OfficialReceipt';
import { ProductionScheduleView } from './components/ProductionScheduleView';
import { SecurityModal } from './components/SecurityModal';
import { NotificationDrawer } from './components/NotificationDrawer';
import { GoogleSheetsPanel } from './components/GoogleSheetsPanel';
import { EditOrderModal } from './components/EditOrderModal';
import { LoginScreen } from './components/LoginScreen';
import { GoogleSignInButton } from './components/GoogleSignInButton';
import { FirestoreErrorBoundary } from './components/FirestoreErrorBoundary';
import { GoogleSheetsProvider, useGoogleSheets } from './context/GoogleSheetsContext';
import {
  SessionUser,
  getStoredSession,
  clearStoredSession
} from './services/sessionAuth';
import {
  subscribeOrders,
  createOrderInFirestore,
  updateOrderStatusInFirestore,
  updateOrderDetailsInFirestore,
  OrderEditInput,
  cancelOrderInFirestore,
  clearAllOrdersInFirestore,
} from './services/firebaseDb';
import { BakeryLogo } from './components/BakeryLogo';
import { AppBackground } from './components/AppBackground';
import { Order, OrderStatus, NotificationItem } from './types/order';
import { BAKERY_INFO, STATUS_LABELS } from './data/constants';
import {
  ShieldCheck,
  FileText,
  Database,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';

interface AuthenticatedWorkspaceProps {
  sessionUser: SessionUser;
  onLogout: () => void;
}

const AuthenticatedWorkspace: React.FC<AuthenticatedWorkspaceProps> = ({
  sessionUser,
  onLogout,
}) => {
  const {
    user: googleUser,
    isAuthReady,
    isFirestoreConnected,
    hasSheetsAccess,
    isLoggingIn,
    authError,
    handleLogin: handleGoogleLogin,
    autoMirrorOrderToSheets,
    cancelOrderInTargetSheet,
    clearMessages,
  } = useGoogleSheets();

  const [orders, setOrders] = useState<Order[]>([]);
  const [isLoadingOrders, setIsLoadingOrders] = useState<boolean>(false);
  const [dbError, setDbError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<AppTab>(() =>
    sessionUser.rol === 'produccion' ? 'produccion' : 'builder'
  );
  const [selectedReceiptOrder, setSelectedReceiptOrder] = useState<Order | null>(null);
  const [editingOrder, setEditingOrder] = useState<Order | null>(null);

  const [isSecurityModalOpen, setIsSecurityModalOpen] = useState<boolean>(false);
  const [isNotificationDrawerOpen, setIsNotificationDrawerOpen] = useState<boolean>(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  // Purge legacy browser-local demo orders so database starts cleanly at 0
  useEffect(() => {
    try {
      localStorage.removeItem('vina_dulce_orders');
    } catch {
      // Ignore storage access restrictions
    }
  }, []);

  // Subscribe in real-time to Firestore orders once authenticated
  useEffect(() => {
    if (!isAuthReady) return;
    if (!isFirestoreConnected || !googleUser) {
      setOrders([]);
      setSelectedReceiptOrder(null);
      setIsLoadingOrders(false);
      return;
    }

    setIsLoadingOrders(true);
    setDbError(null);
    const unsub = subscribeOrders(
      googleUser,
      (liveOrders) => {
        setOrders(liveOrders);
        setIsLoadingOrders(false);
        setSelectedReceiptOrder((prev) => {
          if (liveOrders.length === 0) return null;
          if (prev) {
            const refreshed = liveOrders.find((o) => o.id === prev.id);
            if (refreshed) return refreshed;
          }
          return liveOrders[0];
        });
      },
      (err) => {
        setIsLoadingOrders(false);
        setDbError(err.message || 'No se pudo consultar la base de datos en la nube.');
      }
    );

    return () => unsub();
  }, [isAuthReady, isFirestoreConnected, googleUser]);

  // Create order -> Firestore (master) + automatic mirror to Google Sheets
  const handleOrderCreated = async (newOrder: Order): Promise<Order> => {
    let savedOrder = newOrder;

    if (isFirestoreConnected && googleUser) {
      savedOrder = await createOrderInFirestore(newOrder, googleUser);
      if (hasSheetsAccess) {
        const mirrored = await autoMirrorOrderToSheets(savedOrder);
        savedOrder = { ...savedOrder, sheetsSynced: mirrored };
      }
    } else {
      setOrders((prev) => [newOrder, ...prev]);
    }

    setSelectedReceiptOrder(savedOrder);

    const newNotif: NotificationItem = {
      id: `notif-${Date.now()}`,
      orderId: savedOrder.id,
      orderNumber: savedOrder.orderNumber,
      title: 'Nota de Pedido Creada',
      message: `Nota Nº ${savedOrder.orderNumber} confirmada con abono de $${savedOrder.financials.depositPaid.toFixed(2)}.`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      read: false,
      type: 'payment_confirmed'
    };
    setNotifications((prev) => [newNotif, ...prev]);

    return savedOrder;
  };

  const handleViewReceipt = (order: Order) => {
    setSelectedReceiptOrder(order);
    setActiveTab('receipt');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Update workshop status -> Firestore (master) + automatic mirror to Google Sheets
  const handleUpdateOrderStatus = async (
    orderId: string,
    newStatus: OrderStatus,
    comment: string
  ) => {
    if (sessionUser.rol === 'vendedor') return;
    if (
      sessionUser.rol === 'produccion' &&
      newStatus !== 'en_produccion' &&
      newStatus !== 'listo_despacho'
    ) {
      return;
    }

    const targetOrder = orders.find((o) => o.id === orderId);
    if (!targetOrder) return;

    const nowStr = new Date().toISOString().replace('T', ' ').slice(0, 16);
    const updatedOrder: Order = {
      ...targetOrder,
      status: newStatus,
      updatedAt: nowStr,
      statusHistory: [
        ...targetOrder.statusHistory,
        {
          status: newStatus,
          timestamp: nowStr,
          comment,
          updatedBy: sessionUser.nombre || 'Taller Loja',
        },
      ],
    };

    if (isFirestoreConnected && googleUser) {
      await updateOrderStatusInFirestore(
        targetOrder,
        newStatus,
        comment,
        sessionUser.nombre || 'Taller Loja'
      );
      if (hasSheetsAccess) {
        await autoMirrorOrderToSheets(updatedOrder);
      }
    } else {
      setOrders((prev) => prev.map((ord) => (ord.id === orderId ? updatedOrder : ord)));
    }

    const statusMeta = STATUS_LABELS[newStatus];
    const newNotif: NotificationItem = {
      id: `notif-${Date.now()}`,
      orderId: targetOrder.id,
      orderNumber: targetOrder.orderNumber,
      title: statusMeta?.label || 'Actualización de Pedido',
      message: comment,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      read: false,
      type: 'status_update'
    };
    setNotifications((nPrev) => [newNotif, ...nPrev]);
  };

  // Audited edit of existing order -> Firestore (updateDoc keeping original ID) + Sheets mirror
  const handleEditOrderSave = async (originalOrder: Order, patch: OrderEditInput) => {
    const updatedOrder = await updateOrderDetailsInFirestore(originalOrder, patch, {
      nombre: sessionUser.nombre,
      rol: sessionUser.rol,
    });

    if (!isFirestoreConnected || !googleUser) {
      setOrders((prev) =>
        prev.map((ord) => (ord.id === updatedOrder.id ? updatedOrder : ord))
      );
    }

    setSelectedReceiptOrder((prev) =>
      prev && prev.id === updatedOrder.id ? updatedOrder : prev
    );

    if (isFirestoreConnected && googleUser && hasSheetsAccess) {
      await autoMirrorOrderToSheets(updatedOrder);
    }

    const latestChange =
      updatedOrder.historial_cambios?.[updatedOrder.historial_cambios.length - 1];
    const editNotif: NotificationItem = {
      id: `notif-${Date.now()}`,
      orderId: updatedOrder.id,
      orderNumber: updatedOrder.orderNumber,
      title: `Pedido Nº ${updatedOrder.orderNumber} Editado`,
      message: `${sessionUser.nombre}: ${latestChange?.resumen || 'Cambios guardados.'}`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      read: false,
      type: 'status_update',
    };
    setNotifications((prev) => [editNotif, ...prev]);
  };

  const handleMarkAllNotificationsAsRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  };

  // Optional migration import from legacy Sheets rows -> Firestore
  const handleImportOrdersFromSheets = async (imported: Order[]) => {
    if (!isFirestoreConnected || !googleUser) {
      setOrders((prev) => {
        const existingByNum = new Map(prev.map((o) => [o.orderNumber, o]));
        for (const imp of imported) {
          existingByNum.set(imp.orderNumber, imp);
        }
        return Array.from(existingByNum.values());
      });
      return;
    }

    const existingNums = new Set(orders.map((o) => o.orderNumber.trim()));
    for (const imp of imported) {
      if (existingNums.has(imp.orderNumber.trim())) continue;
      await createOrderInFirestore(
        {
          ...imp,
          id: `ord-${imp.orderNumber.replace(/[^a-zA-Z0-9_-]/g, '')}-${Date.now()}`,
          sheetsSynced: true,
        },
        googleUser
      );
    }
  };

  // Cancel order with seller audit trail & reason -> Firestore + Google Sheets
  const handleCancelOrder = async (
    cancelledOrder: Order,
    reason: string,
    cancelledBy: string,
    cancelledAt: string
  ) => {
    if (isFirestoreConnected && googleUser) {
      await cancelOrderInFirestore(cancelledOrder, reason, cancelledBy, cancelledAt);
    } else {
      setOrders((prev) =>
        prev.map((ord) =>
          ord.orderNumber.trim() !== cancelledOrder.orderNumber.trim()
            ? ord
            : {
                ...ord,
                status: 'cancelado',
                cancellationReason: reason,
                cancelledBy,
                cancelledAt,
                updatedAt: cancelledAt,
              }
        )
      );
    }

    if (hasSheetsAccess) {
      await cancelOrderInTargetSheet({
        order: cancelledOrder,
        reason,
        cancelledBy,
        cancelledAt,
      });
    }

    const cancelNotif: NotificationItem = {
      id: `notif-${Date.now()}`,
      orderId: cancelledOrder.id,
      orderNumber: cancelledOrder.orderNumber,
      title: 'Pedido Anulado',
      message: `Nº ${cancelledOrder.orderNumber} anulado por ${cancelledBy}. Motivo: ${reason}`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      read: false,
      type: 'status_update',
    };
    setNotifications((prev) => [cancelNotif, ...prev]);
  };

  // Start from scratch: delete all orders in Firestore (admin only)
  const handleResetDatabase = async (): Promise<number> => {
    const deleted = await clearAllOrdersInFirestore();
    setSelectedReceiptOrder(null);
    setNotifications([]);
    return deleted;
  };

  const unreadCount = notifications.filter((n) => !n.read).length;
  const isAdmin = sessionUser.rol === 'admin';
  const isProduccion = sessionUser.rol === 'produccion';
  const currentTab: AppTab = isAdmin
    ? activeTab
    : isProduccion
      ? 'produccion'
      : activeTab === 'produccion'
        ? 'produccion'
        : 'builder';

  return (
    <div className="relative min-h-screen flex flex-col bg-transparent text-[#1a1826] selection:bg-[#f4effc] selection:text-[#6d28a6]">
      <AppBackground variant="app" />

      <Header
        activeTab={currentTab}
        onSelectTab={(tab) => {
          if (
            isAdmin ||
            (isProduccion && tab === 'produccion') ||
            (!isProduccion && (tab === 'builder' || tab === 'produccion'))
          ) {
            setActiveTab(tab);
          }
        }}
        unreadNotificationsCount={unreadCount}
        onOpenNotifications={() => isAdmin && setIsNotificationDrawerOpen(true)}
        onOpenSecurity={() => isAdmin && setIsSecurityModalOpen(true)}
        currentUser={sessionUser}
        onLogout={onLogout}
      />

      <main
        className={`flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-8 ${
          !isProduccion ? 'pb-24 md:pb-12' : 'pb-8 md:pb-12'
        }`}
      >
        {/* Unified Cloud Database & Auto-Sheets Connection Strip */}
        {((isAuthReady && (!isFirestoreConnected || !hasSheetsAccess)) || Boolean(dbError)) && (
          <div className="no-print mb-4 sm:mb-6 bg-white/90 backdrop-blur-md rounded-xl p-3.5 sm:p-5 border border-[#dcd9ea] shadow-xs space-y-3">
            {isAuthReady && !isFirestoreConnected && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-2.5 text-xs text-[#3e3a52]">
                  <Database className="w-4 h-4 text-[#6d28a6] shrink-0 mt-0.5" />
                  <div>
                    <strong className="text-[#1a1826] block">
                      Conecta Google para activar la Base de Datos en Tiempo Real
                    </strong>
                    <span className="text-[11px] text-[#544f69]">
                      Todos los pedidos se guardarán en la nube y se respaldarán automáticamente en Google Sheets sin duplicados.
                    </span>
                    {authError && (
                      <span className="block text-rose-700 font-medium mt-0.5">{authError}</span>
                    )}
                  </div>
                </div>
                <div className="shrink-0 w-full sm:w-auto">
                  <GoogleSignInButton onClick={handleGoogleLogin} isLoading={isLoggingIn} />
                </div>
              </div>
            )}

            {isAuthReady && isFirestoreConnected && !hasSheetsAccess && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
                <div className="flex items-center gap-2 text-[#186053]">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>
                    Base de Datos en la Nube activa ({orders.length}{' '}
                    {orders.length === 1 ? 'pedido' : 'pedidos'}).{' '}
                    <span className="text-[#544f69]">
                      Activa el acceso a Drive/Sheets para respaldo automático en esta sesión.
                    </span>
                  </span>
                </div>
                <div className="shrink-0">
                  <GoogleSignInButton onClick={handleGoogleLogin} isLoading={isLoggingIn} />
                </div>
              </div>
            )}

            {dbError && (
              <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-lg flex items-center justify-between gap-2 text-xs text-rose-800">
                <div className="flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span className="break-all">{dbError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setDbError(null);
                    clearMessages();
                  }}
                  className="text-[11px] underline shrink-0 cursor-pointer"
                >
                  Ocultar
                </button>
              </div>
            )}
          </div>
        )}

        {(isAdmin || (!isProduccion && currentTab === 'builder')) && currentTab === 'builder' && (
          <CakeBuilder
            existingOrders={orders}
            onOrderCreated={handleOrderCreated}
            onViewReceipt={handleViewReceipt}
            currentUserName={sessionUser.nombre}
            canViewReceiptTab={isAdmin}
          />
        )}

        {currentTab === 'produccion' && (
          <ProductionScheduleView
            localOrders={orders}
            isLoadingOrders={isLoadingOrders}
            userRole={sessionUser.rol}
            onUpdateOrderStatus={handleUpdateOrderStatus}
            onEditOrder={!isProduccion ? setEditingOrder : undefined}
          />
        )}

        {isAdmin && currentTab === 'receipt' && (
          selectedReceiptOrder ? (
            <OfficialReceipt
              order={selectedReceiptOrder}
              orders={orders}
              onSelectOrder={(ord) => setSelectedReceiptOrder(ord)}
              onOpenSheetsTab={() => setActiveTab('sheets')}
              onEditOrder={setEditingOrder}
            />
          ) : (
            <div className="max-w-2xl mx-auto bg-white/90 backdrop-blur-md rounded-2xl border border-[#cfcbe0] p-8 text-center space-y-3 shadow-xs">
              <FileText className="w-8 h-8 text-[#6d28a6] mx-auto" />
              <h3 className="font-serif-title text-lg font-bold text-[#1a1826]">
                No hay ninguna Nota de Pedido seleccionada
              </h3>
              <p className="text-xs text-[#3e3a52]">
                La base de datos inicia limpia en 0 pedidos. Genera un nuevo pedido desde Personalizar para emitir el comprobante oficial.
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('builder')}
                className="min-h-[42px] px-4 py-2 text-xs font-bold text-white bg-[#6d28a6] hover:bg-[#561e85] rounded-xl transition-colors cursor-pointer"
              >
                Ir a Personalizar Pedido
              </button>
            </div>
          )
        )}

        {isAdmin && currentTab === 'sheets' && (
          <GoogleSheetsPanel
            orders={orders}
            onImportOrders={handleImportOrdersFromSheets}
            onEditOrder={setEditingOrder}
            onCancelOrder={handleCancelOrder}
            onResetDatabase={handleResetDatabase}
            currentUserName={sessionUser.nombre}
          />
        )}
      </main>

      <MobileBottomNav
        activeTab={currentTab}
        onSelectTab={(tab) => {
          if (
            isAdmin ||
            (isProduccion && tab === 'produccion') ||
            (!isProduccion && (tab === 'builder' || tab === 'produccion'))
          ) {
            setActiveTab(tab);
          }
        }}
        userRole={sessionUser.rol}
      />

      {!isProduccion && (
        <EditOrderModal
          order={editingOrder}
          isOpen={Boolean(editingOrder)}
          userRole={sessionUser.rol}
          userName={sessionUser.nombre}
          onClose={() => setEditingOrder(null)}
          onSave={handleEditOrderSave}
        />
      )}

      {isAdmin && (
        <NotificationDrawer
          isOpen={isNotificationDrawerOpen}
          onClose={() => setIsNotificationDrawerOpen(false)}
          notifications={notifications}
          onMarkAllAsRead={handleMarkAllNotificationsAsRead}
          onSelectNotification={(orderNumber) => {
            const match = orders.find((o) => o.orderNumber === orderNumber);
            if (match) {
              handleViewReceipt(match);
            }
          }}
        />
      )}

      {isAdmin && (
        <SecurityModal
          isOpen={isSecurityModalOpen}
          onClose={() => setIsSecurityModalOpen(false)}
        />
      )}

      <footer
        className={`no-print mt-auto border-t border-[#dcd9ea] bg-white/88 backdrop-blur-md py-5 sm:py-6 text-xs text-[#3e3a52] ${
          !isProduccion ? 'pb-24 md:pb-6' : ''
        }`}
      >
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 flex flex-col md:flex-row items-center justify-between gap-3 sm:gap-4 text-center md:text-left">
          <div className="flex items-center gap-3 text-[#1a1826]">
            <BakeryLogo variant="horizontal" size="xs" showSubtitle={false} />
            <span aria-hidden="true" className="hidden sm:inline text-[#9b95ad]">·</span>
            <span className="hidden sm:inline text-[#544f69]">{BAKERY_INFO.address}</span>
          </div>

          <div className="flex items-center gap-3 text-xs text-[#544f69]">
            {isAdmin && (
              <>
                <button
                  onClick={() => setIsSecurityModalOpen(true)}
                  className="hover:text-[#6d28a6] transition-colors flex items-center gap-1 cursor-pointer"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-[#217868]" />
                  <span>Cifrado E2EE & Datos Seguros</span>
                </button>
                <span aria-hidden="true">·</span>
              </>
            )}
            <span>Políticas de Anticipo ($5.00)</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">0995639050</span>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default function App() {
  const [sessionUser, setSessionUser] = useState<SessionUser | null>(() => getStoredSession());

  const handleLoginSuccess = (user: SessionUser) => {
    setSessionUser(user);
  };

  const handleLogout = () => {
    clearStoredSession();
    setSessionUser(null);
  };

  if (!sessionUser) {
    return <LoginScreen onLoginSuccess={handleLoginSuccess} />;
  }

  return (
    <FirestoreErrorBoundary>
      <GoogleSheetsProvider>
        <AuthenticatedWorkspace sessionUser={sessionUser} onLogout={handleLogout} />
      </GoogleSheetsProvider>
    </FirestoreErrorBoundary>
  );
}
