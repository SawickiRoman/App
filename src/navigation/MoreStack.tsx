import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useTranslation } from '../i18n';
import { useTheme } from '../theme';
import { MoreScreen } from '../screens/more/MoreScreen';
import { ReminderSettingsScreen } from '../screens/more/ReminderSettingsScreen';

export type MoreStackParamList = {
  MoreHome: undefined;
  ReminderSettings: undefined;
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
        name="ReminderSettings"
        component={ReminderSettingsScreen}
        options={{ title: t('more.reminders') }}
      />
    </Stack.Navigator>
  );
}
