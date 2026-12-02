import React from 'react';
import { NotificationItem } from '../types/order';
import { X, ArrowRight, Clock } from 'lucide-react';
import { BakeryLogo } from './BakeryLogo';

interface NotificationDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  notifications: NotificationItem[];
  onMarkAllAsRead: () => void;
  onSelectNotification: (orderNumber: string) => void;
}

export const NotificationDrawer: React.FC<NotificationDrawerProps> = ({
  isOpen,
  onClose,
  notifications,
  onMarkAllAsRead,
  onSelectNotification,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-[#1f1e1c]/40 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="w-full max-w-sm bg-white h-full shadow-2xl flex flex-col border-l border-[#e3e0d8]">
        {/* Header */}
        <div className="p-4 border-b border-[#e3e0d8] flex items-center justify-between bg-[#faf8f5]">
          <div className="flex items-center gap-2.5">
            <BakeryLogo variant="icon" size="xs" />
            <h3 className="font-serif-title font-bold text-[#1f1e1c] text-base">
              Notificaciones de Taller
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-[#78716c] hover:text-[#1f1e1c] hover:bg-[#ece9e2] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Toolbar */}
        <div className="px-4 py-2 bg-[#faf8f5] border-b border-[#ece9e2] flex justify-between items-center text-xs">
          <span className="text-[#57534e] font-medium">
            {notifications.length} actualizaciones registradas
          </span>
          <button
            onClick={onMarkAllAsRead}
            className="text-[#6d3b47] font-semibold hover:underline cursor-pointer"
          >
            Marcar leídas
          </button>
        </div>

        {/* Notification list */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {notifications.length === 0 ? (
            <div className="text-center py-12 text-[#78716c] text-xs">
              No tienes notificaciones recientes.
            </div>
          ) : (
            notifications.map((item) => (
              <div
                key={item.id}
                onClick={() => {
                  onSelectNotification(item.orderNumber);
                  onClose();
                }}
                className={`p-3 rounded-xl border text-xs space-y-1 cursor-pointer transition-all hover:border-[#6d3b47]/50 ${
                  item.read
                    ? 'border-[#e3e0d8] bg-white text-[#57534e]'
                    : 'border-[#e2cfd4] bg-[#f5eef0]/60 text-[#1f1e1c] font-medium ring-1 ring-[#e2cfd4]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#1f1e1c]">{item.title}</span>
                  <span className="receipt-stamp-number text-[11px] font-bold">
                    #{item.orderNumber}
                  </span>
                </div>
                <p className="text-[#44403c] leading-snug">{item.message}</p>
                <div className="flex items-center justify-between pt-1 text-[10px] text-[#78716c]">
                  <span className="flex items-center gap-1 font-mono">
                    <Clock className="w-3 h-3 text-[#3a6b5c]" />
                    {item.timestamp}
                  </span>
                  <span className="text-[#6d3b47] font-semibold flex items-center gap-0.5">
                    Ver nota <ArrowRight className="w-2.5 h-2.5" />
                  </span>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer info */}
        <div className="p-3 border-t border-[#e3e0d8] text-center text-[11px] text-[#57534e] bg-[#faf8f5]">
          Notificaciones sincronizadas con WhatsApp 0995639050
        </div>
      </div>
    </div>
  );
};
