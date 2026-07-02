export type FoodServingUnit = 'g' | 'ml' | 'oz';

export const OUNCE_TO_ML = 29.5735;

export function roundServingAmount(value: number, unit: FoodServingUnit): number {
  if (unit === 'oz') {
    return Math.round(value * 10) / 10;
  }

  return Math.round(value);
}

export function normalizeServingAmount(value: number, unit: FoodServingUnit): number {
  return unit === 'oz' ? value * OUNCE_TO_ML : value;
}

export function getDisplayServingUnit(unit: FoodServingUnit | undefined): FoodServingUnit {
  return unit ?? 'g';
}
