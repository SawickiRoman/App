import type { GoalDirection, Sex } from '../store/onboardingStore';

interface TargetInput {
  sex: Sex;
  tdee: number;
  goalDirection: GoalDirection;
  paceKgPerWeek: number;
}

export function calculateTargetCalories({
  sex,
  tdee,
  goalDirection,
  paceKgPerWeek,
}: TargetInput): number {
  const paceAdjustment =
    goalDirection === 'maintain' ? 0 : Math.round(Math.max(paceKgPerWeek, 0) * 1100);
  const rawTarget =
    goalDirection === 'lose'
      ? tdee - paceAdjustment
      : goalDirection === 'gain'
        ? tdee + paceAdjustment
        : tdee;
  const floor = sex === 'female' ? 1200 : 1500;

  return Math.max(rawTarget, floor);
}
