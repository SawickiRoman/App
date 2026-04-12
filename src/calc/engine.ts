import type { ActivityLevel, GoalDirection, Sex } from '../store/onboardingStore';
import { calculateBmr } from './bmr';
import { calculateMacroTargets } from './macros';
import { calculateTargetCalories } from './target';
import { calculateTdee } from './tdee';
import { calculateWaterGoal } from './water';

interface EngineInput {
  sex: Sex;
  age: number;
  weightKg: number;
  heightCm: number;
  goalDirection: GoalDirection;
  paceKgPerWeek: number;
  activityLevel: ActivityLevel;
  isHotClimate?: boolean;
}

export function calculateDailyGoals({
  sex,
  age,
  weightKg,
  heightCm,
  goalDirection,
  paceKgPerWeek,
  activityLevel,
  isHotClimate = false,
}: EngineInput) {
  const bmr = calculateBmr({ sex, age, weightKg, heightCm });
  const tdee = calculateTdee(bmr, activityLevel);
  const calories = calculateTargetCalories({
    sex,
    tdee,
    goalDirection,
    paceKgPerWeek,
  });
  const macros = calculateMacroTargets(calories);
  const waterMl = calculateWaterGoal({ weightKg, activityLevel, isHotClimate });

  return {
    calories,
    ...macros,
    waterMl,
  };
}
