import {
  classifyProduct,
  type FoodClassification,
  type NonFoodReason,
} from './openFoodFactsClassifier';
import type { FoodServingUnit } from '../utils/foodPortions';

const OPEN_FOOD_FACTS_BASE_URL = 'https://world.openfoodfacts.org';
const OPEN_FOOD_FACTS_SEARCH_BASE_URL = 'https://search.openfoodfacts.org';
const OPEN_FOOD_FACTS_USER_AGENT = 'GoFit/1.0 (contact@gofit.app)';
const SEARCH_PAGE_SIZE = '25';
const SUPPORTED_SEARCH_LANGUAGES = ['en', 'he', 'ru'] as const;
const LEGACY_SEARCH_EXCLUSION_TAGS = ['cosmetics', 'pet-foods', 'non-food-products'] as const;

type SupportedSearchLanguage = (typeof SUPPORTED_SEARCH_LANGUAGES)[number];

interface OpenFoodFactsNutriments {
  ['energy-kcal_100g']?: number | string;
  ['energy-kcal_100ml']?: number | string;
  ['energy-kcal']?: number | string;
  energy_kcal_100g?: number | string;
  energy_kcal_100ml?: number | string;
  proteins_100g?: number | string;
  proteins_100ml?: number | string;
  fat_100g?: number | string;
  fat_100ml?: number | string;
  carbohydrates_100g?: number | string;
  carbohydrates_100ml?: number | string;
}

export interface OpenFoodFactsProduct {
  code?: string;
  product_name?: string;
  product_name_en?: string;
  product_name_he?: string;
  product_name_ru?: string;
  brands?: string | string[];
  categories_tags?: string[];
  food_groups_tags?: string[];
  product_type?: string;
  nutrition_data_per?: string;
  pnns_groups_1?: string;
  pnns_groups_2?: string;
  states_tags?: string[];
  image_front_small_url?: string;
  image_front_url?: string;
  image_small_url?: string;
  image_url?: string;
  nutriments?: OpenFoodFactsNutriments;
}

interface OpenFoodFactsSearchResponse {
  products?: OpenFoodFactsProduct[];
}

interface SearchALiciousSearchResponse {
  hits?: OpenFoodFactsProduct[];
}

interface OpenFoodFactsProductResponse {
  product?: OpenFoodFactsProduct;
}

interface OpenFoodFactsBarcodeResponse {
  status?: number;
  product?: OpenFoodFactsProduct;
}

export interface FoodNutritionPer100g {
  calories: number;
  proteinGrams: number;
  fatGrams: number;
  carbsGrams: number;
}

export interface OpenFoodFactsFood {
  id: string;
  name: string;
  brand: string | null;
  imageUrl: string | null;
  nutritionPer100g: FoodNutritionPer100g | null;
  servingUnit?: FoodServingUnit;
  isSelectable: boolean;
  classification: FoodClassification;
  nonFoodReason?: NonFoodReason;
}

export class OpenFoodFactsError extends Error {
  kind: 'network' | 'server' | 'client';

  constructor(kind: 'network' | 'server' | 'client', message: string) {
    super(message);
    this.kind = kind;
    this.name = 'OpenFoodFactsError';
  }
}

function normalizeSearchLanguage(language?: string): SupportedSearchLanguage {
  const normalized = language?.trim().toLowerCase().split(/[-_]/)[0];

  if (normalized && SUPPORTED_SEARCH_LANGUAGES.includes(normalized as SupportedSearchLanguage)) {
    return normalized as SupportedSearchLanguage;
  }

  return 'en';
}

function getProductStringField(product: OpenFoodFactsProduct, field: string): string | null {
  const value = product[field as keyof OpenFoodFactsProduct];

  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;
}

function getProductBrands(product: OpenFoodFactsProduct): string | null {
  if (typeof product.brands === 'string' && product.brands.trim().length > 0) {
    return product.brands.trim();
  }

  if (Array.isArray(product.brands)) {
    const brands = product.brands
      .map((brand) => (typeof brand === 'string' ? brand.trim() : ''))
      .filter((brand) => brand.length > 0);

    return brands.length > 0 ? brands.join(', ') : null;
  }

  return null;
}

