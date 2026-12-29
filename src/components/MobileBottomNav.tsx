import React from 'react';
import { Cake, FileText, ClipboardList, FileSpreadsheet } from 'lucide-react';
import { UserRole } from '../services/sessionAuth';
import { AppTab } from './Header';

interface MobileBottomNavProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  userRole: UserRole;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeTab,
  onSelectTab,
  userRole
}) => {
  if (userRole === 'produccion') {
    return null;
  }

  const tabs =
    userRole === 'admin'
      ? [
          { id: 'builder' as const, label: 'Pedir', icon: Cake, activeColor: 'text-[#6d28a6]', indicator: 'bg-[#6d28a6]' },
          { id: 'receipt' as const, label: 'Nota', icon: FileText, activeColor: 'text-[#6d28a6]', indicator: 'bg-[#6d28a6]' },
          { id: 'produccion' as const, label: 'Producción', icon: ClipboardList, activeColor: 'text-[#186053]', indicator: 'bg-[#186053]' },
          { id: 'sheets' as const, label: 'Datos', icon: FileSpreadsheet, activeColor: 'text-[#186053]', indicator: 'bg-[#186053]' },
        ]
      : [
          { id: 'builder' as const, label: 'Pedir', icon: Cake, activeColor: 'text-[#6d28a6]', indicator: 'bg-[#6d28a6]' },
          { id: 'produccion' as const, label: 'Pedidos', icon: ClipboardList, activeColor: 'text-[#186053]', indicator: 'bg-[#186053]' },
        ];

  return (
    <nav
      aria-label="Navegación móvil"
      className="fixed bottom-0 left-0 right-0 z-40 bg-white/92 backdrop-blur-md border-t border-[#cfcbe0] pb-safe md:hidden no-print"
    >
      <div className={`grid ${tabs.length === 4 ? 'grid-cols-4' : 'grid-cols-2'} items-center h-[60px] max-w-md mx-auto px-1`}>
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectTab(tab.id)}
              className={`relative flex flex-col items-center justify-center min-h-[44px] min-w-[44px] h-full transition-colors cursor-pointer ${
                isActive ? `${tab.activeColor} font-bold` : 'text-[#3e3a52] hover:text-[#1a1826]'
              }`}
            >
              {isActive && (
                <span className={`absolute top-0 left-3 right-3 h-0.5 rounded-b ${tab.indicator}`} />
              )}
              <Icon className={`w-5 h-5 ${isActive ? 'stroke-[2.25]' : 'stroke-[1.75]'}`} />
              <span className="text-[11px] tracking-tight mt-0.5 truncate max-w-full px-0.5">
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
