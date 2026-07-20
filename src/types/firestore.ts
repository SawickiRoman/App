export type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snack';
export type GoalDirection = 'lose' | 'maintain' | 'gain';
export type MealServingUnit = 'g' | 'ml' | 'oz';
export type SubscriptionEntitlementStatus = 'free' | 'premium' | 'tester';
export type SubscriptionEntitlementSource = 'none' | 'google_play' | 'manual_tester';
export type SubscriptionProductId = 'premium_monthly' | 'premium_yearly';

export interface SubscriptionEntitlement {
  status: SubscriptionEntitlementStatus;
  source: SubscriptionEntitlementSource;
  productId: SubscriptionProductId | null;
  purchaseTokenHash: string | null;
  expiresAtMillis: number | null;
  expiresAt: string | null;
}

export interface UserGoalTargets {
  calories: number;
  proteinGrams: number;
  fatGrams: number;
  carbsGrams: number;
  waterMl: number;
}

export interface DailyMenuIngredient {
  name: string;
  quantityText: string;
}

export interface DailyMenuDishDoc {
  name: string;
  category: 'Breakfast' | 'Lunch' | 'Main Course' | 'Salads' | 'Sides' | 'Snacks' | 'Desserts';
  nutritionPer100g: {
    calories: number;
    proteinGrams: number;
    fatGrams: number;
    carbsGrams: number;
  };
  ingredients: DailyMenuIngredient[];
  source: string;
  sourceRecipeId: string;
  hasIngredientWeights: boolean;
  dataVersion: number;
  updatedAt: unknown;
}

export interface UserGoalOverrides {
  calories: number | null;
  proteinGrams: number | null;
  fatGrams: number | null;
  carbsGrams: number | null;
}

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
  servingAmount?: number;
  servingUnit?: MealServingUnit;
  createdAt: string;
  source: 'open_food_facts' | 'curated_food' | 'local_food' | 'premade';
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
  startingWeightKg?: number;
  desiredWeightKg?: number;
  heightCm: number;
  goalDirection: GoalDirection;
  paceKgPerWeek: number;
  activityLevel: 'sedentary' | 'light' | 'moderate' | 'very';
  lastWeighInAt?: string;
  lastWeightCarryForwardAt?: string;
  goals: UserGoalTargets;
  computedGoals?: UserGoalTargets;
  goalOverrides?: UserGoalOverrides;
  updatedAt: unknown;
}

export type WeightEntrySource = 'manual' | 'carryForward';

export interface WeightEntryDoc {
  weightKg: number;
  source: WeightEntrySource;
  createdAt: unknown;
  carriedFromDate?: string;
}

export interface HealthSampleDoc {
  date: string;
  steps: number;
  activeKcal: number;
  sleepMinutes: number;
  weightKg: number | null;
  source: 'health_connect';
  selectedSourceIds?: string[];
  metricSourceSummary?: Partial<
    Record<
      'steps' | 'activeKcal' | 'sleepMinutes' | 'weightKg',
      {
        selectedSourceIds: string[];
        usedFallback: boolean;
      }
    >
  >;
  syncedAt: string;
  updatedAt?: unknown;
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

export interface PremadeDishIngredient {
  id: string;
  source: 'open_food_facts' | 'curated_food' | 'local_food' | 'manual';
  name: string;
  brand?: string | null;
  imageUrl?: string | null;
  productId?: string | null;
  grams: number;
  nutritionPer100g: {
    calories: number;
    proteinGrams: number;
    fatGrams: number;
    carbsGrams: number;
  };
}

export interface PremadeDishTotals {
  grams: number;
  calories: number;
  proteinGrams: number;
  fatGrams: number;
  carbsGrams: number;
}

export interface PremadeDishDoc {
  name: string;
  ingredients: PremadeDishIngredient[];
  totals: PremadeDishTotals;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface UserSettingsDoc {
  theme: 'system' | 'light' | 'dark';
  language: 'en' | 'he' | 'ru';
  weekStart: 'sunday' | 'monday';
  updatedAt: unknown;
}
