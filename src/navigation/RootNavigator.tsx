import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { ActivityIndicator, Text, View } from 'react-native';
import { AuthStack } from './AuthStack';
import { AppTabs } from './AppTabs';
import { OnboardingStack } from './OnboardingStack';
import { useTranslation } from '../i18n';
import { useTheme } from '../theme';
import { useAuthStore } from '../store/authStore';
import { getUserProfileWithCache, onAuthChange, requiresEmailVerification } from '../services/auth';
import { configureNotificationsAsync } from '../services/notifications';
import { getCurrentProfileWithCache } from '../services/profile';
import { getSettingsWithCache } from '../services/settings';

export type RootStackParamList = {
  Auth: undefined;
  Onboarding: undefined;
  App: undefined;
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
    void configureNotificationsAsync();
  }, []);

  React.useEffect(() => {
    let isActive = true;
    let requestId = 0;

    setHydrating(true);

    const unsubscribe = onAuthChange(async (nextUser) => {
      const currentRequest = ++requestId;

      setUser(nextUser);

      if (!nextUser) {
        setProfile(null);
        setCurrentProfile(null);
        setSettings(null);
        if (isActive) {
          setHydrating(false);
        }
        return;
      }

      try {
        const [nextProfile, currentProfile, settings] = await Promise.all([
          getUserProfileWithCache(nextUser.uid),
          getCurrentProfileWithCache(nextUser.uid),
          getSettingsWithCache(nextUser.uid),
        ]);

        if (isActive && currentRequest === requestId) {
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
    <NavigationContainer>
      <Stack.Navigator screenOptions={{ headerShown: false, animation: 'fade' }}>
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
      </Stack.Navigator>
    </NavigationContainer>
  );
}
