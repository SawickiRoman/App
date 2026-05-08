import type { OpenFoodFactsProduct } from './openFoodFacts';

export type FoodClassification = 'food' | 'non_food' | 'unknown';
export type NonFoodReason =
  | 'cosmetic'
  | 'pet_food'
  | 'household'
  | 'medical'
  | 'supplement'
  | 'unknown_non_food';

export const FOOD_POSITIVE_ROOTS = [
  'en:foods',
  'en:plant-based-foods-and-beverages',
  'en:plant-based-foods',
  'en:beverages',
  'en:meats',
  'en:dairies',
  'en:cereals-and-potatoes',
  'en:fruits',
  'en:vegetables',
  'en:fats',
  'en:cooking-fats',
  'en:sugary-snacks',
  'en:salty-snacks',
] as const;

export const NON_FOOD_BLOCKLIST: Record<
  Exclude<NonFoodReason, 'supplement' | 'unknown_non_food'>,
  readonly string[]
> = {
  cosmetic: [
    'en:cosmetics',
    'en:hygiene-products',
    'en:beauty',
    'en:skin-care',
    'en:hair-care',
    'en:body-care',
    'en:makeup',
    'en:perfumes',
    'en:deodorants',
    'en:soaps',
    'en:toothpastes',
    'en:shampoos',
  ],
  pet_food: ['en:pet-foods', 'en:cat-food', 'en:dog-food', 'en:pet-supplies', 'en:animal-feed'],
  household: ['en:non-food-products', 'en:household', 'en:cleaning-products', 'en:detergents'],
  medical: ['en:medicines', 'en:medical-devices'],
};

export const SUPPLEMENT_TAGS = [
  'en:food-supplements',
  'en:dietary-supplements',
  'en:vitamins',
] as const;

function normalizeTag(value: string): string {
  return value.trim().toLowerCase();
}

function getProductTags(product: OpenFoodFactsProduct): string[] {
  const tags = new Set<string>();

  for (const value of product.categories_tags ?? []) {
    if (typeof value === 'string' && value.trim().length > 0) {
      tags.add(normalizeTag(value));
    }
  }

  for (const value of product.food_groups_tags ?? []) {
    if (typeof value === 'string' && value.trim().length > 0) {
      tags.add(normalizeTag(value));
    }
  }

  return [...tags];
}

function hasFoodPositiveTag(tags: string[]): boolean {
  return FOOD_POSITIVE_ROOTS.some((tag) => tags.includes(tag));
}

function matchBlocklistReason(
  tags: string[],
): Exclude<NonFoodReason, 'supplement' | 'unknown_non_food'> | undefined {
  return Object.entries(NON_FOOD_BLOCKLIST).find(([, blockedTags]) =>
    blockedTags.some((tag) => tags.includes(tag)),
  )?.[0] as Exclude<NonFoodReason, 'supplement' | 'unknown_non_food'> | undefined;
}

function isSupplement(tags: string[]): boolean {
  return SUPPLEMENT_TAGS.some((tag) => tags.includes(tag));
}

function normalizeProductType(productType?: string): string | null {
  return typeof productType === 'string' && productType.trim().length > 0
    ? productType.trim().toLowerCase()
    : null;
}

function mapProductTypeReason(productType: string): NonFoodReason {
  switch (productType) {
    case 'beauty':
      return 'cosmetic';
    case 'petfood':
      return 'pet_food';
    case 'product':
    default:
      return 'unknown_non_food';
  }
}

export function classifyProduct(product: OpenFoodFactsProduct): {
  classification: FoodClassification;
  reason?: NonFoodReason;
} {
  const productType = normalizeProductType(product.product_type);
  const tags = getProductTags(product);
  const hasFoodSignal = hasFoodPositiveTag(tags);
  const blocklistReason = matchBlocklistReason(tags);

  if (productType === 'food') {
    return { classification: 'food' };
  }

  if (productType === 'petfood' || productType === 'beauty' || productType === 'product') {
    return {
      classification: 'non_food',
      reason: mapProductTypeReason(productType),
    };
  }

  if (blocklistReason && !hasFoodSignal) {
    return { classification: 'non_food', reason: blocklistReason };
  }

  if (blocklistReason && hasFoodSignal) {
    return { classification: 'food' };
  }

  if (isSupplement(tags)) {
    return { classification: 'food', reason: 'supplement' };
  }

  if (hasFoodSignal) {
    return { classification: 'food' };
  }

  return { classification: 'unknown' };
}
