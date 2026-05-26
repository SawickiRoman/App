import React from 'react';
import { NavigationContainer, type NavigationContainerRef } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { ActivityIndicator, Text, View } from 'react-native';
import * as Notifications from 'expo-notifications';
import { AuthStack } from './AuthStack';
import { AppTabs } from './AppTabs';
import { OnboardingStack } from './OnboardingStack';
import { useTranslation } from '../i18n';
import { useTheme } from '../theme';
import { useAuthStore } from '../store/authStore';
import {
  getUserProfileWithCache,
  onAuthChange,
  requiresEmailVerification,
  resolveSessionUserForAccess,
} from '../services/auth';
import { getCurrentProfileWithCache } from '../services/profile';
import { getSettingsWithCache } from '../services/settings';
import { recordSessionHeartbeat } from '../services/sessionSecurity';
import { sweepExpiredDayCaches } from '../services/offlineCache';
import { isWeightReminderNotificationRequest } from '../services/weightReminders';
import {
  WeightPromptModalScreen,
  type WeightPromptModalParams,
} from '../screens/weight/WeightPromptModalScreen';

export type RootStackParamList = {
  Auth: undefined;
  Onboarding: undefined;
  App: undefined;
  WeightPromptModal: WeightPromptModalParams | undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();

function SplashGate() {
  const { colors } = useTheme();
  const { t } = useTranslation();

  return (
    <View
      style={{
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.background,
        gap: 16,
      }}
    >
      <ActivityIndicator color={colors.primary} size="large" />
      <Text style={{ color: colors.textSecondary }}>{t('common.loading')}</Text>
    </View>
  );
}

export function RootNavigator() {
  const navigationRef = React.useRef<NavigationContainerRef<RootStackParamList>>(null);
  const { colors } = useTheme();
  const { t } = useTranslation();
  const {
    user,
    profile,
    isHydrating,
    setUser,
    setProfile,
    setCurrentProfile,
    setSettings,
    setHydrating,
  } = useAuthStore();

  React.useEffect(() => {
    void sweepExpiredDayCaches().catch(() => undefined);
  }, []);

  React.useEffect(() => {
    let isActive = true;
    let requestId = 0;

    setHydrating(true);

    const unsubscribe = onAuthChange(async (nextUser) => {
      const currentRequest = ++requestId;

      if (!nextUser) {
        setUser(null);
        setProfile(null);
        setCurrentProfile(null);
        setSettings(null);
        if (isActive) {
          setHydrating(false);
        }
        return;
      }

      try {
        const resolvedUser = await resolveSessionUserForAccess(nextUser);
        const [nextProfile, currentProfile, settings] = await Promise.all([
          getUserProfileWithCache(resolvedUser.uid),
          getCurrentProfileWithCache(resolvedUser.uid),
          getSettingsWithCache(resolvedUser.uid),
        ]);
        void recordSessionHeartbeat().catch(() => undefined);

        if (isActive && currentRequest === requestId) {
          setUser(resolvedUser);
          setProfile(nextProfile);
          setCurrentProfile(currentProfile);
          setSettings(settings);
        }
      } finally {
        if (isActive && currentRequest === requestId) {
          setHydrating(false);
        }
      }
    });

    return () => {
      isActive = false;
      unsubscribe();
    };
  }, [setCurrentProfile, setHydrating, setProfile, setSettings, setUser]);

  const openWeightPromptFromNotification = React.useCallback(() => {
    if (!user || !profile?.onboardingComplete || !navigationRef.current) {
      return;
    }

    navigationRef.current.navigate('WeightPromptModal');
  }, [profile?.onboardingComplete, user]);

  React.useEffect(() => {
    const handleNotificationResponse = (response: Notifications.NotificationResponse) => {
      if (isWeightReminderNotificationRequest(response.notification.request)) {
        openWeightPromptFromNotification();
      }
    };

    try {
      const lastResponse = Notifications.getLastNotificationResponse();
      if (lastResponse) {
        handleNotificationResponse(lastResponse);
      }
    } catch {
      // Expo can surface an empty native response in tests/dev reloads; listener still handles real taps.
    }

    const subscription = Notifications.addNotificationResponseReceivedListener(
      handleNotificationResponse,
    );

    return () => {
      subscription.remove();
    };
  }, [openWeightPromptFromNotification]);

  const initialAuthRoute = React.useMemo(() => {
    if (!user) {
      return 'Login' as const;
    }

    if (requiresEmailVerification(user)) {
      return 'VerifyEmailGate' as const;
    }

    if (!profile) {
      return 'NicknamePrompt' as const;
    }

    return 'Login' as const;
  }, [profile, user]);

  return (
    <NavigationContainer ref={navigationRef}>
      <Stack.Navigator
        screenOptions={{
          headerShown: false,
          animation: 'fade',
          contentStyle: { backgroundColor: colors.background },
        }}
      >
        {isHydrating ? (
          <Stack.Screen name="Auth" component={SplashGate} />
        ) : user && profile?.onboardingComplete ? (
          <Stack.Screen name="App" component={AppTabs} />
        ) : user && profile ? (
          <Stack.Screen name="Onboarding" component={OnboardingStack} />
        ) : (
          <Stack.Screen name="Auth">
            {() => (
              <AuthStack
                key={initialAuthRoute}
                initialRouteName={initialAuthRoute}
                verifyEmail={user?.email ?? undefined}
              />
            )}
          </Stack.Screen>
        )}
        <Stack.Screen
          name="WeightPromptModal"
          component={WeightPromptModalScreen}
          options={{
            title: t('weight.promptTitle'),
            presentation: 'modal',
            headerShown: true,
            contentStyle: { backgroundColor: colors.background },
            headerStyle: { backgroundColor: colors.background },
            headerTintColor: colors.textPrimary,
          }}
        />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
