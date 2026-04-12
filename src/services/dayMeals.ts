import { doc, runTransaction, serverTimestamp } from 'firebase/firestore';
import { db } from './firebase';
import { getEmptyDayDoc } from './dashboard';
import type { MealType, UserDayDoc, UserMealEntry } from '../types/firestore';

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

  const ref = doc(db, 'users', input.uid, 'days', input.dateKey);

  await runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(ref);
    const currentDay = snapshot.exists()
      ? ({ ...getEmptyDayDoc(input.dateKey), ...(snapshot.data() as UserDayDoc) } as UserDayDoc)
      : getEmptyDayDoc(input.dateKey);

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

  return nextMeal;
}
