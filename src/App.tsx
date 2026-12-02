import React, { useState, useEffect } from 'react';
import { Header, AppTab } from './components/Header';
import { MobileBottomNav } from './components/MobileBottomNav';
import { CakeBuilder } from './components/CakeBuilder';
import { OfficialReceipt } from './components/OfficialReceipt';
import { AdminPanel } from './components/AdminPanel';
import { ProductionScheduleView } from './components/ProductionScheduleView';
import { SecurityModal } from './components/SecurityModal';
import { NotificationDrawer } from './components/NotificationDrawer';
import { GoogleSheetsPanel } from './components/GoogleSheetsPanel';
import { LoginScreen } from './components/LoginScreen';
import { GoogleSheetsProvider } from './context/GoogleSheetsContext';
import {
  SessionUser,
  getStoredSession,
  clearStoredSession
} from './services/sessionAuth';
import { BakeryLogo } from './components/BakeryLogo';
import { Order, OrderStatus, NotificationItem } from './types/order';
import { INITIAL_ORDERS, BAKERY_INFO, STATUS_LABELS } from './data/constants';
import { MessageCircle, ShieldCheck } from 'lucide-react';

export default function App() {
  const [sessionUser, setSessionUser] = useState<SessionUser | null>(() => getStoredSession());
  const [orders, setOrders] = useState<Order[]>(() => {
    const saved = localStorage.getItem('vina_dulce_orders');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch {
        return INITIAL_ORDERS;
      }
    }
    return INITIAL_ORDERS;
  });

  // Active tab state
  const [activeTab, setActiveTab] = useState<AppTab>(() =>
    sessionUser?.rol === 'produccion' ? 'produccion' : 'builder'
  );
  const [selectedReceiptOrder, setSelectedReceiptOrder] = useState<Order>(orders[0]);

  const [isSecurityModalOpen, setIsSecurityModalOpen] = useState<boolean>(false);
  const [isNotificationDrawerOpen, setIsNotificationDrawerOpen] = useState<boolean>(false);

  const [notifications, setNotifications] = useState<NotificationItem[]>([
    {
      id: 'notif-1',
      orderId: 'ord-000051404',
      orderNumber: '000051404',
      title: 'Pastel en Decoración',
      message: 'Tu pastel para Sofía está recibiendo los acabados en crema y topper.',
      timestamp: '14:15',
      read: false,
      type: 'status_update'
    },
    {
      id: 'notif-2',
      orderId: 'ord-000051406',
      orderNumber: '000051406',
      title: 'Listo para Retiro',
      message: 'Pastel de cumpleaños terminado y listo en vitrina fría de Loja.',
      timestamp: '10:30',
      read: true,
      type: 'status_update'
    }
  ]);

  // Persist to local storage
  useEffect(() => {
    localStorage.setItem('vina_dulce_orders', JSON.stringify(orders));
  }, [orders]);

  // Handler when a new order is completed in CakeBuilder
  const handleOrderCreated = (newOrder: Order) => {
    setOrders(prev => [newOrder, ...prev]);
    setSelectedReceiptOrder(newOrder);

    // Add new notification
    const newNotif: NotificationItem = {
      id: `notif-${Date.now()}`,
      orderId: newOrder.id,
      orderNumber: newOrder.orderNumber,
      title: 'Nota de Pedido Creada',
      message: `Nota Nº ${newOrder.orderNumber} confirmada con abono de $${newOrder.financials.depositPaid.toFixed(2)}.`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      read: false,
      type: 'payment_confirmed'
    };
    setNotifications(prev => [newNotif, ...prev]);
  };

  // Handler when viewing physical receipt
  const handleViewReceipt = (order: Order) => {
    setSelectedReceiptOrder(order);
    setActiveTab('receipt');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Handler when an admin advances status
  const handleUpdateOrderStatus = (orderId: string, newStatus: OrderStatus, comment: string) => {
    setOrders(prev =>
      prev.map(ord => {
        if (ord.id === orderId) {
          const nowStr = new Date().toISOString().replace('T', ' ').slice(0, 16);
          const updatedLogs = [
            ...ord.statusHistory,
            {
              status: newStatus,
              timestamp: nowStr,
              comment,
              updatedBy: 'Taller Loja'
            }
          ];

          // Trigger notification
          const statusMeta = STATUS_LABELS[newStatus];
          const newNotif: NotificationItem = {
            id: `notif-${Date.now()}`,
            orderId: ord.id,
            orderNumber: ord.orderNumber,
            title: statusMeta?.label || 'Actualización de Pedido',
            message: comment,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            read: false,
            type: 'status_update'
          };
          setNotifications(nPrev => [newNotif, ...nPrev]);

          return {
            ...ord,
            status: newStatus,
            statusHistory: updatedLogs,
            updatedAt: nowStr
          };
        }
        return ord;
      })
    );
  };

  // Mark all notifications as read
  const handleMarkAllNotificationsAsRead = () => {
    setNotifications(prev => prev.map(n => ({ ...n, read: true })));
  };

  // Handler when importing orders from Google Sheets
  const handleImportOrdersFromSheets = (imported: Order[]) => {
    setOrders(prev => {
      const existingByNum = new Map(prev.map(o => [o.orderNumber, o]));
      for (const imp of imported) {
        existingByNum.set(imp.orderNumber, imp);
      }
      return Array.from(existingByNum.values());
    });
  };

  const handleLoginSuccess = (user: SessionUser) => {
    setSessionUser(user);
    setActiveTab(user.rol === 'produccion' ? 'produccion' : 'builder');
  };

  const handleLogout = () => {
    clearStoredSession();
    setSessionUser(null);
    setActiveTab('builder');
    setIsNotificationDrawerOpen(false);
    setIsSecurityModalOpen(false);
  };

  const unreadCount = notifications.filter(n => !n.read).length;

  if (!sessionUser) {
    return <LoginScreen onLoginSuccess={handleLoginSuccess} />;
  }

  const isAdmin = sessionUser.rol === 'admin';
  const isProduccion = sessionUser.rol === 'produccion';
  const currentTab: AppTab = isAdmin
    ? activeTab
    : isProduccion
      ? 'produccion'
      : 'builder';

  return (
    <GoogleSheetsProvider>
      <div className="min-h-screen flex flex-col bg-[#f6f5f1] text-[#1f1e1c] selection:bg-[#f5eef0] selection:text-[#6d3b47]">
      {/* Top Bar */}
      <Header
        activeTab={currentTab}
        onSelectTab={(tab) => {
          if (isAdmin || (isProduccion && tab === 'produccion') || (!isProduccion && tab === 'builder')) {
            setActiveTab(tab);
          }
        }}
        unreadNotificationsCount={unreadCount}
        onOpenNotifications={() => isAdmin && setIsNotificationDrawerOpen(true)}
        onOpenSecurity={() => isAdmin && setIsSecurityModalOpen(true)}
        currentUser={sessionUser}
        onLogout={handleLogout}
      />

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 pb-24 md:pb-12">
        {/* Quiet, welcoming studio strip with original logo */}
        <div className="no-print mb-6 bg-white rounded-xl p-4 sm:p-5 border border-[#e3e0d8]">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-xl bg-[#faf8f5] p-1.5 border border-[#e3e0d8] flex items-center justify-center shrink-0">
                <BakeryLogo variant="icon" size="sm" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#57534e]">
                  <span className="font-serif-title font-bold text-lg text-[#1f1e1c]">
                    La Viña <span className="text-[#6d3b47] italic">Dulce</span>
                  </span>
                  <span aria-hidden="true" className="hidden sm:inline text-[#a8a29e]">·</span>
                  <span className="hidden sm:inline">{BAKERY_INFO.address}</span>
                </div>
                <p className="text-xs text-[#57534e] mt-0.5">
                  Sistema oficial de toma de pedidos personalizados, abonos e impresión en punto de venta.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <a
                href={`https://wa.me/593995639050?text=${encodeURIComponent('Hola La Viña Dulce, deseo realizar una consulta sobre los pasteles personalizados.')}`}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1.5 px-3.5 py-2 bg-[#eef5f2] hover:bg-[#dfeee7] text-[#2d5649] border border-[#c8ded6] rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                <MessageCircle className="w-3.5 h-3.5 text-[#3a6b5c]" />
                <span>WhatsApp: 0995639050</span>
              </a>
            </div>
          </div>
        </div>

        {/* Tab view routing */}
        {(isAdmin || (!isProduccion && currentTab === 'builder')) && currentTab === 'builder' && (
          <CakeBuilder
            onOrderCreated={handleOrderCreated}
            onViewReceipt={handleViewReceipt}
            currentUserName={sessionUser.nombre}
            canViewReceiptTab={isAdmin}
          />
        )}

        {(isAdmin || isProduccion) && currentTab === 'produccion' && (
          <ProductionScheduleView
            localOrders={orders}
            onUpdateOrderStatus={handleUpdateOrderStatus}
          />
        )}

        {isAdmin && currentTab === 'receipt' && (
          <OfficialReceipt
            order={selectedReceiptOrder}
            onOpenSheetsTab={() => setActiveTab('sheets')}
          />
        )}

        {isAdmin && currentTab === 'admin' && (
          <AdminPanel
            orders={orders}
            onUpdateOrderStatus={handleUpdateOrderStatus}
            onViewReceipt={handleViewReceipt}
            onOpenSheetsTab={() => setActiveTab('sheets')}
          />
        )}

        {isAdmin && currentTab === 'sheets' && (
          <GoogleSheetsPanel
            orders={orders}
            onImportOrders={handleImportOrdersFromSheets}
          />
        )}
      </main>

      {/* Mobile Ergonomic Bottom Tab Bar (Admin only) */}
      <MobileBottomNav
        activeTab={currentTab}
        onSelectTab={(tab) => {
          if (isAdmin || (isProduccion && tab === 'produccion') || (!isProduccion && tab === 'builder')) {
            setActiveTab(tab);
          }
        }}
        userRole={sessionUser.rol}
      />

      {/* Real-time Notification Drawer (Admin only) */}
      {isAdmin && (
        <NotificationDrawer
          isOpen={isNotificationDrawerOpen}
          onClose={() => setIsNotificationDrawerOpen(false)}
          notifications={notifications}
          onMarkAllAsRead={handleMarkAllNotificationsAsRead}
          onSelectNotification={(orderNumber) => {
            const match = orders.find(o => o.orderNumber === orderNumber);
            if (match) {
              handleViewReceipt(match);
            }
          }}
        />
      )}

      {/* Security & Confidentiality Modal (Admin only) */}
      {isAdmin && (
        <SecurityModal
          isOpen={isSecurityModalOpen}
          onClose={() => setIsSecurityModalOpen(false)}
        />
      )}

      {/* Footer */}
      <footer className="no-print mt-auto border-t border-[#e3e0d8] bg-white py-6 text-xs text-[#57534e]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3 text-[#1f1e1c]">
            <BakeryLogo variant="horizontal" size="xs" showSubtitle={false} />
            <span aria-hidden="true" className="hidden sm:inline text-[#a8a29e]">·</span>
            <span className="hidden sm:inline text-[#57534e]">{BAKERY_INFO.address}</span>
          </div>

          <div className="flex items-center gap-3 text-xs text-[#57534e]">
            {isAdmin && (
              <>
                <button
                  onClick={() => setIsSecurityModalOpen(true)}
                  className="hover:text-[#6d3b47] transition-colors flex items-center gap-1 cursor-pointer"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-[#3a6b5c]" />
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
    </GoogleSheetsProvider>
  );
}