function getPreferredNameFields(language: SupportedSearchLanguage): string[] {
  switch (language) {
    case 'he':
      return ['product_name_he', 'product_name', 'product_name_en', 'product_name_ru'];
    case 'ru':
      return ['product_name_ru', 'product_name', 'product_name_en', 'product_name_he'];
    case 'en':
    default:
      return ['product_name_en', 'product_name', 'product_name_ru', 'product_name_he'];
  }
}

function getProductName(
  product: OpenFoodFactsProduct,
  preferredLanguage: SupportedSearchLanguage,
): string | null {
  for (const field of getPreferredNameFields(preferredLanguage)) {
    const value = getProductStringField(product, field);

    if (value) {
      return value;
    }
  }

  return null;
}

function toFiniteNumber(value: number | string | undefined): number | null {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }

  if (typeof value === 'string' && value.trim().length > 0) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }

  return null;
}

function hasLiquidNutrition(nutriments?: OpenFoodFactsNutriments): boolean {
  if (!nutriments) {
    return false;
  }

  return (
    toFiniteNumber(nutriments['energy-kcal_100ml']) !== null ||
    toFiniteNumber(nutriments.energy_kcal_100ml) !== null ||
    toFiniteNumber(nutriments.proteins_100ml) !== null ||
    toFiniteNumber(nutriments.fat_100ml) !== null ||
    toFiniteNumber(nutriments.carbohydrates_100ml) !== null
  );
}

function isLiquidProduct(product: OpenFoodFactsProduct): boolean {
  if (product.nutrition_data_per?.trim().toLowerCase() === '100ml') {
    return true;
  }

  if (hasLiquidNutrition(product.nutriments)) {
    return true;
  }

  return (product.categories_tags ?? []).some((tag) => {
    const normalized = tag.toLowerCase();
    return normalized.includes('beverage') || normalized.includes('drink');
  });
}

function normalizeNutrition(
  nutriments: OpenFoodFactsNutriments | undefined,
  servingUnit: FoodServingUnit,
): FoodNutritionPer100g | null {
  if (!nutriments) {
    return null;
  }

  const calories =
    (servingUnit === 'ml'
      ? toFiniteNumber(nutriments['energy-kcal_100ml']) ??
        toFiniteNumber(nutriments.energy_kcal_100ml)
      : null) ??
    toFiniteNumber(nutriments['energy-kcal_100g']) ??
    toFiniteNumber(nutriments.energy_kcal_100g) ??
    (servingUnit === 'g'
      ? toFiniteNumber(nutriments['energy-kcal_100ml']) ??
        toFiniteNumber(nutriments.energy_kcal_100ml)
      : null) ??
    toFiniteNumber(nutriments['energy-kcal']);
  const proteinGrams =
    (servingUnit === 'ml' ? toFiniteNumber(nutriments.proteins_100ml) : null) ??
    toFiniteNumber(nutriments.proteins_100g) ??
    (servingUnit === 'g' ? toFiniteNumber(nutriments.proteins_100ml) : null);
  const fatGrams =
    (servingUnit === 'ml' ? toFiniteNumber(nutriments.fat_100ml) : null) ??
    toFiniteNumber(nutriments.fat_100g) ??
    (servingUnit === 'g' ? toFiniteNumber(nutriments.fat_100ml) : null);
  const carbsGrams =
    (servingUnit === 'ml' ? toFiniteNumber(nutriments.carbohydrates_100ml) : null) ??
    toFiniteNumber(nutriments.carbohydrates_100g) ??
    (servingUnit === 'g' ? toFiniteNumber(nutriments.carbohydrates_100ml) : null);

  if (calories === null || proteinGrams === null || fatGrams === null || carbsGrams === null) {
    return null;
  }

  return {
    calories: Math.round(calories),
    proteinGrams: Math.round(proteinGrams * 10) / 10,
    fatGrams: Math.round(fatGrams * 10) / 10,
    carbsGrams: Math.round(carbsGrams * 10) / 10,
  };
}

