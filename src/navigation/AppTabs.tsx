import React from 'react';
import { createBottomTabNavigator, type BottomTabBarProps } from '@react-navigation/bottom-tabs';
import type { NavigatorScreenParams } from '@react-navigation/native';
import { BottomTabBar } from '../components/BottomTabBar';
import { useTranslation } from '../i18n';
import { AddMealStack, type AddMealStackParamList } from './AddMealStack';
import { ConnectionsStack } from './ConnectionsStack';
import { DashboardStack } from './DashboardStack';
import { MoreStack, type MoreStackParamList } from './MoreStack';
import { StatsStack } from './StatsStack';
import { useTheme } from '../theme';
import {
  useProductWalkthroughStore,
  type ProductWalkthroughStep,
} from '../features/productWalkthrough/productWalkthroughStore';

export type AppTabsParamList = {
  Dashboard: undefined;
  Stats: undefined;
  Add: NavigatorScreenParams<AddMealStackParamList> | undefined;
  Connections: undefined;
  More: NavigatorScreenParams<MoreStackParamList> | undefined;
};

const Tab = createBottomTabNavigator<AppTabsParamList>();

export function getWalkthroughDestinationTab(
  step: ProductWalkthroughStep | null,
): keyof AppTabsParamList | null {
  if (step === 2) return 'Add';
  if (step && step >= 3) return 'More';
  return null;
}

function WalkthroughBottomTabBar(props: BottomTabBarProps) {
  const activeStep = useProductWalkthroughStore((state) => state.activeStep);

  React.useEffect(() => {
    const destination = getWalkthroughDestinationTab(activeStep);
    if (destination === 'Add') {
      props.navigation.navigate('Add', { screen: 'AddMealModal' });
    } else if (destination === 'More') {
      props.navigation.navigate('More', { screen: 'MoreHome' });
    }
  }, [activeStep, props.navigation]);

  return <BottomTabBar {...props} />;
}

export function AppTabs() {
  const { t } = useTranslation();
  const { colors } = useTheme();

  return (
    <Tab.Navigator
      tabBar={(props) => <WalkthroughBottomTabBar {...props} />}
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
        name="Connections"
        component={ConnectionsStack}
        options={{ tabBarLabel: t('connections.title') }}
      />
      <Tab.Screen name="More" component={MoreStack} options={{ tabBarLabel: t('more.title') }} />
    </Tab.Navigator>
  );
}
