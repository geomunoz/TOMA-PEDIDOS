import React, { useState } from 'react';
import { Flame, Gift, ArrowRight } from 'lucide-react';

interface SeasonalSpecial {
  id: string;
  name: string;
  subtitle: string;
  description: string;
  badge: string;
  promo: string;
  dough: string;
  fillings: string[];
}

interface SeasonalPromoBannerProps {
  onApplySpecial?: (special: SeasonalSpecial) => void;
}

export const SeasonalPromoBanner: React.FC<SeasonalPromoBannerProps> = ({ onApplySpecial }) => {
  const [activeSpecialIndex, setActiveSpecialIndex] = useState<number>(0);
  const [isExpanded, setIsExpanded] = useState<boolean>(false);

  const specials: SeasonalSpecial[] = [
    {
      id: 'special-1',
      name: 'Masa Vainilla con Durazno & CREMA MOCCA',
      subtitle: 'Edición Pastel Especial',
      description: 'Bizcocho esponjoso de vainilla artesanal con trozos de durazno fresco y crema mocca suave.',
      badge: 'Favorito del Taller',
      promo: 'Sugerencia artesanal de temporada',
      dough: 'Vainilla',
      fillings: ['Durazno', 'CREMA MOCCA']
    },
    {
      id: 'special-2',
      name: 'Masa Mixta con Manjar & Gelatina',
      subtitle: 'Clásico Lojano',
      description: 'Capas alternadas de bizcochuelo de vainilla y chocolate, manjar de leche lojano y refrescante gelatina frutal.',
      badge: 'Más Solicitado',
      promo: 'Combinación tradicional recomendada para celebraciones',
      dough: 'Mixta',
      fillings: ['Manjar', 'Gelatina']
    },
    {
      id: 'special-3',
      name: 'Masa Chocolate con CREMA MOCCA & Manjar',
      subtitle: 'Tentación Artesanal',
      description: 'Cacao fino de aroma con suave crema mocca y doble capa de manjar artesanal.',
      badge: 'Especial del Taller',
      promo: 'Ideal para amantes del café y cacao',
      dough: 'Chocolate',
      fillings: ['CREMA MOCCA', 'Manjar']
    }
  ];

  const currentSpecial = specials[activeSpecialIndex];

  return (
    <div className="mt-4 pt-4 border-t border-[#e7e5f2] w-full space-y-3">
      {/* Top Banner Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-bold uppercase tracking-wider text-[#6d28a6] bg-[#f4effc] px-2.5 py-0.5 rounded border border-[#dfd2f4] flex items-center gap-1">
            <Flame className="w-3 h-3 text-[#6d28a6]" />
            Especiales del Taller Artesanal
          </span>
          <span className="text-[#9b95ad] text-xs hidden sm:inline">·</span>
          <span className="text-xs text-[#544f69] font-medium hidden sm:inline">
            Combinaciones recomendadas en Loja
          </span>
        </div>

        <button
          type="button"
          onClick={() => setIsExpanded(!isExpanded)}
          className="text-[11px] font-semibold text-[#217868] hover:text-[#186053] transition-colors cursor-pointer"
        >
          {isExpanded ? 'Ocultar sugerencias' : 'Ver sabores sugeridos'}
        </button>
      </div>

      {isExpanded && (
        <div className="space-y-3 animate-in fade-in duration-200">
          {/* Flavor Tabs Selector */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {specials.map((sp, idx) => {
              const isSelected = activeSpecialIndex === idx;
              return (
                <button
                  key={sp.id}
                  type="button"
                  onClick={() => setActiveSpecialIndex(idx)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer flex items-center gap-1.5 ${
                    isSelected
                      ? 'bg-[#6d28a6] text-white font-bold'
                      : 'bg-[#f7f6fc] text-[#3e3a52] hover:bg-[#eeecf7] border border-[#dcd9ea]'
                  }`}
                >
                  <span>{sp.name}</span>
                </button>
              );
            })}
          </div>

          {/* Active Special Showcase Card */}
          <div className="bg-[#f7f6fc] rounded-xl p-3.5 border border-[#dcd9ea] flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
            <div className="space-y-1 max-w-2xl">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-sm font-bold text-[#1a1826]">
                  {currentSpecial.name}
                </span>
                <span className="text-[10px] text-[#6d28a6] bg-[#f4effc] border border-[#dfd2f4] px-2 py-0.5 rounded font-medium">
                  {currentSpecial.badge}
                </span>
              </div>
              <p className="text-[#544f69] text-[11px] leading-relaxed">
                {currentSpecial.description}
              </p>
              <div className="flex items-center gap-1.5 text-[11px] text-[#186053] font-semibold pt-0.5">
                <Gift className="w-3.5 h-3.5 text-[#217868] shrink-0" />
                <span>{currentSpecial.promo}</span>
              </div>
            </div>

            {onApplySpecial && (
              <div className="shrink-0 flex items-center justify-end">
                <button
                  type="button"
                  onClick={() => onApplySpecial(currentSpecial)}
                  className="px-3.5 py-2 bg-[#6d28a6] hover:bg-[#561e85] active:scale-95 text-white font-bold text-xs rounded-xl transition-all flex items-center gap-1 cursor-pointer"
                >
                  <span>Pedir esta combinación</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
