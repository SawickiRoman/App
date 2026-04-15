import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useTranslation } from '../i18n';
import { DashboardScreen } from '../screens/dashboard/DashboardScreen';
import { DayReportScreen } from '../screens/dashboard/DayReportScreen';
import { MacroDetailScreen } from '../screens/dashboard/MacroDetailScreen';
import { useTheme } from '../theme';

export type DashboardStackParamList = {
  DashboardHome: undefined;
  MacroDetail: {
    proteinGrams: number;
    fatGrams: number;
    carbsGrams: number;
    calorieTarget: number;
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
        name="DashboardHome"
        component={DashboardScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="MacroDetail"
        component={MacroDetailScreen}
        options={{ title: t('dashboard.macroBreakdown') }}
      />
      <Stack.Screen
        name="DayReport"
        component={DayReportScreen}
        options={{ title: t('dashboard.dayReport') }}
      />
    </Stack.Navigator>
  );
}
