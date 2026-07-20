import React from 'react';
import { createBottomTabNavigator, type BottomTabBarProps } from '@react-navigation/bottom-tabs';
import type { NavigatorScreenParams } from '@react-navigation/native';
import { BottomTabBar } from '../components/BottomTabBar';
import { useTranslation } from '../i18n';
import { AddMealStack, type AddMealStackParamList } from './AddMealStack';
import { DailyMenuStack } from './DailyMenuStack';
import { DashboardStack } from './DashboardStack';
import { MoreStack, type MoreStackParamList } from './MoreStack';
import { StatsStack } from './StatsStack';
import { useTheme } from '../theme';

export type AppTabsParamList = {
  Dashboard: undefined;
  Stats: undefined;
  Add: NavigatorScreenParams<AddMealStackParamList> | undefined;
  DailyMenu: undefined;
  More: NavigatorScreenParams<MoreStackParamList> | undefined;
};

const Tab = createBottomTabNavigator<AppTabsParamList>();

export function AppTabs() {
  const { t } = useTranslation();
  const { colors } = useTheme();

  return (
    <Tab.Navigator
      initialRouteName="Dashboard"
      tabBar={(props: BottomTabBarProps) => <BottomTabBar {...props} />}
      screenOptions={{
        headerShown: false,
        animation: 'none',
        sceneStyle: { backgroundColor: colors.background },
      }}
    >
      <Tab.Screen
        name="Dashboard"
        component={DashboardStack}
        options={{ tabBarLabel: t('dashboard.title') }}
      />
      <Tab.Screen name="Stats" component={StatsStack} options={{ tabBarLabel: t('stats.title') }} />
      <Tab.Screen
        name="Add"
        component={AddMealStack}
        options={{ tabBarLabel: t('meal.addMeal') }}
      />
      <Tab.Screen
        name="DailyMenu"
        component={DailyMenuStack}
        options={{ tabBarLabel: t('dailyMenu.title') }}
      />
      <Tab.Screen name="More" component={MoreStack} options={{ tabBarLabel: t('more.title') }} />
    </Tab.Navigator>
  );
}
