import { arrayUnion, doc, increment, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from './firebase';
import { updateCachedDay } from './offlineCache';
import type { MealServingUnit, MealType, PremadeDishDoc, UserMealEntry } from '../types/firestore';
import { roundServingAmount } from '../utils/foodPortions';

export interface AddMealInput {
  uid: string;
  dateKey: string;
  mealType: MealType;
  productId: string;
  source?: Extract<UserMealEntry['source'], 'open_food_facts' | 'curated_food' | 'local_food'>;
  name: string;
  brand?: string | null;
  imageUrl?: string | null;
  grams: number;
  servingAmount?: number;
  servingUnit?: MealServingUnit;
  nutritionPer100g: {
    calories: number;
    proteinGrams: number;
    fatGrams: number;
    carbsGrams: number;
  };
}

export interface AddMealsToDayInput {
  uid: string;
  dateKey: string;
  meals: AddMealsToDayMealInput[];
}

export type AddMealsToDayMealInput =
  | Omit<AddMealInput, 'uid' | 'dateKey'>
  | {
      mealType: MealType;
      source: 'premade';
      dishId: string;
      dish: PremadeDishDoc;
      grams: number;
    };

function scaleMacro(value: number, grams: number): number {
  return Math.round((value * grams) / 100);
}

export function getDayDocRef(uid: string, dateKey: string) {
  return doc(db, 'users', uid, 'days', dateKey);
}

export function buildDayDocBasePatch(dateKey: string, waterMlIncrement = 0) {
  return {
    date: dateKey,
    water_ml: increment(waterMlIncrement),
    updatedAt: serverTimestamp(),
  };
}

function sumMealTotals(meals: UserMealEntry[]) {
  return meals.reduce(
    (totals, meal) => ({
      calories: totals.calories + meal.calories,
      proteinGrams: totals.proteinGrams + meal.proteinGrams,
      fatGrams: totals.fatGrams + meal.fatGrams,
      carbsGrams: totals.carbsGrams + meal.carbsGrams,
    }),
    {
      calories: 0,
      proteinGrams: 0,
      fatGrams: 0,
      carbsGrams: 0,
    },
  );
}

async function saveMealEntries(uid: string, dateKey: string, nextMeals: UserMealEntry[]): Promise<void> {
  if (nextMeals.length === 0) {
    return;
  }

  const ref = getDayDocRef(uid, dateKey);
  const totals = sumMealTotals(nextMeals);

  await setDoc(
    ref,
    {
      ...buildDayDocBasePatch(dateKey),
      meals: arrayUnion(...nextMeals),
      totals: {
        calories: increment(totals.calories),
        proteinGrams: increment(totals.proteinGrams),
        fatGrams: increment(totals.fatGrams),
        carbsGrams: increment(totals.carbsGrams),
      },
    },
    { merge: true },
  );
}

function buildFoodMealEntry(
  input: Omit<AddMealInput, 'uid' | 'dateKey'>,
  idSuffix = String(Date.now()),
): UserMealEntry {
  const grams = Math.max(1, Math.round(input.grams));
  const servingUnit = input.servingUnit;
  const servingAmount =
    servingUnit && input.servingAmount !== undefined
      ? Math.max(1, roundServingAmount(input.servingAmount, servingUnit))
      : undefined;

  return {
    id: `${input.productId}-${idSuffix}`,
    productId: input.productId,
    source: input.source ?? 'open_food_facts',
    name: input.name,
    brand: input.brand ?? null,
    imageUrl: input.imageUrl ?? null,
    mealType: input.mealType,
    grams,
    ...(servingUnit && servingAmount !== undefined ? { servingAmount, servingUnit } : {}),
    calories: scaleMacro(input.nutritionPer100g.calories, input.grams),
    proteinGrams: scaleMacro(input.nutritionPer100g.proteinGrams, input.grams),
    fatGrams: scaleMacro(input.nutritionPer100g.fatGrams, input.grams),
    carbsGrams: scaleMacro(input.nutritionPer100g.carbsGrams, input.grams),
    createdAt: new Date().toISOString(),
  };
}

function buildPremadeMealEntry(
  input: Extract<AddMealsToDayMealInput, { source: 'premade' }>,
  idSuffix = String(Date.now()),
): UserMealEntry {
  const grams = Math.max(1, Math.round(input.grams));
  const dishGrams = Math.max(1, input.dish.totals.grams);
  const scaleDishTotal = (value: number) => Math.round((value * grams) / dishGrams);

  return {
    id: `${input.dishId}-${idSuffix}`,
    productId: input.dishId,
    source: 'premade',
    name: input.dish.name,
    brand: null,
    imageUrl: null,
    mealType: input.mealType,
    grams,
    calories: scaleDishTotal(input.dish.totals.calories),
    proteinGrams: scaleDishTotal(input.dish.totals.proteinGrams),
    fatGrams: scaleDishTotal(input.dish.totals.fatGrams),
    carbsGrams: scaleDishTotal(input.dish.totals.carbsGrams),
    createdAt: new Date().toISOString(),
  };
}

async function updateMealCache(uid: string, dateKey: string, nextMeals: UserMealEntry[]) {
  const totals = sumMealTotals(nextMeals);

  await updateCachedDay(uid, dateKey, (current) => ({
    ...current,
    meals: [...current.meals, ...nextMeals],
    totals: {
      calories: current.totals.calories + totals.calories,
      proteinGrams: current.totals.proteinGrams + totals.proteinGrams,
      fatGrams: current.totals.fatGrams + totals.fatGrams,
      carbsGrams: current.totals.carbsGrams + totals.carbsGrams,
    },
  })).catch(() => undefined);
}

export async function addMealToDay(input: AddMealInput): Promise<UserMealEntry> {
  const nextMeal = buildFoodMealEntry(input);

  await saveMealEntries(input.uid, input.dateKey, [nextMeal]);
  await updateMealCache(input.uid, input.dateKey, [nextMeal]);

  return nextMeal;
}

export async function addMealsToDay(input: AddMealsToDayInput): Promise<UserMealEntry[]> {
  const batchId = Date.now();
  const nextMeals = input.meals.map((meal, index) =>
    meal.source === 'premade'
      ? buildPremadeMealEntry(meal, `${batchId}-${index}`)
      : buildFoodMealEntry(meal, `${batchId}-${index}`),
  );

  await saveMealEntries(input.uid, input.dateKey, nextMeals);
  await updateMealCache(input.uid, input.dateKey, nextMeals);

  return nextMeals;
}

export interface AddPremadeDishMealInput {
  uid: string;
  dateKey: string;
  mealType: MealType;
  dishId: string;
  dish: PremadeDishDoc;
}

export async function addPremadeDishMealToDay(
  input: AddPremadeDishMealInput,
): Promise<UserMealEntry> {
  const nextMeal = buildPremadeMealEntry({
    source: 'premade',
    mealType: input.mealType,
    dishId: input.dishId,
    dish: input.dish,
    grams: input.dish.totals.grams,
  });

  await saveMealEntries(input.uid, input.dateKey, [nextMeal]);
  await updateCachedDay(input.uid, input.dateKey, (current) => ({
    ...current,
    meals: [...current.meals, nextMeal],
    totals: {
      calories: current.totals.calories + nextMeal.calories,
      proteinGrams: current.totals.proteinGrams + nextMeal.proteinGrams,
      fatGrams: current.totals.fatGrams + nextMeal.fatGrams,
      carbsGrams: current.totals.carbsGrams + nextMeal.carbsGrams,
    },
  })).catch(() => undefined);

  return nextMeal;
}
