import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import type { OpenFoodFactsFood } from '../services/openFoodFacts';
import type { PremadeDishRecord } from '../services/premadeDishes';
import type { MealType } from '../types/firestore';
import { useTranslation } from '../i18n';
import { useTheme } from '../theme';
import { AddMealModalScreen } from '../screens/meal/AddMealModalScreen';
import { BarcodeScanScreen } from '../screens/meal/BarcodeScanScreen';
import { SearchFoodScreen } from '../screens/meal/SearchFoodScreen';
import { SpeechFoodSearchScreen } from '../screens/meal/SpeechFoodSearchScreen';
import { FoodDetailScreen } from '../screens/meal/FoodDetailScreen';
import { PremadeListScreen } from '../screens/meal/PremadeListScreen';
import { PremadeEditorScreen } from '../screens/meal/PremadeEditorScreen';
import { smoothStackTransitionOptions } from './transitions';

export type AddMealStackParamList = {
  AddMealModal: undefined;
  SearchFood: {
    mealType: MealType;
  };
  BarcodeScan: {
    mealType: MealType;
  };
  SpeechFoodSearch: {
    mealType: MealType;
  };
  PremadeList: {
    mealType: MealType;
  };
  PremadeEditor:
    | {
        dish?: PremadeDishRecord;
      }
    | undefined;
  FoodDetail: {
    mealType: MealType;
    productId: string;
    initialFood?: OpenFoodFactsFood | null;
    source?: 'open_food_facts' | 'curated_food' | 'local_food';
    skipLookup?: boolean;
    autoOpenNutritionEditor?: boolean;
  };
};

const Stack = createNativeStackNavigator<AddMealStackParamList>();

export function AddMealStack() {
  const { colors } = useTheme();
  const { t } = useTranslation();

  return (
    <Stack.Navigator
      screenOptions={{
        ...smoothStackTransitionOptions,
        headerShown: true,
        headerShadowVisible: false,
        headerStyle: {
          backgroundColor: colors.background,
        },
        headerTintColor: colors.textPrimary,
        headerTitleStyle: {
          fontWeight: '700',
        },
        contentStyle: {
          backgroundColor: colors.background,
        },
      }}
    >
      <Stack.Screen
        name="AddMealModal"
        component={AddMealModalScreen}
        options={{ title: t('meal.addMeal') }}
      />
      <Stack.Screen
        name="SearchFood"
        component={SearchFoodScreen}
        options={{ title: t('meal.search') }}
      />
      <Stack.Screen
        name="BarcodeScan"
        component={BarcodeScanScreen}
        options={{ title: t('meal.barcode') }}
      />
      <Stack.Screen
        name="SpeechFoodSearch"
        component={SpeechFoodSearchScreen}
        options={{ title: t('meal.speech') }}
      />
      <Stack.Screen
        name="PremadeList"
        component={PremadeListScreen}
        options={{ title: t('meal.premade'), headerTitle: '' }}
      />
      <Stack.Screen
        name="PremadeEditor"
        component={PremadeEditorScreen}
        options={({ route }) => ({
          title: route.params?.dish ? t('meal.editPremade') : t('meal.createPremade'),
        })}
      />
      <Stack.Screen
        name="FoodDetail"
        component={FoodDetailScreen}
        options={{ title: t('meal.foodDetail') }}
      />
    </Stack.Navigator>
  );
}
