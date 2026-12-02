import React from 'react';
import { ShieldCheck, Bell, LogOut, User as UserIcon } from 'lucide-react';
import { BakeryLogo } from './BakeryLogo';
import { SessionUser } from '../services/sessionAuth';

export type AppTab = 'builder' | 'receipt' | 'produccion' | 'admin' | 'sheets';

interface HeaderProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  unreadNotificationsCount: number;
  onOpenNotifications: () => void;
  onOpenSecurity: () => void;
  currentUser: SessionUser;
  onLogout: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  onSelectTab,
  unreadNotificationsCount,
  onOpenNotifications,
  onOpenSecurity,
  currentUser,
  onLogout
}) => {
  const isAdmin = currentUser.rol === 'admin';
  const isProduccion = currentUser.rol === 'produccion';
  const roleLabel = isAdmin ? 'Admin' : isProduccion ? 'Producción' : 'Vendedor';

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-[#e3e0d8] no-print">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 min-h-[72px] py-2.5 flex items-center justify-between gap-3 sm:gap-6">
        {/* Zone 1: Original Bakery Logo + TOMA PEDIDOS */}
        <button
          onClick={() => onSelectTab(isProduccion ? 'produccion' : 'builder')}
          className="flex items-center gap-3 text-left cursor-pointer hover:opacity-90 transition-opacity shrink-0"
          title="La Viña Dulce - Toma Pedidos"
        >
          <BakeryLogo variant="horizontal" size="sm" showSubtitle={false} showTomaPedidos={true} />
        </button>

        {/* Zone 2: Navigation links (admin sees all tabs; produccion sees Tabulación Producción; vendedor sees none) */}
        {(isAdmin || isProduccion) && (
          <nav className="hidden md:flex items-center gap-5 text-sm font-medium text-[#57534e]">
            {isAdmin && (
              <>
                <button
                  onClick={() => onSelectTab('builder')}
                  className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer py-1.5 border-b-2 ${
                    activeTab === 'builder'
                      ? 'text-[#6d3b47] font-semibold border-[#6d3b47]'
                      : 'border-transparent hover:text-[#1f1e1c]'
                  }`}
                >
                  Personalizar
                </button>
                <button
                  onClick={() => onSelectTab('receipt')}
                  className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer py-1.5 border-b-2 ${
                    activeTab === 'receipt'
                      ? 'text-[#6d3b47] font-semibold border-[#6d3b47]'
                      : 'border-transparent hover:text-[#1f1e1c]'
                  }`}
                >
                  Nota de Pedido
                </button>
              </>
            )}

            <button
              onClick={() => onSelectTab('produccion')}
              className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer py-1.5 border-b-2 ${
                activeTab === 'produccion'
                  ? 'text-[#3a6b5c] font-semibold border-[#3a6b5c]'
                  : 'border-transparent hover:text-[#1f1e1c]'
              }`}
            >
              Tabulación Producción
            </button>

            {isAdmin && (
              <>
                <button
                  onClick={() => onSelectTab('admin')}
                  className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer py-1.5 border-b-2 ${
                    activeTab === 'admin'
                      ? 'text-[#3a6b5c] font-semibold border-[#3a6b5c]'
                      : 'border-transparent hover:text-[#1f1e1c]'
                  }`}
                >
                  Panel Taller
                </button>
                <button
                  onClick={() => onSelectTab('sheets')}
                  className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer py-1.5 border-b-2 ${
                    activeTab === 'sheets'
                      ? 'text-[#3a6b5c] font-semibold border-[#3a6b5c]'
                      : 'border-transparent hover:text-[#1f1e1c]'
                  }`}
                >
                  Google Sheets
                </button>
              </>
            )}
          </nav>
        )}

        {/* Zone 3: Security/Notifications (admin only), Connected User & Logout */}
        <div className="flex items-center gap-2 shrink-0">
          {isAdmin && (
            <>
              <button
                onClick={onOpenSecurity}
                className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs text-[#57534e] hover:text-[#1f1e1c] hover:bg-[#f6f5f1] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                title="Seguridad y Protección de Datos"
              >
                <ShieldCheck className="w-4 h-4 text-[#3a6b5c]" />
                <span className="hidden xl:inline text-xs font-medium">Seguridad</span>
              </button>

              <button
                onClick={onOpenNotifications}
                className="relative p-2 text-[#57534e] hover:text-[#6d3b47] hover:bg-[#f6f5f1] rounded-lg transition-colors cursor-pointer shrink-0"
                title="Notificaciones de Taller"
              >
                <Bell className="w-4 h-4" />
                {unreadNotificationsCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 bg-[#6d3b47] rounded-full" />
                )}
              </button>
            </>
          )}

          {/* Logged-in user name */}
          <div
            className="flex items-center gap-1.5 px-2.5 py-1.5 bg-[#faf8f5] border border-[#e3e0d8] rounded-lg text-xs text-[#1f1e1c] shrink-0"
            title={`Sesión iniciada como ${currentUser.nombre} (${currentUser.rol})`}
          >
            <UserIcon className="w-3.5 h-3.5 text-[#6d3b47] shrink-0" />
            <span className="font-semibold max-w-[110px] sm:max-w-[160px] truncate">
              {currentUser.nombre}
            </span>
            <span className="hidden sm:inline text-[10px] font-bold uppercase text-[#57534e] border-l border-[#e3e0d8] pl-1.5">
              {roleLabel}
            </span>
          </div>

          <button
            type="button"
            onClick={onLogout}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#44403c] bg-[#faf8f5] hover:bg-[#f5eef0] hover:text-[#6d3b47] border border-[#d6d1c7] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title="Cerrar sesión"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Cerrar sesión</span>
          </button>
        </div>
      </div>
    </header>
  );
};
