import type { BasicDish, DailyMenuNutrition } from './dailyMenu';

const MIN_PORTION_GRAMS = 100;
const MAX_PORTION_GRAMS = 700;
const PORTION_STEP_GRAMS = 10;
const OPTIONAL_SNACK_IMPROVEMENT = 0.1;
const NEAR_BEST_SCORE_RANGE = 0.1;
const OPTIONAL_SNACK_BASE_CANDIDATES = 25;
const MAX_SHUFFLE_POOL_SIZE = 10;
const COOPERATIVE_TIME_SLICE_MS = 8;

type CoreMealType = 'breakfast' | 'lunch' | 'dinner';
type OptimizedMealType = CoreMealType | 'snack';

interface MealSlot {
  mealType: CoreMealType;
  goalRatio: number;
  categories: BasicDish['category'][];
}

interface CandidateDish {
  dish: BasicDish;
  mealType: OptimizedMealType;
  initialGrams: number;
}

interface OptimizedCandidate {
  meals: OptimizedDailyMenuMeal[];
  totals: DailyMenuNutrition;
  score: number;
  key: string;
}

export interface OptimizedDailyMenuMeal {
  dish: BasicDish;
  mealType: OptimizedMealType;
  grams: number;
  nutrition: DailyMenuNutrition;
}

export interface OptimizeDailyMenuInput {
  dishes: BasicDish[];
  random?: () => number;
  targets: DailyMenuNutrition;
}

export interface OptimizeDailyMenuAsyncInput extends OptimizeDailyMenuInput {
  signal?: AbortSignal;
}

const CORE_MEAL_SLOTS: MealSlot[] = [
  { mealType: 'breakfast', goalRatio: 0.3, categories: ['Breakfast'] },
  { mealType: 'lunch', goalRatio: 0.4, categories: ['Lunch', 'Main Course'] },
  { mealType: 'dinner', goalRatio: 0.3, categories: ['Main Course'] },
];

const OPTIONAL_SNACK_CATEGORIES: BasicDish['category'][] = [
  'Snacks',
  'Sides',
  'Salads',
  'Desserts',
];

export function calculateDailyMenuScore(
  nutrition: DailyMenuNutrition,
  targets: DailyMenuNutrition,
): number {
  return (
    normalizedDifference(nutrition.calories, targets.calories) +
    normalizedDifference(nutrition.proteinGrams, targets.proteinGrams) +
    normalizedDifference(nutrition.fatGrams, targets.fatGrams) +
    normalizedDifference(nutrition.carbsGrams, targets.carbsGrams)
  );
}

export function optimizeDailyMenu({
  dishes,
  random = Math.random,
  targets,
}: OptimizeDailyMenuInput): OptimizedDailyMenuMeal[] {
  const coreCandidateInputs = buildCoreCandidateInputs(dishes, targets);
  const coreCandidates = coreCandidateInputs.map((candidate) =>
    optimizeCandidate(candidate, targets),
  );
  const optionalCandidates = buildOptionalCandidateInputs(coreCandidates, dishes).map((candidate) =>
    optimizeCandidate(candidate, targets),
  );

  return selectOptimizedMeals(coreCandidates, optionalCandidates, random);
}

export async function optimizeDailyMenuAsync({
  dishes,
  random = Math.random,
  signal,
  targets,
}: OptimizeDailyMenuAsyncInput): Promise<OptimizedDailyMenuMeal[]> {
  const checkpoint = createCooperativeCheckpoint(signal);
  await checkpoint(true);

  const coreCandidates: OptimizedCandidate[] = [];
  for (const candidate of buildCoreCandidateInputs(dishes, targets)) {
    coreCandidates.push(optimizeCandidate(candidate, targets));
    const pendingYield = checkpoint();
    if (pendingYield) {
      await pendingYield;
    }
  }

  const optionalCandidates: OptimizedCandidate[] = [];
  for (const candidate of buildOptionalCandidateInputs(coreCandidates, dishes)) {
    optionalCandidates.push(optimizeCandidate(candidate, targets));
    const pendingYield = checkpoint();
    if (pendingYield) {
      await pendingYield;
    }
  }

  throwIfAborted(signal);
  return selectOptimizedMeals(coreCandidates, optionalCandidates, random);
}

