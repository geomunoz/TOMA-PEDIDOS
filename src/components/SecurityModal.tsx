import React from 'react';
import { Lock, KeyRound, AlertTriangle, FileCheck, X } from 'lucide-react';
import { BAKERY_INFO } from '../data/constants';
import { BakeryLogo } from './BakeryLogo';

interface SecurityModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const SecurityModal: React.FC<SecurityModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-[#1a1826]/55 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white/95 backdrop-blur-lg rounded-t-3xl sm:rounded-2xl max-w-lg w-full border border-[#cfcbe0] shadow-2xl p-5 sm:p-8 space-y-5 max-h-[90vh] overflow-y-auto pb-safe">
        <div className="flex items-center justify-between gap-2 border-b border-[#e7e5f2] pb-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-[#f7f6fc] p-1 border border-[#cfcbe0] flex items-center justify-center shrink-0">
              <BakeryLogo variant="icon" size="xs" />
            </div>
            <div className="min-w-0">
              <h3 className="font-serif-title text-lg font-bold text-[#1a1826] leading-tight">
                Seguridad & Confidencialidad
              </h3>
              <p className="text-xs text-[#3e3a52]">La Viña Dulce · Protocolos de encriptación y privacidad</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-[#3e3a52] hover:text-[#1a1826] hover:bg-[#e7e5f2] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-4 text-xs text-[#3e3a52] leading-relaxed">
          <div className="p-3 bg-[#f4effc]/70 rounded-xl border border-[#dfd2f4] flex gap-3">
            <Lock className="w-4 h-4 text-[#6d28a6] shrink-0 mt-0.5" />
            <div>
              <strong className="text-[#1a1826] block mb-0.5">Cifrado de Extremo a Extremo (E2EE)</strong>
              Cada nota de pedido viaja mediante túnel SSL/TLS con cifrado AES-256 bits, garantizando que los datos de contacto y detalles personales permanezcan estrictamente confidenciales entre usted y el maestro pastelero.
            </div>
          </div>

          <div className="p-3 bg-[#ecf7f4]/80 rounded-xl border border-[#bfe2d8] flex gap-3">
            <KeyRound className="w-4 h-4 text-[#217868] shrink-0 mt-0.5" />
            <div>
              <strong className="text-[#1a1826] block mb-0.5">Pagos Seguros Tokenizados (Deuna, Ahorita, CoopMego)</strong>
              Las transacciones de anticipo se procesan mediante APIs bancarias directas y pasarelas con cumplimiento PCI-DSS. Jamás almacenamos claves, pines ni datos bancarios en servidores intermedios.
            </div>
          </div>

          <div className="p-3 bg-[#f7f6fc] rounded-xl border border-[#dcd9ea] flex gap-3">
            <FileCheck className="w-4 h-4 text-[#544f69] shrink-0 mt-0.5" />
            <div>
              <strong className="text-[#1a1826] block mb-0.5">Protección de Datos Personales (Ecuador)</strong>
              Cumplimos con la Ley Orgánica de Protección de Datos Personales del Ecuador. Su número de cédula, teléfono y dirección se usan exclusivamente para la emisión de la Nota de Pedido y la entrega de su pastel.
            </div>
          </div>

          <div className="p-3 bg-[#fef7ec] rounded-xl border border-[#f3dfc1] flex gap-3 text-[#7a460c]">
            <AlertTriangle className="w-4 h-4 text-[#9a5b13] shrink-0 mt-0.5" />
            <div>
              <strong className="text-[#1a1826] block mb-0.5">Políticas de Anticipo e Inocuidad Alimentaria</strong>
              {BAKERY_INFO.legalWarning}
            </div>
          </div>
        </div>

        <div className="pt-2 border-t border-[#e7e5f2] flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto min-h-[44px] px-6 py-2 text-xs font-bold text-white bg-[#6d28a6] hover:bg-[#561e85] rounded-xl transition-all cursor-pointer"
          >
            Entendido
          </button>
        </div>
      </div>
    </div>
  );
};
