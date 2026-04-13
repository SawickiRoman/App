import { doc, runTransaction, serverTimestamp } from 'firebase/firestore';
import { db } from './firebase';
import { getEmptyDayDoc } from './dashboard';
import type { MealType, PremadeDishDoc, UserDayDoc, UserMealEntry } from '../types/firestore';

export interface AddMealInput {
  uid: string;
  dateKey: string;
  mealType: MealType;
  productId: string;
  name: string;
  brand?: string | null;
  imageUrl?: string | null;
  grams: number;
  nutritionPer100g: {
    calories: number;
    proteinGrams: number;
    fatGrams: number;
    carbsGrams: number;
  };
}

function scaleMacro(value: number, grams: number): number {
  return Math.round((value * grams) / 100);
}

async function saveMealEntry(uid: string, dateKey: string, nextMeal: UserMealEntry): Promise<void> {
  const ref = doc(db, 'users', uid, 'days', dateKey);

  await runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(ref);
    const currentDay = snapshot.exists()
      ? ({ ...getEmptyDayDoc(dateKey), ...(snapshot.data() as UserDayDoc) } as UserDayDoc)
      : getEmptyDayDoc(dateKey);

    transaction.set(
      ref,
      {
        ...currentDay,
        totals: {
          calories: currentDay.totals.calories + nextMeal.calories,
          proteinGrams: currentDay.totals.proteinGrams + nextMeal.proteinGrams,
          fatGrams: currentDay.totals.fatGrams + nextMeal.fatGrams,
          carbsGrams: currentDay.totals.carbsGrams + nextMeal.carbsGrams,
        },
        meals: [...currentDay.meals, nextMeal],
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    );
  });
}

export async function addMealToDay(input: AddMealInput): Promise<UserMealEntry> {
  const nextMeal: UserMealEntry = {
    id: `${input.productId}-${Date.now()}`,
    productId: input.productId,
    source: 'open_food_facts',
    name: input.name,
    brand: input.brand ?? null,
    imageUrl: input.imageUrl ?? null,
    mealType: input.mealType,
    grams: Math.max(1, Math.round(input.grams)),
    calories: scaleMacro(input.nutritionPer100g.calories, input.grams),
    proteinGrams: scaleMacro(input.nutritionPer100g.proteinGrams, input.grams),
    fatGrams: scaleMacro(input.nutritionPer100g.fatGrams, input.grams),
    carbsGrams: scaleMacro(input.nutritionPer100g.carbsGrams, input.grams),
    createdAt: new Date().toISOString(),
  };

  await saveMealEntry(input.uid, input.dateKey, nextMeal);

  return nextMeal;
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
  const nextMeal: UserMealEntry = {
    id: `${input.dishId}-${Date.now()}`,
    productId: input.dishId,
    source: 'premade',
    name: input.dish.name,
    brand: null,
    imageUrl: null,
    mealType: input.mealType,
    grams: Math.max(1, Math.round(input.dish.totals.grams)),
    calories: Math.round(input.dish.totals.calories),
    proteinGrams: Math.round(input.dish.totals.proteinGrams),
    fatGrams: Math.round(input.dish.totals.fatGrams),
    carbsGrams: Math.round(input.dish.totals.carbsGrams),
    createdAt: new Date().toISOString(),
  };

  await saveMealEntry(input.uid, input.dateKey, nextMeal);

  return nextMeal;
}