function buildCoreCandidateInputs(
  dishes: BasicDish[],
  targets: DailyMenuNutrition,
): CandidateDish[][] {
  const slotCandidates = CORE_MEAL_SLOTS.map((slot) => {
    const candidates = dishes.filter((dish) => slot.categories.includes(dish.category));
    if (candidates.length === 0) {
      throw new Error(`No dishes available for ${slot.mealType}`);
    }
    return candidates.map<CandidateDish>((dish) => ({
      dish,
      mealType: slot.mealType,
      initialGrams: portionForCalories(
        dish.nutritionPer100g.calories,
        targets.calories * slot.goalRatio,
      ),
    }));
  });
  const candidateInputs: CandidateDish[][] = [];

  for (const breakfast of slotCandidates[0]) {
    for (const lunch of slotCandidates[1]) {
      for (const dinner of slotCandidates[2]) {
        if (new Set([breakfast.dish.id, lunch.dish.id, dinner.dish.id]).size === 3) {
          candidateInputs.push([breakfast, lunch, dinner]);
        }
      }
    }
  }

  if (candidateInputs.length === 0) {
    throw new Error('No unique daily menu combinations available');
  }
  return candidateInputs;
}

function buildOptionalCandidateInputs(
  coreCandidates: OptimizedCandidate[],
  dishes: BasicDish[],
): CandidateDish[][] {
  const snackDishes = dishes.filter((dish) => OPTIONAL_SNACK_CATEGORIES.includes(dish.category));
  const candidateInputs: CandidateDish[][] = [];

  for (const coreCandidate of [...coreCandidates]
    .sort(compareCandidates)
    .slice(0, OPTIONAL_SNACK_BASE_CANDIDATES)) {
    const coreDishes = coreCandidate.meals.map((meal) => meal.dish);
    for (const snack of snackDishes) {
      if (coreDishes.some((dish) => dish.id === snack.id)) {
        continue;
      }
      candidateInputs.push([
        ...coreCandidate.meals.map<CandidateDish>((meal) => ({
          dish: meal.dish,
          mealType: meal.mealType,
          initialGrams: meal.grams,
        })),
        { dish: snack, mealType: 'snack', initialGrams: MIN_PORTION_GRAMS },
      ]);
    }
  }
  return candidateInputs;
}

function selectOptimizedMeals(
  coreCandidates: OptimizedCandidate[],
  optionalCandidates: OptimizedCandidate[],
  random: () => number,
): OptimizedDailyMenuMeal[] {
  coreCandidates.sort(compareCandidates);
  optionalCandidates.sort(compareCandidates);
  const bestCoreScore = coreCandidates[0].score;
  const useOptionalSnack =
    optionalCandidates.length > 0 &&
    optionalCandidates[0].score <= bestCoreScore - OPTIONAL_SNACK_IMPROVEMENT;
  const candidates = useOptionalSnack ? optionalCandidates : coreCandidates;
  const bestScore = candidates[0].score;
  const shufflePool = uniqueCandidates(
    candidates.filter((candidate) => candidate.score <= bestScore + NEAR_BEST_SCORE_RANGE),
  ).slice(0, MAX_SHUFFLE_POOL_SIZE);
  const selectedIndex = Math.min(shufflePool.length - 1, Math.floor(random() * shufflePool.length));

  return shufflePool[selectedIndex].meals;
}

function createCooperativeCheckpoint(
  signal?: AbortSignal,
): (force?: boolean) => Promise<void> | undefined {
  let deadline = now() + COOPERATIVE_TIME_SLICE_MS;

  return (force = false) => {
    throwIfAborted(signal);
    if (!force && now() < deadline) {
      return undefined;
    }
    return new Promise<void>((resolve) => setTimeout(resolve, 0)).then(() => {
      throwIfAborted(signal);
      deadline = now() + COOPERATIVE_TIME_SLICE_MS;
    });
  };
}

