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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1f1e1c]/50 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white rounded-2xl max-w-lg w-full border border-[#e3e0d8] shadow-2xl p-6 sm:p-8 space-y-6 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-[#ece9e2] pb-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#faf8f5] p-1 border border-[#e3e0d8] flex items-center justify-center">
              <BakeryLogo variant="icon" size="xs" />
            </div>
            <div>
              <h3 className="font-serif-title text-lg font-bold text-[#1f1e1c]">
                Seguridad & Confidencialidad
              </h3>
              <p className="text-xs text-[#57534e]">La Viña Dulce · Protocolos de encriptación y privacidad</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-[#78716c] hover:text-[#1f1e1c] hover:bg-[#ece9e2] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-4 text-xs text-[#44403c] leading-relaxed">
          <div className="p-3 bg-[#f5eef0]/60 rounded-xl border border-[#e2cfd4] flex gap-3">
            <Lock className="w-4 h-4 text-[#6d3b47] shrink-0 mt-0.5" />
            <div>
              <strong className="text-[#1f1e1c] block mb-0.5">Cifrado de Extremo a Extremo (E2EE)</strong>
              Cada nota de pedido viaja mediante túnel SSL/TLS con cifrado AES-256 bits, garantizando que los datos de contacto y detalles personales permanezcan estrictamente confidenciales entre usted y el maestro pastelero.
            </div>
          </div>

          <div className="p-3 bg-[#eef5f2]/80 rounded-xl border border-[#c8ded6] flex gap-3">
            <KeyRound className="w-4 h-4 text-[#3a6b5c] shrink-0 mt-0.5" />
            <div>
              <strong className="text-[#1f1e1c] block mb-0.5">Pagos Seguros Tokenizados (Deuna, Ahorita, CoopMego)</strong>
              Las transacciones de anticipo se procesan mediante APIs bancarias directas y pasarelas con cumplimiento PCI-DSS. Jamás almacenamos claves, pines ni datos bancarios en servidores intermedios.
            </div>
          </div>

          <div className="p-3 bg-[#faf8f5] rounded-xl border border-[#e3e0d8] flex gap-3">
            <FileCheck className="w-4 h-4 text-[#57534e] shrink-0 mt-0.5" />
            <div>
              <strong className="text-[#1f1e1c] block mb-0.5">Protección de Datos Personales (Ecuador)</strong>
              Cumplimos con la Ley Orgánica de Protección de Datos Personales del Ecuador. Su número de cédula, teléfono y dirección se usan exclusivamente para la emisión de la Nota de Pedido y la entrega de su pastel.
            </div>
          </div>

          <div className="p-3 bg-[#fef7ec] rounded-xl border border-[#f3dfc1] flex gap-3 text-[#7a460c]">
            <AlertTriangle className="w-4 h-4 text-[#9a5b13] shrink-0 mt-0.5" />
            <div>
              <strong className="text-[#1f1e1c] block mb-0.5">Políticas de Anticipo e Inocuidad Alimentaria</strong>
              {BAKERY_INFO.legalWarning}
            </div>
          </div>
        </div>

        <div className="pt-2 border-t border-[#ece9e2] flex justify-end">
          <button
            onClick={onClose}
            className="px-5 py-2 text-xs font-bold text-white bg-[#6d3b47] hover:bg-[#572d37] rounded-xl transition-all cursor-pointer"
          >
            Entendido
          </button>
        </div>
      </div>
    </div>
  );
};
