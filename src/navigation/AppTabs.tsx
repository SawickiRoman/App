import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { BottomTabBar } from '../components/BottomTabBar';
import { useTranslation } from '../i18n';
import { AddMealStack } from './AddMealStack';
import { DashboardStack } from './DashboardStack';
import { MoreStack } from './MoreStack';

export type AppTabsParamList = {
  Dashboard: undefined;
  Add: undefined;
  More: undefined;
};

const Tab = createBottomTabNavigator<AppTabsParamList>();

export function AppTabs() {
  const { t } = useTranslation();

  return (
    <Tab.Navigator
      tabBar={(props) => <BottomTabBar {...props} />}
      screenOptions={{ headerShown: false }}
    >
      <Tab.Screen
        name="Dashboard"
        component={DashboardStack}
        options={{ tabBarLabel: t('dashboard.title') }}
      />
      <Tab.Screen
        name="Add"
        component={AddMealStack}
        options={{ tabBarLabel: t('meal.addMeal') }}
      />
      <Tab.Screen name="More" component={MoreStack} options={{ tabBarLabel: t('more.title') }} />
    </Tab.Navigator>
  );
}
