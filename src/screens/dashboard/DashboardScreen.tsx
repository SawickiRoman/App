import React from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation, type NavigationProp } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { addDays, format, startOfWeek } from 'date-fns';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { CaloriesDonut } from '../../components/CaloriesDonut';
import { MacrosHalfPie } from '../../components/MacrosHalfPie';
import { Screen } from '../../components/Screen';
import { SkeletonBlock } from '../../components/Skeleton';
import { WaterBar } from '../../components/WaterBar';
import { WaterQuickAddSheet } from '../../components/WaterQuickAddSheet';
import { WeekStrip } from '../../components/WeekStrip';
import { getNetCaloriesTarget } from '../../calc/healthCalories';
import { useTranslation } from '../../i18n';
import type { AppTabsParamList } from '../../navigation/AppTabs';
import type { DashboardStackParamList } from '../../navigation/DashboardStack';
import type { RootStackParamList } from '../../navigation/RootNavigator';
import {
  ensureTodayDayDoc,
  getEmptyDayDoc,
  subscribeToWeekDaySummaries,
  subscribeToDayDoc,
  type DayListenerState,
  type WeekDaySummary,
} from '../../services/dashboard';
import { addWaterToDay } from '../../services/dayWater';
import { requestCurrentLocation } from '../../services/location';
import { updateWeatherAdjustment } from '../../services/profile';
import { getWeather } from '../../services/weather';
import { subscribeToHealthSample } from '../../services/healthSamples';
import { useAuthStore } from '../../store/authStore';
import { useTheme } from '../../theme';
import { radius, spacing } from '../../theme/tokens';
import { shouldShowWeighInNudge } from '../../utils/goals';
import type { HealthSampleDoc } from '../../types/firestore';

type Props = NativeStackScreenProps<DashboardStackParamList, 'DashboardHome'>;

