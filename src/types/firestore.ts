export type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snack';

export interface UserMealEntry {
  id: string;
  name: string;
  brand?: string | null;
  mealType: MealType;
  calories: number;
  proteinGrams: number;
  fatGrams: number;
  carbsGrams: number;
  grams: number;
  createdAt: string;
  source: 'open_food_facts' | 'premade';
  productId?: string | null;
  imageUrl?: string | null;
}

export interface UserAccountDoc {
  uid: string;
  nickname: string;
  email: string;
  createdAt: unknown;
  onboardingComplete: boolean;
}

export interface UserProfileCurrentDoc {
  sex: 'male' | 'female';
  age: number;
  weightKg: number;
  heightCm: number;
  goalDirection: 'lose' | 'maintain' | 'gain';
  paceKgPerWeek: number;
  activityLevel: 'sedentary' | 'light' | 'moderate' | 'very';
  goals: {
    calories: number;
    proteinGrams: number;
    fatGrams: number;
    carbsGrams: number;
    waterMl: number;
  };
  weather?: {
    tempC: number;
    isHot: boolean;
    adjustedWaterMl: number;
    updatedAt: string;
  };
  updatedAt: unknown;
}

export interface UserDayDoc {
  date: string;
  totals: {
    calories: number;
    proteinGrams: number;
    fatGrams: number;
    carbsGrams: number;
  };
  meals: UserMealEntry[];
  water_ml: number;
}

export interface PremadeDishDoc {
  name: string;
  servings: number;
  calories: number;
  proteinGrams: number;
  fatGrams: number;
  carbsGrams: number;
  createdAt: unknown;
}

export interface UserSettingsDoc {
  theme: 'system' | 'light' | 'dark';
  language: 'en';
  weekStart: 'sunday' | 'monday';
  reminders: {
    enabled: boolean;
    intervalMinutes: number;
    quietHours: {
      start: string;
      end: string;
    };
  };
  updatedAt: unknown;
}
