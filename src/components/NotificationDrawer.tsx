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
    <div className="fixed inset-0 z-50 flex justify-end bg-[#1a1826]/40 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="w-full max-w-sm bg-white/95 backdrop-blur-lg h-full shadow-2xl flex flex-col border-l border-[#cfcbe0] pb-safe">
        {/* Header */}
        <div className="p-4 border-b border-[#dcd9ea] flex items-center justify-between bg-[#f7f6fc]/90">
          <div className="flex items-center gap-2.5">
            <BakeryLogo variant="icon" size="xs" />
            <h3 className="font-serif-title font-bold text-[#1a1826] text-base">
              Notificaciones de Taller
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-[#3e3a52] hover:text-[#1a1826] hover:bg-[#e7e5f2] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Toolbar */}
        <div className="px-4 py-2.5 bg-[#f7f6fc]/90 border-b border-[#e7e5f2] flex justify-between items-center text-xs">
          <span className="text-[#3e3a52] font-medium">
            {notifications.length} actualizaciones registradas
          </span>
          <button
            type="button"
            onClick={onMarkAllAsRead}
            className="min-h-[36px] px-2 text-[#6d28a6] font-bold hover:underline cursor-pointer"
          >
            Marcar leídas
          </button>
        </div>

        {/* Notification list */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {notifications.length === 0 ? (
            <div className="text-center py-12 text-[#3e3a52] text-xs">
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
                className={`p-3.5 rounded-xl border text-xs space-y-1.5 cursor-pointer transition-all hover:border-[#6d28a6]/50 ${
                  item.read
                    ? 'border-[#cfcbe0] bg-white text-[#3e3a52]'
                    : 'border-[#dfd2f4] bg-[#f4effc]/75 text-[#1a1826] font-medium ring-1 ring-[#dfd2f4]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[#1a1826]">{item.title}</span>
                  <span className="receipt-stamp-number text-[11px] font-bold shrink-0">
                    #{item.orderNumber}
                  </span>
                </div>
                <p className="text-[#3e3a52] leading-snug">{item.message}</p>
                <div className="flex items-center justify-between pt-1 text-[11px] text-[#544f69]">
                  <span className="flex items-center gap-1 font-mono">
                    <Clock className="w-3 h-3 text-[#186053]" />
                    {item.timestamp}
                  </span>
                  <span className="text-[#6d28a6] font-bold flex items-center gap-0.5">
                    Ver nota <ArrowRight className="w-3 h-3" />
                  </span>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer info */}
        <div className="p-3 border-t border-[#dcd9ea] text-center text-[11px] text-[#3e3a52] bg-[#f7f6fc]/90">
          Notificaciones sincronizadas con WhatsApp 0995639050
        </div>
      </div>
    </div>
  );
};
