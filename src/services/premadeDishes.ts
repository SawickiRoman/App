import AsyncStorage from '@react-native-async-storage/async-storage';
import { collection, deleteDoc, doc, getDocs, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from './firebase';
import type { PremadeDishDoc, PremadeDishIngredient, PremadeDishTotals } from '../types/firestore';

const PREMADE_DISHES_CACHE_PREFIX = 'gofit:premadeDishes:';

export interface PremadeDishRecord extends PremadeDishDoc {
  id: string;
}

export interface SavePremadeDishInput {
  id?: string;
  name: string;
  ingredients: PremadeDishIngredient[];
  createdAt?: unknown;
}

function getCacheKey(uid: string): string {
  return `${PREMADE_DISHES_CACHE_PREFIX}${uid}`;
}

function scaleMacro(value: number, grams: number): number {
  return Math.round((value * grams) / 100);
}

export function calculatePremadeDishTotals(
  ingredients: PremadeDishIngredient[],
): PremadeDishTotals {
  return ingredients.reduce<PremadeDishTotals>(
    (totals, ingredient) => ({
      grams: totals.grams + Math.max(0, Math.round(ingredient.grams)),
      calories:
        totals.calories + scaleMacro(ingredient.nutritionPer100g.calories, ingredient.grams),
      proteinGrams:
        totals.proteinGrams +
        scaleMacro(ingredient.nutritionPer100g.proteinGrams, ingredient.grams),
      fatGrams:
        totals.fatGrams + scaleMacro(ingredient.nutritionPer100g.fatGrams, ingredient.grams),
      carbsGrams:
        totals.carbsGrams + scaleMacro(ingredient.nutritionPer100g.carbsGrams, ingredient.grams),
    }),
    {
      grams: 0,
      calories: 0,
      proteinGrams: 0,
      fatGrams: 0,
      carbsGrams: 0,
    },
  );
}

async function writePremadeDishesCache(uid: string, dishes: PremadeDishRecord[]): Promise<void> {
  await AsyncStorage.setItem(getCacheKey(uid), JSON.stringify(dishes));
}

export async function invalidatePremadeDishesCache(uid: string): Promise<void> {
  await AsyncStorage.removeItem(getCacheKey(uid));
}

export async function refreshPremadeDishesCache(uid: string): Promise<PremadeDishRecord[]> {
  const snapshot = await getDocs(collection(db, 'users', uid, 'premadeDishes'));
  const dishes = snapshot.docs
    .map(
      (dishSnapshot) =>
        ({
          id: dishSnapshot.id,
          ...(dishSnapshot.data() as PremadeDishDoc),
        }) as PremadeDishRecord,
    )
    .sort((left, right) => left.name.localeCompare(right.name));

  await writePremadeDishesCache(uid, dishes);
  return dishes;
}

export async function getPremadeDishesWithCache(uid: string): Promise<PremadeDishRecord[]> {
  const cached = await AsyncStorage.getItem(getCacheKey(uid));

  if (cached) {
    void refreshPremadeDishesCache(uid);
    return JSON.parse(cached) as PremadeDishRecord[];
  }

  return refreshPremadeDishesCache(uid);
}

export async function savePremadeDish(
  uid: string,
  input: SavePremadeDishInput,
): Promise<PremadeDishRecord> {
  const trimmedName = input.name.trim();
  const ref = input.id
    ? doc(db, 'users', uid, 'premadeDishes', input.id)
    : doc(collection(db, 'users', uid, 'premadeDishes'));
  const ingredients = input.ingredients.map((ingredient) => ({
    ...ingredient,
    grams: Math.max(1, Math.round(ingredient.grams)),
  }));
  const totals = calculatePremadeDishTotals(ingredients);
  const nowIso = new Date().toISOString();

  await setDoc(
    ref,
    {
      name: trimmedName,
      ingredients,
      totals,
      createdAt: input.createdAt ?? serverTimestamp(),
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  );

  await invalidatePremadeDishesCache(uid);

  return {
    id: ref.id,
    name: trimmedName,
    ingredients,
    totals,
    createdAt: input.createdAt ?? nowIso,
    updatedAt: nowIso,
  };
}

export async function deletePremadeDish(uid: string, dishId: string): Promise<void> {
  await deleteDoc(doc(db, 'users', uid, 'premadeDishes', dishId));
  await invalidatePremadeDishesCache(uid);
}
