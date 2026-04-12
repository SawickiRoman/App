import type { Sex } from '../store/onboardingStore';

interface BmrInput {
  sex: Sex;
  weightKg: number;
  heightCm: number;
  age: number;
}

export function calculateBmr({ sex, weightKg, heightCm, age }: BmrInput): number {
  const sexOffset = sex === 'male' ? 5 : -161;
  return Math.round(10 * weightKg + 6.25 * heightCm - 5 * age + sexOffset);
}
