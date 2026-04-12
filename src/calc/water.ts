import type { ActivityLevel } from '../store/onboardingStore';

interface WaterInput {
  weightKg: number;
  activityLevel: ActivityLevel;
  isHotClimate: boolean;
}

const activityBonus: Record<ActivityLevel, number> = {
  sedentary: 0,
  light: 350,
  moderate: 700,
  very: 1000,
};

export function calculateWaterGoal({ weightKg, activityLevel, isHotClimate }: WaterInput): number {
  const base = weightKg * 35;
  const total = base + activityBonus[activityLevel] + (isHotClimate ? 500 : 0);
  return Math.round(total / 100) * 100;
}
