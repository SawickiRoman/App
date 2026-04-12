import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useTheme } from '../theme';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { Screen } from '../components/Screen';
import { PrimaryButton } from '../components/PrimaryButton';
import { signOutSession } from '../services/auth';
import { useTranslation } from '../i18n';
import { useAuthStore } from '../store/authStore';
import { requestCurrentLocation } from '../services/location';
import { getWeather } from '../services/weather';
import { updateWeatherAdjustment } from '../services/profile';
import { ensureTodayDayDoc } from '../services/dashboard';
import { format } from 'date-fns';

export type AppTabsParamList = {
  Dashboard: undefined;
  Add: undefined;
  More: undefined;
};

const Tab = createBottomTabNavigator<AppTabsParamList>();

// Placeholder screens — replaced in Sessions 6, 7, 10
function PlaceholderScreen({ name }: { name: string }) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const user = useAuthStore((state) => state.user);
  const currentProfile = useAuthStore((state) => state.currentProfile);
  const setCurrentProfile = useAuthStore((state) => state.setCurrentProfile);
  const [status, setStatus] = React.useState<string>(t('dashboard.weatherPending'));
  const [waterNotice, setWaterNotice] = React.useState<string>('');

  React.useEffect(() => {
    let isActive = true;

    async function bootstrap() {
      if (!user?.uid) {
        return;
      }

      await ensureTodayDayDoc(user.uid, format(new Date(), 'yyyy-MM-dd'));

      if (!currentProfile) {
        return;
      }

      try {
        const location = await requestCurrentLocation();

        if (!location.granted || !location.coords) {
          if (isActive) {
            setStatus(t('dashboard.locationDenied'));
            setWaterNotice(
              t('dashboard.waterGoalCurrent', {
                waterMl: currentProfile.goals.waterMl,
              }),
            );
          }
          return;
        }

        const weather = await getWeather(location.coords.latitude, location.coords.longitude);
        const nextProfile = await updateWeatherAdjustment(user.uid, currentProfile, weather);

        if (isActive) {
          setCurrentProfile(nextProfile);
          setStatus(
            t('dashboard.weatherStatus', {
              tempC: weather.tempC,
              state: weather.isHot ? t('dashboard.weatherHot') : t('dashboard.weatherMild'),
            }),
          );
          setWaterNotice(
            weather.isHot
              ? t('dashboard.waterGoalHot', { waterMl: nextProfile.goals.waterMl })
              : t('dashboard.waterGoalCurrent', { waterMl: nextProfile.goals.waterMl }),
          );
        }
      } catch {
        if (isActive) {
          setStatus(t('dashboard.weatherUnavailable'));
          setWaterNotice(
            currentProfile
              ? t('dashboard.waterGoalCurrent', {
                  waterMl: currentProfile.goals.waterMl,
                })
              : '',
          );
        }
      }
    }

    void bootstrap();

    return () => {
      isActive = false;
    };
  }, [currentProfile, setCurrentProfile, t, user?.uid]);

  return (
    <Screen>
      <View style={styles.dashboardScreen}>
        <Text style={[styles.dashboardTitle, { color: colors.textPrimary }]}>{name}</Text>
        <Text style={[styles.dashboardBody, { color: colors.textSecondary }]}>{status}</Text>
        {waterNotice ? (
          <View
            style={[styles.banner, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <Text style={[styles.bannerText, { color: colors.textPrimary }]}>{waterNotice}</Text>
          </View>
        ) : null}
      </View>
    </Screen>
  );
}

function MoreScreen() {
  const { colors } = useTheme();
  const { t } = useTranslation();

  return (
    <Screen>
      <View style={styles.moreScreen}>
        <Text style={[styles.moreTitle, { color: colors.textPrimary }]}>{t('more.title')}</Text>
        <PrimaryButton label={t('auth.logout')} onPress={signOutSession} />
      </View>
    </Screen>
  );
}

function CenterFabTabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const { colors } = useTheme();

  return (
    <View
      style={[styles.tabBar, { backgroundColor: colors.surface, borderTopColor: colors.border }]}
    >
      {state.routes.map((route, index) => {
        const { options } = descriptors[route.key];
        const isFocused = state.index === index;
        const isCenter = index === 1;

        const onPress = () => {
          const event = navigation.emit({
            type: 'tabPress',
            target: route.key,
            canPreventDefault: true,
          });
          if (!isFocused && !event.defaultPrevented) {
            navigation.navigate(route.name);
          }
        };

        if (isCenter) {
          return (
            <TouchableOpacity
              key={route.key}
              onPress={onPress}
              style={styles.fabWrapper}
              accessibilityRole="button"
            >
              <View style={[styles.fab, { backgroundColor: colors.primary }]}>
                <Text style={styles.fabIcon}>+</Text>
              </View>
            </TouchableOpacity>
          );
        }

        return (
          <TouchableOpacity
            key={route.key}
            onPress={onPress}
            style={styles.tabItem}
            accessibilityRole="button"
            accessibilityState={{ selected: isFocused }}
          >
            <Text
              style={[
                styles.tabLabel,
                { color: isFocused ? colors.primary : colors.textSecondary },
              ]}
            >
              {route.name}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

export function AppTabs() {
  const { t } = useTranslation();

  return (
    <Tab.Navigator
      tabBar={(props) => <CenterFabTabBar {...props} />}
      screenOptions={{ headerShown: false }}
    >
      <Tab.Screen
        name="Dashboard"
        children={() => <PlaceholderScreen name={t('dashboard.title')} />}
      />
      <Tab.Screen name="Add" children={() => <PlaceholderScreen name={t('meal.addMeal')} />} />
      <Tab.Screen name="More" component={MoreScreen} />
    </Tab.Navigator>
  );
}

const styles = StyleSheet.create({
  tabBar: {
    flexDirection: 'row',
    height: 64,
    borderTopWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    height: '100%',
  },
  tabLabel: {
    fontSize: 12,
    fontWeight: '500',
  },
  fabWrapper: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fab: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  fabIcon: {
    fontSize: 28,
    color: '#FFFFFF',
    lineHeight: 32,
  },
  moreScreen: {
    flex: 1,
    justifyContent: 'center',
    gap: 24,
  },
  moreTitle: {
    fontSize: 28,
    fontWeight: '700',
    textAlign: 'center',
  },
  dashboardScreen: {
    flex: 1,
    justifyContent: 'center',
    gap: 16,
  },
  dashboardTitle: {
    fontSize: 32,
    fontWeight: '700',
    textAlign: 'center',
  },
  dashboardBody: {
    fontSize: 16,
    lineHeight: 24,
    textAlign: 'center',
  },
  banner: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  bannerText: {
    fontSize: 15,
    fontWeight: '600',
    lineHeight: 22,
    textAlign: 'center',
  },
});
