import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useTranslation } from '../i18n';
import { CaloriesHistoryScreen } from '../screens/stats/CaloriesHistoryScreen';
import { CaloriesBurnedHistoryScreen } from '../screens/stats/CaloriesBurnedHistoryScreen';
import { StatsHomeScreen } from '../screens/stats/StatsHomeScreen';
import { WeightHistoryScreen } from '../screens/stats/WeightHistoryScreen';
import { useTheme } from '../theme';
import { smoothStackTransitionOptions } from './transitions';

export type StatsStackParamList = {
  StatsHome: undefined;
  WeightHistory: undefined;
  CaloriesHistory: undefined;
  CaloriesBurnedHistory: undefined;
};

const Stack = createNativeStackNavigator<StatsStackParamList>();

export function StatsStack() {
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
      <Stack.Screen name="StatsHome" component={StatsHomeScreen} options={{ headerShown: false }} />
      <Stack.Screen
        name="WeightHistory"
        component={WeightHistoryScreen}
        options={{ title: t('stats.weightHistory'), headerTitle: '' }}
      />
      <Stack.Screen
        name="CaloriesHistory"
        component={CaloriesHistoryScreen}
        options={{ title: t('stats.caloriesHistory'), headerTitle: '' }}
      />
      <Stack.Screen
        name="CaloriesBurnedHistory"
        component={CaloriesBurnedHistoryScreen}
        options={{ title: t('stats.caloriesBurnedHistory'), headerTitle: '' }}
      />
    </Stack.Navigator>
  );
}
