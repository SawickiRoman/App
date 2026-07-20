import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useTranslation } from '../i18n';
import { DashboardScreen } from '../screens/dashboard/DashboardScreen';
import { DayReportScreen } from '../screens/dashboard/DayReportScreen';
import { MacroDetailScreen } from '../screens/dashboard/MacroDetailScreen';
import { useTheme } from '../theme';
import type { UserMealEntry } from '../types/firestore';
import { smoothStackTransitionOptions } from './transitions';

export type DashboardStackParamList = {
  DashboardHome: undefined;
  MacroDetail: {
    dateKey: string;
    proteinGrams: number;
    fatGrams: number;
    carbsGrams: number;
    calorieTarget: number;
    meals: UserMealEntry[];
  };
  DayReport:
    | {
        dateKey?: string;
      }
    | undefined;
};

const Stack = createNativeStackNavigator<DashboardStackParamList>();

export function DashboardStack() {
  const { colors } = useTheme();
  const { t } = useTranslation();

  return (
    <Stack.Navigator
      initialRouteName="DashboardHome"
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
        name="DashboardHome"
        component={DashboardScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="MacroDetail"
        component={MacroDetailScreen}
        options={{ title: t('dashboard.macroBreakdown'), headerTitle: '' }}
      />
      <Stack.Screen
        name="DayReport"
        component={DayReportScreen}
        options={{ title: t('dashboard.dayReport'), headerTitle: '' }}
      />
    </Stack.Navigator>
  );
}
