const OPEN_FOOD_FACTS_BASE_URL = 'https://world.openfoodfacts.org';
const OPEN_FOOD_FACTS_USER_AGENT = 'GoFit/1.0 (contact@gofit.app)';
const SEARCH_PAGE_SIZE = '25';
const SUPPORTED_SEARCH_LANGUAGES = ['en', 'he', 'ru'] as const;

type SupportedSearchLanguage = (typeof SUPPORTED_SEARCH_LANGUAGES)[number];

interface OpenFoodFactsNutriments {
  ['energy-kcal_100g']?: number | string;
  ['energy-kcal']?: number | string;
  energy_kcal_100g?: number | string;
  proteins_100g?: number | string;
  fat_100g?: number | string;
  carbohydrates_100g?: number | string;
}

interface OpenFoodFactsProduct {
  code?: string;
  product_name?: string;
  product_name_en?: string;
  product_name_he?: string;
  product_name_ru?: string;
  brands?: string;
  image_front_small_url?: string;
  image_front_url?: string;
  image_small_url?: string;
  image_url?: string;
  nutriments?: OpenFoodFactsNutriments;
}

interface OpenFoodFactsSearchResponse {
  products?: OpenFoodFactsProduct[];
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
  isSelectable: boolean;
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

function normalizeNutrition(nutriments?: OpenFoodFactsNutriments): FoodNutritionPer100g | null {
  if (!nutriments) {
    return null;
  }

  const calories =
    toFiniteNumber(nutriments['energy-kcal_100g']) ??
    toFiniteNumber(nutriments.energy_kcal_100g) ??
    toFiniteNumber(nutriments['energy-kcal']);
  const proteinGrams = toFiniteNumber(nutriments.proteins_100g);
  const fatGrams = toFiniteNumber(nutriments.fat_100g);
  const carbsGrams = toFiniteNumber(nutriments.carbohydrates_100g);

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

  const nutritionPer100g = normalizeNutrition(product.nutriments);

  return {
    id: product.code,
    name,
    brand: product.brands?.trim() || null,
    imageUrl:
      product.image_front_small_url ??
      product.image_front_url ??
      product.image_small_url ??
      product.image_url ??
      null,
    nutritionPer100g,
    isSelectable: nutritionPer100g !== null,
  };
}

async function fetchOpenFoodFacts<T>(path: string): Promise<T> {
  const response = await fetch(`${OPEN_FOOD_FACTS_BASE_URL}${path}`, {
    headers: {
      Accept: 'application/json',
      'User-Agent': OPEN_FOOD_FACTS_USER_AGENT,
    },
  });

  if (!response.ok) {
    throw new Error(`Open Food Facts request failed with status ${response.status}`);
  }

  return (await response.json()) as T;
}

async function searchFoodsByParams(
  params: URLSearchParams,
  preferredLanguage: SupportedSearchLanguage,
): Promise<OpenFoodFactsFood[]> {
  const response = await fetchOpenFoodFacts<OpenFoodFactsSearchResponse>(
    `/cgi/search.pl?${params.toString()}`,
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

  return params;
}

function dedupeFoods(foods: OpenFoodFactsFood[]): OpenFoodFactsFood[] {
  const seen = new Set<string>();
  const deduped: OpenFoodFactsFood[] = [];

  for (const food of foods) {
    if (seen.has(food.id)) {
      continue;
    }

    seen.add(food.id);
    deduped.push(food);
  }

  return deduped;
}

export async function searchFoods(query: string, language?: string): Promise<OpenFoodFactsFood[]> {
  const normalizedQuery = query.trim();

  if (!normalizedQuery) {
    return [];
  }

  const preferredLanguage = normalizeSearchLanguage(language);
  const localizedSearch =
    preferredLanguage === 'en'
      ? []
      : await searchFoodsByParams(
          buildSearchParams(normalizedQuery, preferredLanguage, true),
          preferredLanguage,
        );

  if (localizedSearch.length >= Number(SEARCH_PAGE_SIZE)) {
    return localizedSearch;
  }

  const fallbackSearch = await searchFoodsByParams(
    buildSearchParams(normalizedQuery, preferredLanguage, false),
    preferredLanguage,
  );

  return dedupeFoods([...localizedSearch, ...fallbackSearch]);
}

export async function getProduct(id: string, language?: string): Promise<OpenFoodFactsFood | null> {
  const productId = id.trim();

  if (!productId) {
    return null;
  }

  const response = await fetchOpenFoodFacts<OpenFoodFactsProductResponse>(
    `/api/v2/product/${encodeURIComponent(productId)}.json`,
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
    `/api/v0/product/${encodeURIComponent(normalizedBarcode)}.json`,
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
