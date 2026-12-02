import React from 'react';
import { ShieldCheck, Bell } from 'lucide-react';
import { BakeryLogo } from './BakeryLogo';

interface HeaderProps {
  activeTab: 'builder' | 'receipt' | 'admin';
  onSelectTab: (tab: 'builder' | 'receipt' | 'admin') => void;
  unreadNotificationsCount: number;
  onOpenNotifications: () => void;
  onOpenSecurity: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  onSelectTab,
  unreadNotificationsCount,
  onOpenNotifications,
  onOpenSecurity
}) => {
  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-[#e3e0d8]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-18 py-2.5 flex items-center justify-between gap-6 sm:gap-8">
        {/* Zone 1: Original Bakery Logo + TOMA PEDIDOS */}
        <button
          onClick={() => onSelectTab('builder')}
          className="flex items-center gap-3 text-left cursor-pointer hover:opacity-90 transition-opacity shrink-0"
          title="La Viña Dulce - Toma Pedidos"
        >
          <BakeryLogo variant="horizontal" size="sm" showSubtitle={false} showTomaPedidos={true} />
        </button>

        {/* Zone 2: Clean single-line text navigation links */}
        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#57534e]">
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
        </nav>

        {/* Zone 3: Security, Notifications & Primary Action */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            onClick={onOpenSecurity}
            className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs text-[#57534e] hover:text-[#1f1e1c] hover:bg-[#f6f5f1] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
            title="Seguridad y Protección de Datos"
          >
            <ShieldCheck className="w-4 h-4 text-[#3a6b5c]" />
            <span className="hidden lg:inline text-xs font-medium">Seguridad</span>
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

          <button
            onClick={() => onSelectTab('builder')}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#6d3b47] hover:bg-[#572d37] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer active:scale-[0.98]"
          >
            Nuevo Pedido
          </button>
        </div>
      </div>
    </header>
  );
};
