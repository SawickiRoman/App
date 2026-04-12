import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { BottomTabBar } from '../components/BottomTabBar';
import { PrimaryButton } from '../components/PrimaryButton';
import { Screen } from '../components/Screen';
import { useTranslation } from '../i18n';
import { signOutSession } from '../services/auth';
import { useTheme } from '../theme';
import { DashboardStack } from './DashboardStack';

export type AppTabsParamList = {
  Dashboard: undefined;
  Add: undefined;
  More: undefined;
};

const Tab = createBottomTabNavigator<AppTabsParamList>();

function AddMealPlaceholderScreen() {
  const { colors } = useTheme();
  const { t } = useTranslation();

  return (
    <Screen>
      <View style={styles.placeholder}>
        <Text style={[styles.placeholderTitle, { color: colors.textPrimary }]}>
          {t('meal.addMeal')}
        </Text>
        <Text style={[styles.placeholderBody, { color: colors.textSecondary }]}>
          {t('meal.sessionPending')}
        </Text>
      </View>
    </Screen>
  );
}

function MoreScreen() {
  const { colors } = useTheme();
  const { t } = useTranslation();

  return (
    <Screen>
      <View style={styles.placeholder}>
        <Text style={[styles.placeholderTitle, { color: colors.textPrimary }]}>
          {t('more.title')}
        </Text>
        <PrimaryButton label={t('auth.logout')} onPress={signOutSession} />
      </View>
    </Screen>
  );
}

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
        component={AddMealPlaceholderScreen}
        options={{ tabBarLabel: t('meal.addMeal') }}
      />
      <Tab.Screen name="More" component={MoreScreen} options={{ tabBarLabel: t('more.title') }} />
    </Tab.Navigator>
  );
}

const styles = StyleSheet.create({
  placeholder: {
    flex: 1,
    justifyContent: 'center',
    gap: 24,
  },
  placeholderTitle: {
    fontSize: 30,
    fontWeight: '800',
    textAlign: 'center',
  },
  placeholderBody: {
    fontSize: 16,
    lineHeight: 24,
    textAlign: 'center',
  },
});
