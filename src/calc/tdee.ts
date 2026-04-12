import type { ActivityLevel } from '../store/onboardingStore';

const multipliers: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  very: 1.725,
};

export function calculateTdee(bmr: number, activityLevel: ActivityLevel): number {
  return Math.round(bmr * multipliers[activityLevel]);
}
