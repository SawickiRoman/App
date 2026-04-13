const OPEN_FOOD_FACTS_BASE_URL = 'https://world.openfoodfacts.org';
const OPEN_FOOD_FACTS_USER_AGENT = 'GoFit/1.0 (contact@gofit.app)';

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
): OpenFoodFactsFood | null {
  if (!product?.code) {
    return null;
  }

  const name = product.product_name?.trim() || product.product_name_en?.trim();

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

export async function searchFoods(query: string): Promise<OpenFoodFactsFood[]> {
  const normalizedQuery = query.trim();

  if (!normalizedQuery) {
    return [];
  }

  const params = new URLSearchParams({
    search_terms: normalizedQuery,
    search_simple: '1',
    action: 'process',
    json: '1',
    page_size: '25',
  });

  const response = await fetchOpenFoodFacts<OpenFoodFactsSearchResponse>(
    `/cgi/search.pl?${params.toString()}`,
  );

  return (response.products ?? [])
    .map((product) => normalizeOpenFoodFactsProduct(product))
    .filter((product): product is OpenFoodFactsFood => product !== null);
}

export async function getProduct(id: string): Promise<OpenFoodFactsFood | null> {
  const productId = id.trim();

  if (!productId) {
    return null;
  }

  const response = await fetchOpenFoodFacts<OpenFoodFactsProductResponse>(
    `/api/v2/product/${encodeURIComponent(productId)}.json`,
  );

  return normalizeOpenFoodFactsProduct(response.product);
}

export async function getByBarcode(barcode: string): Promise<OpenFoodFactsFood | null> {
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

  return normalizeOpenFoodFactsProduct(response.product);
}

export const openFoodFactsClient = {
  searchFoods,
  getProduct,
  getByBarcode,
  normalizeOpenFoodFactsProduct,
  userAgent: OPEN_FOOD_FACTS_USER_AGENT,
};
