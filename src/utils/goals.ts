import type { GoalDirection, UserGoalOverrides, UserGoalTargets } from '../types/firestore';

export function roundWeightKg(value: number): number {
  return Math.round(value * 10) / 10;
}

export function buildDefaultDesiredWeightKg(
  weightKg: number,
  goalDirection: GoalDirection,
): number {
  if (!Number.isFinite(weightKg) || weightKg <= 0) {
    return 0;
  }

  if (goalDirection === 'maintain') {
    return roundWeightKg(weightKg);
  }

  const delta = goalDirection === 'lose' ? -5 : 5;
  return roundWeightKg(Math.max(weightKg + delta, 1));
}

export function normalizeGoalOverrides(
  overrides?: Partial<UserGoalOverrides> | null,
): UserGoalOverrides {
  return {
    calories: normalizeOptionalGoalNumber(overrides?.calories),
    proteinGrams: normalizeOptionalGoalNumber(overrides?.proteinGrams),
    fatGrams: normalizeOptionalGoalNumber(overrides?.fatGrams),
    carbsGrams: normalizeOptionalGoalNumber(overrides?.carbsGrams),
  };
}

export function applyGoalOverrides(
  goals: UserGoalTargets,
  overrides?: Partial<UserGoalOverrides> | null,
): UserGoalTargets {
  const normalizedOverrides = normalizeGoalOverrides(overrides);

  return {
    ...goals,
    calories: normalizedOverrides.calories ?? goals.calories,
    proteinGrams: normalizedOverrides.proteinGrams ?? goals.proteinGrams,
    fatGrams: normalizedOverrides.fatGrams ?? goals.fatGrams,
    carbsGrams: normalizedOverrides.carbsGrams ?? goals.carbsGrams,
  };
}

export function shouldPromptGoalRecalculation(
  previousWeightKg: number,
  nextWeightKg: number,
): boolean {
  return Math.abs(roundWeightKg(nextWeightKg) - roundWeightKg(previousWeightKg)) > 0.5;
}

export function shouldShowWeighInNudge(lastWeighInAt?: string | null, now = new Date()): boolean {
  if (!lastWeighInAt) {
    return true;
  }

  const parsed = new Date(lastWeighInAt);
  if (Number.isNaN(parsed.getTime())) {
    return true;
  }

  const elapsedDays = Math.floor((now.getTime() - parsed.getTime()) / 86_400_000);
  return elapsedDays >= 7;
}

function normalizeOptionalGoalNumber(value: number | null | undefined): number | null {
  if (value === null || value === undefined) {
    return null;
  }

  if (!Number.isFinite(value) || value <= 0) {
    return null;
  }

  return Math.round(value);
}