export function DashboardScreen({ navigation }: Props) {
  const rootNavigation = useNavigation<NavigationProp<RootStackParamList>>();
  const { colors } = useTheme();
  const { t } = useTranslation();
  const user = useAuthStore((state) => state.user);
  const currentProfile = useAuthStore((state) => state.currentProfile);
  const settings = useAuthStore((state) => state.settings);
  const setCurrentProfile = useAuthStore((state) => state.setCurrentProfile);
  const [selectedDate, setSelectedDate] = React.useState(new Date());
  const [bannerMessage, setBannerMessage] = React.useState<string | null>(
    t('dashboard.weatherPending'),
  );
  const [dayState, setDayState] = React.useState<DayListenerState>({
    status: 'loading',
    data: getEmptyDayDoc(format(new Date(), 'yyyy-MM-dd')),
  });
  const [weekSummaries, setWeekSummaries] = React.useState<WeekDaySummary[]>([]);
  const [healthSample, setHealthSample] = React.useState<HealthSampleDoc | null>(null);
  const [isWaterSheetVisible, setIsWaterSheetVisible] = React.useState(false);
  const [isSavingWater, setIsSavingWater] = React.useState(false);
  const appTabsNavigation = navigation.getParent<BottomTabNavigationProp<AppTabsParamList>>();

  const todayKey = format(new Date(), 'yyyy-MM-dd');
  const dateKey = format(selectedDate, 'yyyy-MM-dd');
  const waterGoal = currentProfile?.goals.waterMl ?? 0;
  const caloriesTarget = currentProfile?.goals.calories ?? 0;
  const netCaloriesTarget = getNetCaloriesTarget(caloriesTarget, healthSample?.activeKcal ?? 0);
  const weekStart = settings?.weekStart ?? 'sunday';
  const weekBase = React.useMemo(
    () => startOfWeek(selectedDate, { weekStartsOn: weekStart === 'monday' ? 1 : 0 }),
    [selectedDate, weekStart],
  );
  const weekStartKey = format(weekBase, 'yyyy-MM-dd');
  const weekEndKey = format(addDays(weekBase, 6), 'yyyy-MM-dd');
  const showWeighInNudge = currentProfile
    ? shouldShowWeighInNudge(currentProfile.lastWeighInAt)
    : false;

  React.useEffect(() => {
    let isMounted = true;

    async function bootstrapWeather() {
      if (!user?.uid || !currentProfile) {
        return;
      }

      if (currentProfile.weather?.updatedAt?.slice(0, 10) === todayKey) {
        setBannerMessage(
          currentProfile.weather.isHot
            ? t('dashboard.waterGoalHot', { waterMl: currentProfile.goals.waterMl })
            : null,
        );
        return;
      }

      try {
        const location = await requestCurrentLocation();
        if (!isMounted) return;

        if (!location.granted || !location.coords) {
          setBannerMessage(t('dashboard.locationDenied'));
          return;
        }

        const weather = await getWeather(location.coords.latitude, location.coords.longitude);
        if (!isMounted) return;

        setBannerMessage(
          weather.isHot
            ? t('dashboard.waterGoalHot', { waterMl: currentProfile.goals.waterMl })
            : null,
        );

        try {
          const nextProfile = await updateWeatherAdjustment(user.uid, currentProfile, weather);
          if (!isMounted) return;

          setCurrentProfile(nextProfile);
          setBannerMessage(
            weather.isHot
              ? t('dashboard.waterGoalHot', { waterMl: nextProfile.goals.waterMl })
              : null,
          );
        } catch {
          // Fetched weather is still useful even if persisting the water adjustment fails.
        }
      } catch {
        if (isMounted) {
          setBannerMessage(null);
        }
      }
    }

    void bootstrapWeather();
    return () => {
      isMounted = false;
    };
  }, [currentProfile, setCurrentProfile, t, todayKey, user?.uid]);

  React.useEffect(() => {
    if (!user?.uid) {
      setDayState({ status: 'error', data: getEmptyDayDoc(dateKey) });
      return;
    }
    if (dateKey === todayKey) {
      void ensureTodayDayDoc(user.uid, dateKey);
    }
    const unsubscribe = subscribeToDayDoc(user.uid, dateKey, setDayState);
    return unsubscribe;
  }, [dateKey, todayKey, user?.uid]);

  React.useEffect(() => {
    if (!user?.uid) {
      setWeekSummaries([]);
      return;
    }
    const unsubscribe = subscribeToWeekDaySummaries(
      user.uid,
      weekStartKey,
      weekEndKey,
      setWeekSummaries,
    );
    return unsubscribe;
  }, [user?.uid, weekEndKey, weekStartKey]);

  React.useEffect(() => {
    if (!user?.uid) {
      setHealthSample(null);
      return;
    }

    const unsubscribe = subscribeToHealthSample(user.uid, dateKey, setHealthSample, () => {
      setHealthSample(null);
    });
    return unsubscribe;
  }, [dateKey, user?.uid]);

  const handleAddWater = async (amountMl: number): Promise<boolean> => {
    if (!user?.uid) return false;
    const activeDateKey = dateKey;
    const previousWaterMl = dayState.data.water_ml;

    setDayState((current) => {
      if (current.data.date !== activeDateKey) return current;
      return {
        ...current,
        status: 'ready',
        data: { ...current.data, water_ml: current.data.water_ml + amountMl },
      };
    });
    setIsSavingWater(true);

    try {
      await addWaterToDay(user.uid, activeDateKey, amountMl);
      return true;
    } catch {
      setDayState((current) => {
        if (current.data.date !== activeDateKey) return current;
        return { ...current, data: { ...current.data, water_ml: previousWaterMl } };
      });
      Alert.alert(t('errors.generic'));
      return false;
    } finally {
      setIsSavingWater(false);
    }
  };

  const handleOpenAddMeal = () => {
    appTabsNavigation?.navigate('Add');
  };

  const renderContent = () => {
    if (dayState.status === 'loading') {
      return (
        <View style={[styles.skeletonCard, { backgroundColor: colors.surface }]}>
          <SkeletonBlock height={14} width="28%" />
          <SkeletonBlock height={32} width="52%" />
          <SkeletonBlock height={188} borderRadius={radius.lg} />
          <SkeletonBlock height={168} borderRadius={radius.lg} />
          <SkeletonBlock height={116} borderRadius={radius.lg} />
        </View>
      );
    }

    if (dayState.status === 'error') {
      return (
        <View
          style={[styles.feedbackCard, { backgroundColor: colors.surface, shadowColor: '#000' }]}
        >
          <Text style={[styles.feedbackTitle, { color: colors.textPrimary }]}>
            {t('errors.generic')}
          </Text>
          <Text style={[styles.feedbackBody, { color: colors.textSecondary }]}>
            {t('dashboard.errorBody')}
          </Text>
        </View>
      );
    }

    const day = dayState.data;
    const isEmpty = day.meals.length === 0 && day.totals.calories === 0 && day.water_ml === 0;

    return (
      <>
        {isEmpty ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('dashboard.emptyBody')}
            onPress={handleOpenAddMeal}
            style={({ pressed }) => [
              styles.feedbackCard,
              { backgroundColor: colors.surface, shadowColor: '#000' },
              pressed && styles.feedbackCardPressed,
            ]}
          >
            <Text style={[styles.feedbackBody, { color: colors.textSecondary }]}>
              {t('dashboard.emptyBody')}
            </Text>
          </Pressable>
        ) : null}

        <CaloriesDonut
          eaten={day.totals.calories}
          target={netCaloriesTarget}
          onPress={() => navigation.navigate('DayReport', { dateKey })}
        />

        <MacrosHalfPie
          proteinGrams={day.totals.proteinGrams}
          fatGrams={day.totals.fatGrams}
          carbsGrams={day.totals.carbsGrams}
          proteinTargetGrams={currentProfile?.goals.proteinGrams ?? 0}
          fatTargetGrams={currentProfile?.goals.fatGrams ?? 0}
          carbsTargetGrams={currentProfile?.goals.carbsGrams ?? 0}
          onPress={() =>
            navigation.navigate('MacroDetail', {
              dateKey,
              proteinGrams: day.totals.proteinGrams,
              fatGrams: day.totals.fatGrams,
              carbsGrams: day.totals.carbsGrams,
              calorieTarget: netCaloriesTarget,
              meals: day.meals,
            })
          }
        />

        <WaterBar
          waterMl={day.water_ml}
          targetMl={waterGoal}
          onAddPress={() => setIsWaterSheetVisible(true)}
          addDisabled={dayState.status !== 'ready' || isSavingWater}
        />
      </>
    );
  };

  return (
    <Screen edges={['top']} noPadding>
      <>
        <ScrollView
          contentContainerStyle={[styles.content, { backgroundColor: colors.background }]}
          showsVerticalScrollIndicator={false}
        >
          {/* Large-title iOS header */}
          <View style={styles.header}>
            <View style={styles.headerCopy}>
              <Text style={[styles.title, { color: colors.textPrimary }]}>
                {t('dashboard.title')}
              </Text>
              <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
                {t('dashboard.dateLabel', { date: format(selectedDate, 'MMM d') })}
              </Text>
            </View>
          </View>

          <WeekStrip
            selectedDate={selectedDate}
            weekStart={weekStart}
            calorieTarget={caloriesTarget}
            daySummaries={weekSummaries}
            onSelectDate={(nextDate) => {
              setSelectedDate(nextDate);
              navigation.navigate('DayReport', { dateKey: format(nextDate, 'yyyy-MM-dd') });
            }}
          />

          {/* Info banners — accent line style, no border-card */}
          {bannerMessage ? (
            <View
              style={[
                styles.banner,
                { backgroundColor: colors.surface, borderLeftColor: colors.secondary },
              ]}
            >
              <Text style={[styles.bannerText, { color: colors.textPrimary }]}>
                {bannerMessage}
              </Text>
            </View>
          ) : null}

          {showWeighInNudge ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => rootNavigation.navigate('WeightPromptModal')}
              style={[
                styles.banner,
                { backgroundColor: colors.surface, borderLeftColor: colors.primary },
              ]}
            >
              <Text style={[styles.bannerText, { color: colors.textPrimary }]}>
                {t('dashboard.weighInNudge')}
              </Text>
              <Text style={[styles.bannerAction, { color: colors.primary }]}>
                {t('dashboard.weighInAction')}
              </Text>
            </Pressable>
          ) : null}

          {renderContent()}
        </ScrollView>

        <WaterQuickAddSheet
          visible={isWaterSheetVisible}
          isSubmitting={isSavingWater}
          onClose={() => setIsWaterSheetVisible(false)}
          onSubmit={handleAddWater}
        />
      </>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
    paddingBottom: spacing.xxl + spacing.lg,
    gap: spacing.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  headerCopy: {
    flex: 1,
  },
  title: {
    fontSize: 34,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 15,
    fontWeight: '400',
    marginTop: 3,
    letterSpacing: -0.1,
  },
  // Accent-line info banners
  banner: {
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    borderLeftWidth: 4,
  },
  bannerText: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '500',
  },
  bannerAction: {
    fontSize: 13,
    fontWeight: '800',
    marginTop: spacing.xs,
  },
  feedbackCard: {
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  feedbackCardPressed: {
    opacity: 0.86,
  },
  skeletonCard: {
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.md,
  },
  feedbackTitle: {
    fontSize: 17,
    fontWeight: '600',
  },
  feedbackBody: {
    fontSize: 15,
    lineHeight: 20,
  },
});
