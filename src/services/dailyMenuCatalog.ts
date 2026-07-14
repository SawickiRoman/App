import AsyncStorage from '@react-native-async-storage/async-storage';
import { collection, getDocs } from 'firebase/firestore';
import curatedDailyMenuSeedJson from '../../firebase/dailyMenuDishes.seed.json';
import type { DailyMenuDishDoc } from '../types/firestore';
import { db } from './firebase';
import { type BasicDish, type BasicDishCategory } from './dailyMenu';

export const DAILY_MENU_CATALOG_VERSION = 2;
export const DAILY_MENU_CATALOG_CACHE_KEY = 'gofit:dailyMenuCatalog:v2';

interface CachedDailyMenuCatalog {
  version: number;
  dishes: BasicDish[];
}

const VALID_CATEGORIES = new Set<BasicDishCategory>([
  'Breakfast',
  'Lunch',
  'Main Course',
  'Salads',
  'Sides',
  'Snacks',
  'Desserts',
]);

const curatedSeedCatalog = normalizeSeedDishes(curatedDailyMenuSeedJson);

export async function refreshDailyMenuCatalogCache(): Promise<BasicDish[]> {
  const snapshot = await getDocs(collection(db, 'dailyMenuDishes'));
  const dishes = snapshot.docs
    .map((dishSnapshot) => normalizeDailyMenuDish(dishSnapshot.id, dishSnapshot.data()))
    .filter((dish): dish is BasicDish => dish !== null)
    .sort((left, right) => left.name.localeCompare(right.name));

  if (dishes.length > 0) {
    await AsyncStorage.setItem(
      DAILY_MENU_CATALOG_CACHE_KEY,
      JSON.stringify({ version: DAILY_MENU_CATALOG_VERSION, dishes }),
    );
  }

  return dishes;
}

export async function getDailyMenuCatalogWithCache(): Promise<BasicDish[]> {
  const cached = await readCachedDailyMenuCatalog();
  if (cached.length > 0) {
    void refreshDailyMenuCatalogCache().catch(() => undefined);
    return cached;
  }

  try {
    const refreshed = await refreshDailyMenuCatalogCache();
    return refreshed.length > 0 ? refreshed : curatedSeedCatalog;
  } catch {
    return curatedSeedCatalog;
  }
}

async function readCachedDailyMenuCatalog(): Promise<BasicDish[]> {
  const cached = await AsyncStorage.getItem(DAILY_MENU_CATALOG_CACHE_KEY);
  if (!cached) {
    return [];
  }

  try {
    const parsed = JSON.parse(cached) as Partial<CachedDailyMenuCatalog>;
    if (parsed.version !== DAILY_MENU_CATALOG_VERSION || !Array.isArray(parsed.dishes)) {
      await AsyncStorage.removeItem(DAILY_MENU_CATALOG_CACHE_KEY);
      return [];
    }
    return parsed.dishes
      .map((dish) => normalizeCachedDish(dish))
      .filter((dish): dish is BasicDish => dish !== null)
      .sort((left, right) => left.name.localeCompare(right.name));
  } catch {
    await AsyncStorage.removeItem(DAILY_MENU_CATALOG_CACHE_KEY);
    return [];
  }
}

function normalizeDailyMenuDish(id: string, value: unknown): BasicDish | null {
  if (!isDailyMenuDishDoc(value)) {
    return null;
  }

  return {
    id,
    category: value.category,
    name: value.name.trim(),
    nutritionPer100g: {
      calories: value.nutritionPer100g.calories,
      proteinGrams: value.nutritionPer100g.proteinGrams,
      fatGrams: value.nutritionPer100g.fatGrams,
      carbsGrams: value.nutritionPer100g.carbsGrams,
    },
    ingredients: value.ingredients.map((ingredient) => ({
      name: ingredient.name.trim(),
      quantityText: ingredient.quantityText.trim(),
    })),
    source: value.source.trim(),
    sourceRecipeId: value.sourceRecipeId.trim(),
    hasIngredientWeights: value.hasIngredientWeights,
    dataVersion: value.dataVersion,
  };
}

function normalizeSeedDishes(value: unknown): BasicDish[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value
    .map((dish) => {
      if (!isRecord(dish) || typeof dish.id !== 'string') {
        return null;
      }
      const { id, ...doc } = dish;
      return normalizeDailyMenuDish(id, { ...doc, updatedAt: null });
    })
    .filter((dish): dish is BasicDish => dish !== null)
    .sort((left, right) => left.name.localeCompare(right.name));
}

function normalizeCachedDish(value: unknown): BasicDish | null {
  if (!isRecord(value)) {
    return null;
  }
  const base = {
    name: value.name,
    category: value.category,
    nutritionPer100g: value.nutritionPer100g,
    ingredients: value.ingredients,
    source: value.source ?? 'cache',
    sourceRecipeId: value.sourceRecipeId ?? String(value.id ?? ''),
    hasIngredientWeights: value.hasIngredientWeights ?? false,
    dataVersion: value.dataVersion ?? DAILY_MENU_CATALOG_VERSION,
    updatedAt: null,
  };
  if (typeof value.id !== 'string' || !isDailyMenuDishDoc(base)) {
    return null;
  }
  return normalizeDailyMenuDish(value.id, base);
}

function isDailyMenuDishDoc(value: unknown): value is DailyMenuDishDoc {
  if (!isRecord(value)) {
    return false;
  }
  return (
    typeof value.name === 'string' &&
    value.name.trim().length > 0 &&
    typeof value.category === 'string' &&
    VALID_CATEGORIES.has(value.category as BasicDishCategory) &&
    isNutrition(value.nutritionPer100g) &&
    Array.isArray(value.ingredients) &&
    value.ingredients.length > 0 &&
    value.ingredients.every(isIngredient) &&
    typeof value.source === 'string' &&
    value.source.trim().length > 0 &&
    typeof value.sourceRecipeId === 'string' &&
    value.sourceRecipeId.trim().length > 0 &&
    typeof value.hasIngredientWeights === 'boolean' &&
    typeof value.dataVersion === 'number' &&
    Number.isInteger(value.dataVersion) &&
    value.dataVersion > 0
  );
}

function isNutrition(value: unknown): value is DailyMenuDishDoc['nutritionPer100g'] {
  return (
    isRecord(value) &&
    isFinitePositiveNumber(value.calories) &&
    isFiniteNonNegativeNumber(value.proteinGrams) &&
    isFiniteNonNegativeNumber(value.fatGrams) &&
    isFiniteNonNegativeNumber(value.carbsGrams)
  );
}

function isIngredient(value: unknown): value is DailyMenuDishDoc['ingredients'][number] {
  return (
    isRecord(value) &&
    typeof value.name === 'string' &&
    value.name.trim().length > 0 &&
    typeof value.quantityText === 'string' &&
    value.quantityText.trim().length > 0
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFinitePositiveNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

function isFiniteNonNegativeNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}
