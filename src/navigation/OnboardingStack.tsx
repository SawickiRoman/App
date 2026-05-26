import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { ActivityIndicator, Text, View } from 'react-native';
import { ActivityLevelScreen } from '../screens/onboarding/ActivityLevelScreen';
import { AgeScreen } from '../screens/onboarding/AgeScreen';
import { GoalDirectionScreen } from '../screens/onboarding/GoalDirectionScreen';
import { HeightScreen } from '../screens/onboarding/HeightScreen';
import { PaceScreen } from '../screens/onboarding/PaceScreen';
import { ResultsPreviewScreen } from '../screens/onboarding/ResultsPreviewScreen';
import { SexScreen } from '../screens/onboarding/SexScreen';
import { WeightScreen } from '../screens/onboarding/WeightScreen';
import { useOnboardingStore } from '../store/onboardingStore';
import { useTheme } from '../theme';
import { useTranslation } from '../i18n';

export type OnboardingStackParamList = {
  Sex: undefined;
  Age: undefined;
  Weight: undefined;
  Height: undefined;
  GoalDirection: undefined;
  Pace: undefined;
  ActivityLevel: undefined;
  ResultsPreview: undefined;
};

const Stack = createNativeStackNavigator<OnboardingStackParamList>();

export function OnboardingStack() {
  const hasHydrated = useOnboardingStore((state) => state.hasHydrated);
  const { colors } = useTheme();
  const { i18n, t } = useTranslation();

  if (!hasHydrated) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: colors.background,
          alignItems: 'center',
          justifyContent: 'center',
          gap: 16,
        }}
      >
        <ActivityIndicator color={colors.primary} size="large" />
        <Text style={{ color: colors.textSecondary }}>{t('common.loading')}</Text>
      </View>
    );
  }

  return (
    <Stack.Navigator
      screenOptions={{
        headerShown: false,
        contentStyle: {
          backgroundColor: colors.background,
        },
        animation:
          i18n.dir(i18n.resolvedLanguage ?? i18n.language) === 'rtl'
            ? 'slide_from_left'
            : 'slide_from_right',
      }}
    >
      <Stack.Screen name="Sex" component={SexScreen} />
      <Stack.Screen name="Age" component={AgeScreen} />
      <Stack.Screen name="Weight" component={WeightScreen} />
      <Stack.Screen name="Height" component={HeightScreen} />
      <Stack.Screen name="GoalDirection" component={GoalDirectionScreen} />
      <Stack.Screen name="Pace" component={PaceScreen} />
      <Stack.Screen name="ActivityLevel" component={ActivityLevelScreen} />
      <Stack.Screen name="ResultsPreview" component={ResultsPreviewScreen} />
    </Stack.Navigator>
  );
}
