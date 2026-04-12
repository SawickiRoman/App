import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { cmToFtIn, ftInToCm, kgToLb, lbToKg } from '../utils/units';

export type Sex = 'male' | 'female';
export type WeightUnit = 'kg' | 'lb';
export type HeightUnit = 'cm' | 'ft-in';
export type GoalDirection = 'lose' | 'maintain' | 'gain';
export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'very';

export interface OnboardingDraft {
  sex: Sex | null;
  age: string;
  weightUnit: WeightUnit;
  weight: string;
  heightUnit: HeightUnit;
  heightCm: string;
  heightFt: string;
  heightIn: string;
  goalDirection: GoalDirection | null;
  pace: string;
  activityLevel: ActivityLevel | null;
}

export interface PreviewGoals {
  calories: number;
  proteinGrams: number;
  fatGrams: number;
  carbsGrams: number;
  waterMl: number;
}

interface OnboardingState {
  draft: OnboardingDraft;
  hasHydrated: boolean;
  setField: <K extends keyof OnboardingDraft>(field: K, value: OnboardingDraft[K]) => void;
  hydrateComplete: () => void;
  reset: () => void;
}

export const initialDraft: OnboardingDraft = {
  sex: null,
  age: '',
  weightUnit: 'kg',
  weight: '',
  heightUnit: 'cm',
  heightCm: '',
  heightFt: '',
  heightIn: '',
  goalDirection: null,
  pace: '',
  activityLevel: null,
};

export const useOnboardingStore = create<OnboardingState>()(
  persist(
    (set) => ({
      draft: initialDraft,
      hasHydrated: false,
      setField: (field, value) =>
        set((state) => ({
          draft: {
            ...state.draft,
            [field]: value,
          },
        })),
      hydrateComplete: () => set({ hasHydrated: true }),
      reset: () => set({ draft: initialDraft, hasHydrated: true }),
    }),
    {
      name: 'gofit-onboarding',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({ draft: state.draft }),
      onRehydrateStorage: () => (state) => {
        state?.hydrateComplete();
      },
    },
  ),
);

export function getAnsweredQuestionCount(draft: OnboardingDraft): number {
  let count = 0;

  if (draft.sex) count += 1;
  if (Number(draft.age) > 0) count += 1;
  if (Number(draft.weight) > 0) count += 1;
  if (getHeightCm(draft) > 0) count += 1;
  if (draft.goalDirection) count += 1;
  if (draft.goalDirection === 'maintain' || Number(draft.pace) > 0) count += 1;
  if (draft.activityLevel) count += 1;

  return count;
}

export function canProceedFromStep(
  draft: OnboardingDraft,
  step: 'sex' | 'age' | 'weight' | 'height' | 'goalDirection' | 'pace' | 'activityLevel',
): boolean {
  switch (step) {
    case 'sex':
      return draft.sex !== null;
    case 'age':
      return Number(draft.age) > 0;
    case 'weight':
      return Number(draft.weight) > 0;
    case 'height':
      return getHeightCm(draft) > 0;
    case 'goalDirection':
      return draft.goalDirection !== null;
    case 'pace':
      return draft.goalDirection === 'maintain' || Number(draft.pace) > 0;
    case 'activityLevel':
      return draft.activityLevel !== null;
  }
}

export function getWeightKg(draft: OnboardingDraft): number {
  const weight = Number(draft.weight);

  if (!Number.isFinite(weight) || weight <= 0) {
    return 0;
  }

  return draft.weightUnit === 'kg' ? weight : lbToKg(weight);
}

export function getHeightCm(draft: OnboardingDraft): number {
  if (draft.heightUnit === 'cm') {
    const height = Number(draft.heightCm);
    return Number.isFinite(height) && height > 0 ? height : 0;
  }

  const feet = Number(draft.heightFt);
  const inches = Number(draft.heightIn);

  if (!Number.isFinite(feet) || feet < 0 || !Number.isFinite(inches) || inches < 0) {
    return 0;
  }

  if (feet === 0 && inches === 0) {
    return 0;
  }

  return ftInToCm(feet, inches);
}

export function buildPreviewGoals(draft: OnboardingDraft): PreviewGoals {
  const weightKg = Math.max(getWeightKg(draft), 1);
  const activityBonus =
    draft.activityLevel === 'very'
      ? 450
      : draft.activityLevel === 'moderate'
        ? 300
        : draft.activityLevel === 'light'
          ? 150
          : 0;
  const directionModifier =
    draft.goalDirection === 'lose'
      ? -Math.round(Number(draft.pace || '0') * 550)
      : draft.goalDirection === 'gain'
        ? Math.round(Number(draft.pace || '0') * 550)
        : 0;

  const calories = Math.max(
    1200,
    Math.round(1700 + weightKg * 8 + activityBonus + directionModifier),
  );
  const proteinGrams = Math.round((calories * 0.3) / 4);
  const fatGrams = Math.round((calories * 0.3) / 9);
  const carbsGrams = Math.round((calories * 0.4) / 4);
  const waterMl = Math.round((weightKg * 35) / 100) * 100;

  return { calories, proteinGrams, fatGrams, carbsGrams, waterMl };
}

export function getDisplayWeight(draft: OnboardingDraft): string {
  if (!draft.weight) {
    return '';
  }

  const weight = Number(draft.weight);
  if (!Number.isFinite(weight)) {
    return '';
  }

  return draft.weightUnit === 'kg' ? draft.weight : kgToLb(lbToKg(weight)).toFixed(0);
}

export function getDisplayHeightFtIn(heightCm: number): { feet: string; inches: string } {
  if (heightCm <= 0) {
    return { feet: '', inches: '' };
  }

  const converted = cmToFtIn(heightCm);
  return { feet: String(converted.feet), inches: String(converted.inches) };
}
