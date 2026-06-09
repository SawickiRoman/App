import type { ActivityLevel } from '../store/onboardingStore';

interface WaterInput {
  weightKg: number;
  activityLevel: ActivityLevel;
}

const activityBonus: Record<ActivityLevel, number> = {
  sedentary: 0,
  light: 350,
  moderate: 700,
  very: 1000,
};

export function calculateWaterGoal({ weightKg, activityLevel }: WaterInput): number {
  const base = weightKg * 32;
  const total = base + activityBonus[activityLevel];
  return Math.round(total / 100) * 100;
}