export function normalizeOpenFoodFactsProduct(
  product: OpenFoodFactsProduct | null | undefined,
  preferredLanguage: string = 'en',
): OpenFoodFactsFood | null {
  if (!product?.code) {
    return null;
  }

  const name = getProductName(product, normalizeSearchLanguage(preferredLanguage));

  if (!name) {
    return null;
  }

  const servingUnit: FoodServingUnit = isLiquidProduct(product) ? 'ml' : 'g';
  const nutritionPer100g = normalizeNutrition(product.nutriments, servingUnit);
  const { classification, reason } = classifyProduct(product);

  return {
    id: product.code,
    name,
    brand: getProductBrands(product),
    imageUrl:
      product.image_front_small_url ??
      product.image_front_url ??
      product.image_small_url ??
      product.image_url ??
      null,
    nutritionPer100g,
    ...(servingUnit === 'ml' ? { servingUnit } : {}),
    isSelectable: nutritionPer100g !== null,
    classification,
    nonFoodReason: reason,
  };
}

async function fetchOpenFoodFacts<T>(
  url: string,
  preferredLanguage: SupportedSearchLanguage,
): Promise<T> {
  let response: Response;

  try {
    response = await fetch(url, {
      headers: {
        Accept: 'application/json',
        'Accept-Language': preferredLanguage,
        'User-Agent': OPEN_FOOD_FACTS_USER_AGENT,
      },
    });
  } catch (error) {
    throw new OpenFoodFactsError(
      'network',
      error instanceof Error ? error.message : 'Open Food Facts network request failed',
    );
  }

  if (!response.ok) {
    throw new OpenFoodFactsError(
      response.status >= 500 ? 'server' : 'client',
      `Open Food Facts request failed with status ${response.status}`,
    );
  }

  return (await response.json()) as T;
}

async function searchFoodsViaSearchALicious(
  query: string,
  preferredLanguage: SupportedSearchLanguage,
): Promise<OpenFoodFactsFood[]> {
  const params = new URLSearchParams({
    q: query,
    langs: preferredLanguage,
    page_size: SEARCH_PAGE_SIZE,
  });

  const response = await fetchOpenFoodFacts<SearchALiciousSearchResponse>(
    `${OPEN_FOOD_FACTS_SEARCH_BASE_URL}/search?${params.toString()}`,
    preferredLanguage,
  );

  return (response.hits ?? [])
    .map((product) => normalizeOpenFoodFactsProduct(product, preferredLanguage))
    .filter((product): product is OpenFoodFactsFood => product !== null);
}

async function searchFoodsByParams(
  baseUrl: string,
  params: URLSearchParams,
  preferredLanguage: SupportedSearchLanguage,
): Promise<OpenFoodFactsFood[]> {
  const response = await fetchOpenFoodFacts<OpenFoodFactsSearchResponse>(
    `${baseUrl}/cgi/search.pl?${params.toString()}`,
    preferredLanguage,
  );

  return (response.products ?? [])
    .map((product) => normalizeOpenFoodFactsProduct(product, preferredLanguage))
    .filter((product): product is OpenFoodFactsFood => product !== null);
}

function buildSearchParams(
  query: string,
  preferredLanguage: SupportedSearchLanguage,
  useLocaleHint: boolean,
): URLSearchParams {
  const params = new URLSearchParams({
    search_terms: query,
    search_simple: '1',
    action: 'process',
    json: '1',
    page_size: SEARCH_PAGE_SIZE,
  });

  if (useLocaleHint) {
    params.set('lc', preferredLanguage);
  }

  LEGACY_SEARCH_EXCLUSION_TAGS.forEach((tag, index) => {
    params.set(`tagtype_${index}`, 'categories');
    params.set(`tag_contains_${index}`, 'does_not_contain');
    params.set(`tag_${index}`, tag);
  });

  return params;
}

function getLocaleMirrorBaseUrl(language: SupportedSearchLanguage): string | null {
  switch (language) {
    case 'ru':
      return 'https://ru.openfoodfacts.org';
    case 'he':
      return 'https://he.openfoodfacts.org';
    case 'en':
    default:
      return null;
  }
}

