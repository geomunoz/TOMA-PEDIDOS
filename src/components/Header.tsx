import React from 'react';
import { ShieldCheck, Bell, LogOut, User as UserIcon } from 'lucide-react';
import { BakeryLogo } from './BakeryLogo';
import { SessionUser } from '../services/sessionAuth';

export type AppTab = 'builder' | 'receipt' | 'produccion' | 'sheets';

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
    <header className="sticky top-0 z-40 bg-white/88 backdrop-blur-md border-b border-[#dcd9ea] no-print">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 min-h-[56px] sm:min-h-[68px] py-2 flex items-center justify-between gap-2 sm:gap-5">
        {/* Zone 1: Original Bakery Logo + TOMA PEDIDOS */}
        <button
          onClick={() => onSelectTab(isProduccion ? 'produccion' : 'builder')}
          className="flex items-center gap-2 text-left cursor-pointer hover:opacity-90 transition-opacity shrink-0 min-h-[40px]"
          title="La Viña Dulce - Toma Pedidos"
        >
          <BakeryLogo
            variant="horizontal"
            size="xs"
            showSubtitle={false}
            showTomaPedidos={true}
            className="sm:hidden"
          />
          <BakeryLogo
            variant="horizontal"
            size="sm"
            showSubtitle={false}
            showTomaPedidos={true}
            className="hidden sm:inline-flex"
          />
        </button>

        {/* Zone 2: Navigation links (admin sees all tabs; vendedor sees Personalizar & Tabulación Producción; produccion sees Tabulación Producción) */}
        <nav className="hidden md:flex items-center gap-5 text-sm font-medium text-[#3e3a52]">
          {!isProduccion && (
            <button
              onClick={() => onSelectTab('builder')}
              className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer py-1.5 border-b-2 ${
                activeTab === 'builder'
                  ? 'text-[#6d28a6] font-semibold border-[#6d28a6]'
                  : 'border-transparent hover:text-[#1a1826]'
              }`}
            >
              Personalizar
            </button>
          )}

          {isAdmin && (
            <button
              onClick={() => onSelectTab('receipt')}
              className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer py-1.5 border-b-2 ${
                activeTab === 'receipt'
                  ? 'text-[#6d28a6] font-semibold border-[#6d28a6]'
                  : 'border-transparent hover:text-[#1a1826]'
              }`}
            >
              Nota de Pedido
            </button>
          )}

          <button
            onClick={() => onSelectTab('produccion')}
            className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer py-1.5 border-b-2 ${
              activeTab === 'produccion'
                ? 'text-[#186053] font-semibold border-[#186053]'
                : 'border-transparent hover:text-[#1a1826]'
            }`}
          >
            Tabulación Producción
          </button>

          {isAdmin && (
            <button
              onClick={() => onSelectTab('sheets')}
              className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer py-1.5 border-b-2 ${
                activeTab === 'sheets'
                  ? 'text-[#186053] font-semibold border-[#186053]'
                  : 'border-transparent hover:text-[#1a1826]'
              }`}
            >
              Base de Datos
            </button>
          )}
        </nav>

        {/* Zone 3: Security/Notifications (admin only), Connected User & Logout */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 min-w-0">
          {isAdmin && (
            <>
              <button
                onClick={onOpenSecurity}
                className="flex items-center justify-center gap-1.5 min-w-[40px] min-h-[40px] px-2 sm:px-2.5 py-1.5 text-xs text-[#3e3a52] hover:text-[#1a1826] hover:bg-[#f5f4fa] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                title="Seguridad y Protección de Datos"
                aria-label="Seguridad y Protección de Datos"
              >
                <ShieldCheck className="w-4 h-4 text-[#186053]" />
                <span className="hidden xl:inline text-xs font-medium">Seguridad</span>
              </button>

              <button
                onClick={onOpenNotifications}
                className="relative flex items-center justify-center min-w-[40px] min-h-[40px] p-2 text-[#3e3a52] hover:text-[#6d28a6] hover:bg-[#f5f4fa] rounded-lg transition-colors cursor-pointer shrink-0"
                title="Notificaciones de Taller"
                aria-label="Notificaciones de Taller"
              >
                <Bell className="w-4 h-4" />
                {unreadNotificationsCount > 0 && (
                  <span className="absolute top-2 right-2 w-2 h-2 bg-[#6d28a6] rounded-full" />
                )}
              </button>
            </>
          )}

          {/* Logged-in user name */}
          <div
            className="flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 min-h-[36px] bg-[#f7f6fc] border border-[#cfcbe0] rounded-lg text-xs text-[#1a1826] min-w-0"
            title={`Sesión iniciada como ${currentUser.nombre} (${currentUser.rol})`}
          >
            <UserIcon className="w-3.5 h-3.5 text-[#6d28a6] shrink-0" />
            <span className="font-semibold max-w-[72px] sm:max-w-[160px] truncate">
              {currentUser.nombre}
            </span>
            <span className="hidden sm:inline text-[10px] font-bold uppercase text-[#3e3a52] border-l border-[#cfcbe0] pl-1.5">
              {roleLabel}
            </span>
          </div>

          <button
            type="button"
            onClick={onLogout}
            className="flex items-center justify-center gap-1.5 min-w-[40px] min-h-[40px] px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-[#1a1826] bg-[#f7f6fc] hover:bg-[#f4effc] hover:text-[#6d28a6] border border-[#cfcbe0] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title="Cerrar sesión"
            aria-label="Cerrar sesión"
          >
            <LogOut className="w-4 h-4" />
            <span className="hidden sm:inline">Cerrar sesión</span>
          </button>
        </div>
      </div>
    </header>
  );
};
