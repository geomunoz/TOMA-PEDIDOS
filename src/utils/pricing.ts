import { DoughFlavor } from '../types/order';
import { DOUGH_FLAVORS } from '../data/constants';

export interface AutomaticPricingInput {
  dough: DoughFlavor;
  portions: number;
  hasEdiblePaper?: boolean;
}

export function calculateAutomaticCakePrice(input: AutomaticPricingInput): number {
  const flavorEntry = DOUGH_FLAVORS.find((f) => f.id === input.dough);
  const pricePerPortion = flavorEntry?.pricePerPortion ?? 1.40;
  const safePortions = Math.max(5, Number(input.portions) || 5);
  const paperExtra = input.hasEdiblePaper ? 4.0 : 0;
  return Number((safePortions * pricePerPortion + paperExtra).toFixed(2));
}
