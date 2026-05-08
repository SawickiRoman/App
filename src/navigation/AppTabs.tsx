import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { BottomTabBar } from '../components/BottomTabBar';
import { useTranslation } from '../i18n';
import { AddMealStack } from './AddMealStack';
import { ConnectionsStack } from './ConnectionsStack';
import { DashboardStack } from './DashboardStack';
import { MoreStack } from './MoreStack';
import { StatsStack } from './StatsStack';

export type AppTabsParamList = {
  Dashboard: undefined;
  Stats: undefined;
  Add: undefined;
  Connections: undefined;
  More: undefined;
};

const Tab = createBottomTabNavigator<AppTabsParamList>();

export function AppTabs() {
  const { t } = useTranslation();

  return (
    <Tab.Navigator
      tabBar={(props) => <BottomTabBar {...props} />}
      screenOptions={{ headerShown: false, animation: 'none' }}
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
        name="Connections"
        component={ConnectionsStack}
        options={{ tabBarLabel: t('connections.title') }}
      />
      <Tab.Screen name="More" component={MoreStack} options={{ tabBarLabel: t('more.title') }} />
    </Tab.Navigator>
  );
}
