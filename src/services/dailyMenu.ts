import AsyncStorage from '@react-native-async-storage/async-storage';
import basicDishesJson from '../assets/data/basicDishes.json';
import type { DailyMenuDishDoc, MealType, UserGoalTargets } from '../types/firestore';
import { optimizeDailyMenu, optimizeDailyMenuAsync } from './dailyMenuOptimizer';

const DAILY_MENU_STORAGE_PREFIX = 'gofit:dailyMenu:';
export const DAILY_MENU_GENERATOR_VERSION = 4;

export type BasicDishCategory =
  | 'Breakfast'
  | 'Lunch'
  | 'Main Course'
  | 'Salads'
  | 'Sides'
  | 'Snacks'
  | 'Desserts';

export interface BasicDish {
  id: string;
  category: BasicDishCategory;
  name: string;
  nutritionPer100g: DailyMenuNutrition;
  ingredients?: DailyMenuDishDoc['ingredients'];
  source?: string;
  sourceRecipeId?: string;
  hasIngredientWeights?: boolean;
  dataVersion?: number;
}

export interface DailyMenuNutrition {
  calories: number;
  proteinGrams: number;
  fatGrams: number;
  carbsGrams: number;
}

export interface DailyMenuMeal {
  id: string;
  mealType: MealType;
  dish: BasicDish;
  grams: number;
  nutrition: DailyMenuNutrition;
}

export interface DailyMenu {
  dateKey: string;
  generatedAt: string;
  generatorVersion: number;
  meals: DailyMenuMeal[];
  targets: DailyMenuNutrition;
  totals: DailyMenuNutrition;
}

interface RawBasicDish {
  Category: BasicDishCategory;
  Dish: string;
  'Calories (kcal)': number;
  'Proteins (g)': number;
  'Fats (g)': number;
  'Carbohydrates (g)': number;
}

export interface GenerateDailyMenuInput {
  dateKey: string;
  goals: UserGoalTargets;
  dishes?: BasicDish[];
  random?: () => number;
}

export interface GenerateDailyMenuAsyncInput extends GenerateDailyMenuInput {
  signal?: AbortSignal;
}

export interface GetDailyMenuForDateInput extends GenerateDailyMenuAsyncInput {
  uid: string;
}

const basicDishCatalog = normalizeBasicDishes(basicDishesJson as RawBasicDish[]);

export function getBasicDishCatalog(): BasicDish[] {
  return basicDishCatalog;
}

export function getDailyMenuStorageKey(uid: string, dateKey: string): string {
  return `${DAILY_MENU_STORAGE_PREFIX}${uid}:${dateKey}`;
}

export function generateDailyMenu({
  dateKey,
  goals,
  dishes = basicDishCatalog,
  random = Math.random,
}: GenerateDailyMenuInput): DailyMenu {
  const targets = nutritionTargetsFromGoals(goals);
  const meals = optimizeDailyMenu({ dishes, random, targets }).map((meal) =>
    createDailyMenuMeal(meal.dish, meal.mealType, meal.grams),
  );

  return {
    dateKey,
    generatedAt: new Date().toISOString(),
    generatorVersion: DAILY_MENU_GENERATOR_VERSION,
    meals,
    targets,
    totals: sumNutrition(meals.map((meal) => meal.nutrition)),
  };
}

export async function generateDailyMenuAsync({
  dateKey,
  goals,
  dishes = basicDishCatalog,
  random = Math.random,
  signal,
}: GenerateDailyMenuAsyncInput): Promise<DailyMenu> {
  const targets = nutritionTargetsFromGoals(goals);
  const optimizedMeals = await optimizeDailyMenuAsync({ dishes, random, signal, targets });
  throwIfAborted(signal);
  const meals = optimizedMeals.map((meal) =>
    createDailyMenuMeal(meal.dish, meal.mealType, meal.grams),
  );

  return {
    dateKey,
    generatedAt: new Date().toISOString(),
    generatorVersion: DAILY_MENU_GENERATOR_VERSION,
    meals,
    targets,
    totals: sumNutrition(meals.map((meal) => meal.nutrition)),
  };
}

