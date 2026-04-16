import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { addDays, format, startOfWeek } from 'date-fns';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { CaloriesDonut } from '../../components/CaloriesDonut';
import { MacrosHalfPie } from '../../components/MacrosHalfPie';
import { Screen } from '../../components/Screen';
import { SkeletonBlock } from '../../components/Skeleton';
import { WaterBar } from '../../components/WaterBar';
import { WeekStrip } from '../../components/WeekStrip';
import { useTranslation } from '../../i18n';
import type { DashboardStackParamList } from '../../navigation/DashboardStack';
import {
  ensureTodayDayDoc,
  getEmptyDayDoc,
  subscribeToWeekDaySummaries,
  subscribeToDayDoc,
  type DayListenerState,
  type WeekDaySummary,
} from '../../services/dashboard';
import { requestCurrentLocation } from '../../services/location';
import { updateWeatherAdjustment } from '../../services/profile';
import { getWeather } from '../../services/weather';
import { useAuthStore } from '../../store/authStore';
import { useTheme } from '../../theme';
import { radius, spacing } from '../../theme/tokens';
import { shouldShowWeighInNudge } from '../../utils/goals';

type Props = NativeStackScreenProps<DashboardStackParamList, 'DashboardHome'>;

export function DashboardScreen({ navigation }: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const user = useAuthStore((state) => state.user);
  const currentProfile = useAuthStore((state) => state.currentProfile);
  const settings = useAuthStore((state) => state.settings);
  const setCurrentProfile = useAuthStore((state) => state.setCurrentProfile);
  const [selectedDate, setSelectedDate] = React.useState(new Date());
  const [bannerMessage, setBannerMessage] = React.useState(t('dashboard.weatherPending'));
  const [dayState, setDayState] = React.useState<DayListenerState>({
    status: 'loading',
    data: getEmptyDayDoc(format(new Date(), 'yyyy-MM-dd')),
  });
  const [weekSummaries, setWeekSummaries] = React.useState<WeekDaySummary[]>([]);

  const todayKey = format(new Date(), 'yyyy-MM-dd');
  const dateKey = format(selectedDate, 'yyyy-MM-dd');
  const waterGoal = currentProfile?.goals.waterMl ?? 0;
  const caloriesTarget = currentProfile?.goals.calories ?? 0;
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
            : t('dashboard.weatherStatus', {
                tempC: currentProfile.weather.tempC,
                state: t('dashboard.weatherMild'),
              }),
        );
        return;
      }

      try {
        const location = await requestCurrentLocation();

        if (!isMounted) {
          return;
        }

        if (!location.granted || !location.coords) {
          setBannerMessage(t('dashboard.locationDenied'));
          return;
        }

        const weather = await getWeather(location.coords.latitude, location.coords.longitude);
        const nextProfile = await updateWeatherAdjustment(user.uid, currentProfile, weather);

        if (!isMounted) {
          return;
        }

        setCurrentProfile(nextProfile);
        setBannerMessage(
          weather.isHot
            ? t('dashboard.waterGoalHot', { waterMl: nextProfile.goals.waterMl })
            : t('dashboard.weatherStatus', {
                tempC: weather.tempC,
                state: t('dashboard.weatherMild'),
              }),
        );
      } catch {
        if (isMounted) {
          setBannerMessage(t('dashboard.weatherUnavailable'));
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
      setDayState({
        status: 'error',
        data: getEmptyDayDoc(dateKey),
      });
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

  const renderContent = () => {
    if (dayState.status === 'loading') {
      return (
        <View style={[styles.skeletonCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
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
          style={[
            styles.feedbackCard,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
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
          <View
            style={[
              styles.feedbackCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.feedbackTitle, { color: colors.textPrimary }]}>
              {t('dashboard.noData')}
            </Text>
            <Text style={[styles.feedbackBody, { color: colors.textSecondary }]}>
              {t('dashboard.emptyBody')}
            </Text>
          </View>
        ) : null}

        <CaloriesDonut
          eaten={day.totals.calories}
          target={caloriesTarget}
          onPress={() => navigation.navigate('DayReport', { dateKey })}
        />

        <MacrosHalfPie
          proteinGrams={day.totals.proteinGrams}
          fatGrams={day.totals.fatGrams}
          carbsGrams={day.totals.carbsGrams}
          onPress={() =>
            navigation.navigate('MacroDetail', {
              proteinGrams: day.totals.proteinGrams,
              fatGrams: day.totals.fatGrams,
              carbsGrams: day.totals.carbsGrams,
              calorieTarget: caloriesTarget,
            })
          }
        />

        <WaterBar waterMl={day.water_ml} targetMl={waterGoal} />
      </>
    );
  };

  return (
    <Screen edges={['top']} noPadding>
      <ScrollView
        contentContainerStyle={[styles.content, { backgroundColor: colors.background }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <View style={styles.headerCopy}>
            <Text style={[styles.title, { color: colors.textPrimary }]}>
              {t('dashboard.title')}
            </Text>
            <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
              {t('dashboard.dateLabel', { date: format(selectedDate, 'MMM d') })}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={() => navigation.navigate('DayReport', { dateKey })}
            style={[
              styles.logButton,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.logButtonLabel, { color: colors.textPrimary }]}>
              {t('dashboard.dayLog')}
            </Text>
          </Pressable>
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

        {bannerMessage ? (
          <View
            style={[styles.banner, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <Text style={[styles.bannerText, { color: colors.textPrimary }]}>{bannerMessage}</Text>
          </View>
        ) : null}

        {showWeighInNudge ? (
          <View
            style={[styles.banner, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <Text style={[styles.bannerText, { color: colors.textPrimary }]}>
              {t('dashboard.weighInNudge')}
            </Text>
          </View>
        ) : null}

        {renderContent()}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
    paddingBottom: spacing.xxl,
    gap: spacing.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  headerCopy: {
    flex: 1,
  },
  title: {
    fontSize: 32,
    fontWeight: '800',
  },
  subtitle: {
    fontSize: 15,
    fontWeight: '600',
    marginTop: spacing.xs,
  },
  logButton: {
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  logButtonLabel: {
    fontSize: 13,
    fontWeight: '700',
  },
  banner: {
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
  },
  bannerText: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '600',
  },
  feedbackCard: {
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  skeletonCard: {
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.md,
  },
  feedbackTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  feedbackBody: {
    fontSize: 14,
    lineHeight: 20,
  },
});