function throwIfAborted(signal?: AbortSignal): void {
  if (!signal?.aborted) {
    return;
  }
  const error = new Error('Daily menu generation was cancelled');
  error.name = 'AbortError';
  throw error;
}

function now(): number {
  return typeof performance === 'undefined' ? Date.now() : performance.now();
}

function optimizeCandidate(
  candidateDishes: CandidateDish[],
  targets: DailyMenuNutrition,
): OptimizedCandidate {
  const grams = candidateDishes.map((candidate) => candidate.initialGrams);
  let improved = true;

  while (improved) {
    improved = false;
    for (let mealIndex = 0; mealIndex < candidateDishes.length; mealIndex += 1) {
      const previousGrams = grams[mealIndex];
      let bestGrams = previousGrams;
      let bestScore = scoreCandidate(candidateDishes, grams, targets);

      for (
        let nextGrams = MIN_PORTION_GRAMS;
        nextGrams <= MAX_PORTION_GRAMS;
        nextGrams += PORTION_STEP_GRAMS
      ) {
        grams[mealIndex] = nextGrams;
        const score = scoreCandidate(candidateDishes, grams, targets);
        if (score < bestScore) {
          bestScore = score;
          bestGrams = nextGrams;
        }
      }

      grams[mealIndex] = bestGrams;
      if (bestGrams !== previousGrams) {
        improved = true;
      }
    }
  }

  const meals = candidateDishes.map<OptimizedDailyMenuMeal>((candidate, index) => ({
    dish: candidate.dish,
    mealType: candidate.mealType,
    grams: grams[index],
    nutrition: scaleNutrition(candidate.dish.nutritionPer100g, grams[index] / 100),
  }));
  const totals = sumNutrition(meals.map((meal) => meal.nutrition));

  return {
    meals,
    totals,
    score: calculateDailyMenuScore(totals, targets),
    key: meals.map((meal) => `${meal.mealType}:${meal.dish.id}`).join('|'),
  };
}

function scoreCandidate(
  candidates: CandidateDish[],
  grams: number[],
  targets: DailyMenuNutrition,
): number {
  const totals = sumNutrition(
    candidates.map((candidate, index) =>
      scaleNutrition(candidate.dish.nutritionPer100g, grams[index] / 100),
    ),
  );
  return calculateDailyMenuScore(totals, targets);
}

function uniqueCandidates(candidates: OptimizedCandidate[]): OptimizedCandidate[] {
  const seen = new Set<string>();
  return candidates.filter((candidate) => {
    if (seen.has(candidate.key)) {
      return false;
    }
    seen.add(candidate.key);
    return true;
  });
}

function compareCandidates(left: OptimizedCandidate, right: OptimizedCandidate): number {
  return left.score - right.score || left.key.localeCompare(right.key);
}

function portionForCalories(caloriesPer100g: number, targetCalories: number): number {
  const rawGrams = (targetCalories / Math.max(1, caloriesPer100g)) * 100;
  const roundedToStep = Math.round(rawGrams / PORTION_STEP_GRAMS) * PORTION_STEP_GRAMS;
  return Math.min(MAX_PORTION_GRAMS, Math.max(MIN_PORTION_GRAMS, roundedToStep));
}

function normalizedDifference(value: number, target: number): number {
  return Math.abs(value - target) / Math.max(1, target);
}

function scaleNutrition(nutrition: DailyMenuNutrition, multiplier: number): DailyMenuNutrition {
  return {
    calories: Math.round(nutrition.calories * multiplier),
    proteinGrams: Math.round(nutrition.proteinGrams * multiplier),
    fatGrams: Math.round(nutrition.fatGrams * multiplier),
    carbsGrams: Math.round(nutrition.carbsGrams * multiplier),
  };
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
