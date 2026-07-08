import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import type { PremadeDishRecord } from '../services/premadeDishes';
import { useTranslation } from '../i18n';
import { useTheme } from '../theme';
import { MoreScreen } from '../screens/more/MoreScreen';
import { GoalsScreen } from '../screens/more/GoalsScreen';
import { ManualWeightEntryScreen } from '../screens/more/ManualWeightEntryScreen';
import { LanguageScreen } from '../screens/more/LanguageScreen';
import { ReminderSettingsScreen } from '../screens/more/ReminderSettingsScreen';
import { PremadeManageScreen } from '../screens/more/PremadeManageScreen';
import { PremadeEditorScreen } from '../screens/meal/PremadeEditorScreen';
import { TermsScreen } from '../screens/more/TermsScreen';
import { FeedbackScreen } from '../screens/more/FeedbackScreen';
import { SubscriptionScreen } from '../screens/more/SubscriptionScreen';
import { ConnectionsListScreen } from '../screens/connections/ConnectionsListScreen';
import { smoothStackTransitionOptions } from './transitions';

export type MoreStackParamList = {
  MoreHome: undefined;
  Goals: undefined;
  ManualWeightEntry: undefined;
  Language: undefined;
  ReminderSettings: undefined;
  PremadeManage: undefined;
  PremadeEditor:
    | {
        dish?: PremadeDishRecord;
      }
    | undefined;
  Terms: undefined;
  Feedback: undefined;
  Connections: undefined;
  Subscription: undefined;
};

const Stack = createNativeStackNavigator<MoreStackParamList>();

export function MoreStack() {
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
        name="MoreHome"
        component={MoreScreen}
        options={{ title: t('more.title'), headerTitle: '' }}
      />
      <Stack.Screen
        name="Goals"
        component={GoalsScreen}
        options={{ title: t('more.goals'), headerTitle: '' }}
      />
      <Stack.Screen
        name="ManualWeightEntry"
        component={ManualWeightEntryScreen}
        options={{ title: t('weight.manualEntryTitle') }}
      />
      <Stack.Screen
        name="Language"
        component={LanguageScreen}
        options={{ title: t('more.language') }}
      />
      <Stack.Screen
        name="ReminderSettings"
        component={ReminderSettingsScreen}
        options={{ title: t('more.reminders') }}
      />
      <Stack.Screen
        name="PremadeManage"
        component={PremadeManageScreen}
        options={{ title: t('more.premadeDishes'), headerTitle: '' }}
      />
      <Stack.Screen
        name="PremadeEditor"
        component={PremadeEditorScreen}
        options={({ route }) => ({
          title: route.params?.dish ? t('meal.editPremade') : t('meal.createPremade'),
        })}
      />
      <Stack.Screen
        name="Terms"
        component={TermsScreen}
        options={{ title: t('more.terms'), headerTitle: '' }}
      />
      <Stack.Screen
        name="Connections"
        component={ConnectionsListScreen}
        options={{ title: t('connections.title'), headerTitle: '' }}
      />
      <Stack.Screen
        name="Subscription"
        component={SubscriptionScreen}
        options={{ title: t('subscription.title'), headerTitle: '' }}
      />
      <Stack.Screen
        name="Feedback"
        component={FeedbackScreen}
        options={{ title: t('more.feedback') }}
      />
    </Stack.Navigator>
  );
}
