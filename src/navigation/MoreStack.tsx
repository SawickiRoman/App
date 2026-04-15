import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import type { PremadeDishRecord } from '../services/premadeDishes';
import { useTranslation } from '../i18n';
import { useTheme } from '../theme';
import { MoreScreen } from '../screens/more/MoreScreen';
import { SettingsScreen } from '../screens/more/SettingsScreen';
import { GoalsScreen } from '../screens/more/GoalsScreen';
import { LanguageScreen } from '../screens/more/LanguageScreen';
import { ReminderSettingsScreen } from '../screens/more/ReminderSettingsScreen';
import { PremadeManageScreen } from '../screens/more/PremadeManageScreen';
import { PremadeEditorScreen } from '../screens/meal/PremadeEditorScreen';
import { TermsScreen } from '../screens/more/TermsScreen';

export type MoreStackParamList = {
  MoreHome: undefined;
  Settings: undefined;
  Goals: undefined;
  Language: undefined;
  ReminderSettings: undefined;
  PremadeManage: undefined;
  PremadeEditor:
    | {
        dish?: PremadeDishRecord;
      }
    | undefined;
  Terms: undefined;
};

const Stack = createNativeStackNavigator<MoreStackParamList>();

export function MoreStack() {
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
      <Stack.Screen name="MoreHome" component={MoreScreen} options={{ title: t('more.title') }} />
      <Stack.Screen
        name="Settings"
        component={SettingsScreen}
        options={{ title: t('more.settings') }}
      />
      <Stack.Screen name="Goals" component={GoalsScreen} options={{ title: t('more.goals') }} />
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
        options={{ title: t('more.premadeDishes') }}
      />
      <Stack.Screen
        name="PremadeEditor"
        component={PremadeEditorScreen}
        options={({ route }) => ({
          title: route.params?.dish ? t('meal.editPremade') : t('meal.createPremade'),
        })}
      />
      <Stack.Screen name="Terms" component={TermsScreen} options={{ title: t('more.terms') }} />
    </Stack.Navigator>
  );
}