function dedupeFoodsById(foods: OpenFoodFactsFood[]): OpenFoodFactsFood[] {
  const dedupedById = new Map<string, OpenFoodFactsFood>();

  function getClassificationRank(classification: FoodClassification): number {
    switch (classification) {
      case 'food':
        return 2;
      case 'unknown':
        return 1;
      case 'non_food':
      default:
        return 0;
    }
  }

  for (const food of foods) {
    const existing = dedupedById.get(food.id);

    if (!existing) {
      dedupedById.set(food.id, food);
      continue;
    }

    if (
      getClassificationRank(food.classification) > getClassificationRank(existing.classification)
    ) {
      dedupedById.set(food.id, food);
    }
  }

  return [...dedupedById.values()];
}

function dedupeFoodsByName(foods: OpenFoodFactsFood[]): OpenFoodFactsFood[] {
  const seenNames = new Set<string>();

  return foods.filter((food) => {
    const normalizedName = food.name.normalize('NFKC').replace(/\s+/g, ' ').toLocaleLowerCase();

    if (seenNames.has(normalizedName)) {
      return false;
    }

    seenNames.add(normalizedName);
    return true;
  });
}

async function searchFoodsViaLegacyWorld(
  query: string,
  preferredLanguage: SupportedSearchLanguage,
): Promise<OpenFoodFactsFood[]> {
  return searchFoodsByParams(
    OPEN_FOOD_FACTS_BASE_URL,
    buildSearchParams(query, preferredLanguage, false),
    preferredLanguage,
  );
}

async function searchFoodsViaLocaleMirror(
  query: string,
  preferredLanguage: SupportedSearchLanguage,
): Promise<OpenFoodFactsFood[]> {
  const mirrorBaseUrl = getLocaleMirrorBaseUrl(preferredLanguage);

  if (!mirrorBaseUrl) {
    return [];
  }

  try {
    return await searchFoodsByParams(
      mirrorBaseUrl,
      buildSearchParams(query, preferredLanguage, true),
      preferredLanguage,
    );
  } catch {
    return [];
  }
}

export async function searchFoods(query: string, language?: string): Promise<OpenFoodFactsFood[]> {
  const normalizedQuery = query.trim();

  if (!normalizedQuery) {
    return [];
  }

  const preferredLanguage = normalizeSearchLanguage(language);
  let primaryResults: OpenFoodFactsFood[];

  try {
    primaryResults = await searchFoodsViaSearchALicious(normalizedQuery, preferredLanguage);
  } catch (error) {
    if (!(error instanceof OpenFoodFactsError)) {
      throw error;
    }

    primaryResults = await searchFoodsViaLegacyWorld(normalizedQuery, preferredLanguage);
  }

  const mirrorResults = await searchFoodsViaLocaleMirror(normalizedQuery, preferredLanguage);

  return dedupeFoodsByName(
    dedupeFoodsById([...primaryResults, ...mirrorResults]).filter(
      (food) => food.classification !== 'non_food' && food.isSelectable,
    ),
  );
}

export async function getProduct(id: string, language?: string): Promise<OpenFoodFactsFood | null> {
  const productId = id.trim();

  if (!productId) {
    return null;
  }

  const response = await fetchOpenFoodFacts<OpenFoodFactsProductResponse>(
    `${OPEN_FOOD_FACTS_BASE_URL}/api/v2/product/${encodeURIComponent(productId)}.json`,
    normalizeSearchLanguage(language),
  );

  return normalizeOpenFoodFactsProduct(response.product, language);
}

export async function getByBarcode(
  barcode: string,
  language?: string,
): Promise<OpenFoodFactsFood | null> {
  const normalizedBarcode = barcode.trim();

  if (!normalizedBarcode) {
    return null;
  }

  const response = await fetchOpenFoodFacts<OpenFoodFactsBarcodeResponse>(
    `${OPEN_FOOD_FACTS_BASE_URL}/api/v0/product/${encodeURIComponent(normalizedBarcode)}.json`,
    normalizeSearchLanguage(language),
  );

  if (response.status === 0) {
    return null;
  }

  return normalizeOpenFoodFactsProduct(response.product, language);
}

export const openFoodFactsClient = {
  searchFoods,
  getProduct,
  getByBarcode,
  normalizeOpenFoodFactsProduct,
  normalizeSearchLanguage,
  userAgent: OPEN_FOOD_FACTS_USER_AGENT,
};
