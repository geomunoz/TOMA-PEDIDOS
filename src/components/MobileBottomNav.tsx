import React from 'react';
import { Cake, FileText, ClipboardList, LayoutDashboard, FileSpreadsheet } from 'lucide-react';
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
  if (userRole !== 'admin') {
    return null;
  }

  const tabs = [
    { id: 'builder' as const, label: 'Pedir', icon: Cake, activeColor: 'text-[#6d3b47]' },
    { id: 'receipt' as const, label: 'Nota', icon: FileText, activeColor: 'text-[#6d3b47]' },
    { id: 'produccion' as const, label: 'Producción', icon: ClipboardList, activeColor: 'text-[#3a6b5c]' },
    { id: 'admin' as const, label: 'Taller', icon: LayoutDashboard, activeColor: 'text-[#3a6b5c]' },
    { id: 'sheets' as const, label: 'Sheets', icon: FileSpreadsheet, activeColor: 'text-[#3a6b5c]' },
  ];

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#e3e0d8] md:hidden no-print">
      <div className="grid grid-cols-5 items-center h-16 max-w-md mx-auto px-1">
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              onClick={() => onSelectTab(tab.id)}
              className={`flex flex-col items-center justify-center min-h-[44px] min-w-[44px] transition-colors cursor-pointer ${
                isActive ? `${tab.activeColor} font-semibold` : 'text-[#78716c] hover:text-[#1f1e1c]'
              }`}
            >
              <Icon className={`w-5 h-5 ${isActive ? 'stroke-[2.25]' : 'stroke-[1.75]'}`} />
              <span className="text-[10px] tracking-tight mt-1 truncate">
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
