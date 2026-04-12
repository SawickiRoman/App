import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import type { OpenFoodFactsFood } from '../services/openFoodFacts';
import type { MealType } from '../types/firestore';
import { useTranslation } from '../i18n';
import { useTheme } from '../theme';
import { AddMealModalScreen } from '../screens/meal/AddMealModalScreen';
import { SearchFoodScreen } from '../screens/meal/SearchFoodScreen';
import { FoodDetailScreen } from '../screens/meal/FoodDetailScreen';

export type AddMealStackParamList = {
  AddMealModal: undefined;
  SearchFood: {
    mealType: MealType;
  };
  FoodDetail: {
    mealType: MealType;
    productId: string;
    initialFood?: OpenFoodFactsFood;
  };
};

const Stack = createNativeStackNavigator<AddMealStackParamList>();

export function AddMealStack() {
  const { colors } = useTheme();
  const { t } = useTranslation();

  return (
    <Stack.Navigator
      screenOptions={{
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
        name="FoodDetail"
        component={FoodDetailScreen}
        options={{ title: t('meal.foodDetail') }}
      />
    </Stack.Navigator>
  );
}