export async function getDailyMenuForDate(input: GetDailyMenuForDateInput): Promise<DailyMenu> {
  const storageKey = getDailyMenuStorageKey(input.uid, input.dateKey);
  const cached = await AsyncStorage.getItem(storageKey);
  throwIfAborted(input.signal);

  if (cached) {
    try {
      const parsed = JSON.parse(cached) as DailyMenu;
      if (
        parsed.dateKey === input.dateKey &&
        Array.isArray(parsed.meals) &&
        parsed.generatorVersion === DAILY_MENU_GENERATOR_VERSION &&
        nutritionEquals(parsed.targets, nutritionTargetsFromGoals(input.goals))
      ) {
        return parsed;
      }
    } catch {
      await AsyncStorage.removeItem(storageKey);
    }
  }

  const menu = await generateDailyMenuAsync(input);
  throwIfAborted(input.signal);
  await AsyncStorage.setItem(storageKey, JSON.stringify(menu));
  return menu;
}

export async function saveDailyMenu(uid: string, menu: DailyMenu): Promise<void> {
  await AsyncStorage.setItem(getDailyMenuStorageKey(uid, menu.dateKey), JSON.stringify(menu));
}

export function replaceDailyMenuMeal(menu: DailyMenu, mealId: string, dish: BasicDish): DailyMenu {
  return withMeals(
    menu,
    menu.meals.map((meal) =>
      meal.id === mealId
        ? { ...createDailyMenuMeal(dish, meal.mealType, meal.grams), id: meal.id }
        : meal,
    ),
  );
}

export function removeMealFromDailyMenu(menu: DailyMenu, mealId: string): DailyMenu {
  return withMeals(
    menu,
    menu.meals.filter((meal) => meal.id !== mealId),
  );
}

export function addDishToDailyMenu(
  menu: DailyMenu,
  dish: BasicDish,
  mealType: MealType = 'snack',
  grams = 100,
): DailyMenu {
  return withMeals(menu, [...menu.meals, createDailyMenuMeal(dish, mealType, grams)]);
}

function normalizeBasicDishes(rawDishes: RawBasicDish[]): BasicDish[] {
  return rawDishes.map((dish) => ({
    id: slugify(dish.Dish),
    category: dish.Category,
    name: dish.Dish,
    nutritionPer100g: {
      calories: dish['Calories (kcal)'],
      proteinGrams: dish['Proteins (g)'],
      fatGrams: dish['Fats (g)'],
      carbsGrams: dish['Carbohydrates (g)'],
    },
  }));
}

function createDailyMenuMeal(dish: BasicDish, mealType: MealType, grams: number): DailyMenuMeal {
  const normalizedGrams = Math.max(1, Math.round(grams));
  return {
    id: `${mealType}-${dish.id}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    mealType,
    dish,
    grams: normalizedGrams,
    nutrition: scaleNutrition(dish.nutritionPer100g, normalizedGrams / 100),
  };
}

function withMeals(menu: DailyMenu, meals: DailyMenuMeal[]): DailyMenu {
  return {
    ...menu,
    meals,
    totals: sumNutrition(meals.map((meal) => meal.nutrition)),
  };
}

function scaleNutrition(
  nutrition: Pick<UserGoalTargets, 'calories' | 'proteinGrams' | 'fatGrams' | 'carbsGrams'>,
  multiplier: number,
): DailyMenuNutrition {
  return {
    calories: Math.round(nutrition.calories * multiplier),
    proteinGrams: Math.round(nutrition.proteinGrams * multiplier),
    fatGrams: Math.round(nutrition.fatGrams * multiplier),
    carbsGrams: Math.round(nutrition.carbsGrams * multiplier),
  };
}

function nutritionTargetsFromGoals(goals: UserGoalTargets): DailyMenuNutrition {
  return {
    calories: goals.calories,
    proteinGrams: goals.proteinGrams,
    fatGrams: goals.fatGrams,
    carbsGrams: goals.carbsGrams,
  };
}

function nutritionEquals(left: DailyMenuNutrition | undefined, right: DailyMenuNutrition): boolean {
  return (
    left?.calories === right.calories &&
    left.proteinGrams === right.proteinGrams &&
    left.fatGrams === right.fatGrams &&
    left.carbsGrams === right.carbsGrams
  );
}

function sumNutrition(items: DailyMenuNutrition[]): DailyMenuNutrition {
  return items.reduce<DailyMenuNutrition>(
    (total, item) => ({
      calories: total.calories + item.calories,
      proteinGrams: total.proteinGrams + item.proteinGrams,
      fatGrams: total.fatGrams + item.fatGrams,
      carbsGrams: total.carbsGrams + item.carbsGrams,
    }),
    { calories: 0, proteinGrams: 0, fatGrams: 0, carbsGrams: 0 },
  );
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

function throwIfAborted(signal?: AbortSignal): void {
  if (!signal?.aborted) {
    return;
  }
  const error = new Error('Daily menu generation was cancelled');
  error.name = 'AbortError';
  throw error;
}
