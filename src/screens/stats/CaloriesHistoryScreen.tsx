import React from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { BarChart } from '../../components/charts/BarChart';
import { Screen } from '../../components/Screen';
import { SkeletonBlock } from '../../components/Skeleton';
import { useTranslation } from '../../i18n';
import {
  getCalorieDayHistory,
  getCalorieSeries,
  getStatsDateRange,
  type CalorieDayHistoryEntry,
  type StatPoint,
  type StatsPeriod,
} from '../../services/stats';
import { useAuthStore } from '../../store/authStore';
import { useTheme } from '../../theme';
import { radius, spacing, typography } from '../../theme/tokens';
import type { UserMealEntry } from '../../types/firestore';
import { PeriodPicker } from './components/PeriodPicker';

type HistoryState = {
  seriesStatus: 'loading' | 'ready' | 'error';
  daysStatus: 'loading' | 'ready' | 'error';
  series: StatPoint[];
  days: CalorieDayHistoryEntry[];
};

export function CaloriesHistoryScreen() {
  const { colors } = useTheme();
  const { t, i18n } = useTranslation();
  const user = useAuthStore((state) => state.user);
  const [period, setPeriod] = React.useState<StatsPeriod>('7d');
  const [expandedDate, setExpandedDate] = React.useState<string | null>(null);
  const [state, setState] = React.useState<HistoryState>({
    seriesStatus: 'loading',
    daysStatus: 'loading',
    series: [],
    days: [],
  });

  React.useEffect(() => {
    if (!user?.uid) {
      setState({ seriesStatus: 'error', daysStatus: 'error', series: [], days: [] });
      return;
    }

    let isActive = true;
    const range = getStatsDateRange(period);
    setExpandedDate(null);
    setState((current) => ({
      ...current,
      seriesStatus: 'loading',
      daysStatus: 'loading',
    }));

    Promise.allSettled([
      getCalorieSeries(user.uid, range.fromDate, range.toDate),
      getCalorieDayHistory(user.uid, range.fromDate, range.toDate),
    ]).then(([seriesResult, daysResult]) => {
      if (!isActive) return;
      if (seriesResult.status === 'rejected') {
        console.error(
          '[CaloriesHistoryScreen] Failed to load calorie series:',
          seriesResult.reason,
        );
      }
      if (daysResult.status === 'rejected') {
        console.error(
          '[CaloriesHistoryScreen] Failed to load daily meal history:',
          daysResult.reason,
        );
      }
      setState({
        seriesStatus: seriesResult.status === 'fulfilled' ? 'ready' : 'error',
        daysStatus: daysResult.status === 'fulfilled' ? 'ready' : 'error',
        series: seriesResult.status === 'fulfilled' ? seriesResult.value : [],
        days: daysResult.status === 'fulfilled' ? daysResult.value : [],
      });
    });

    return () => {
      isActive = false;
    };
  }, [period, user?.uid]);

  const nonZeroDays = state.series.filter((point) => point.value > 0);
  const average =
    nonZeroDays.length > 0
      ? Math.round(nonZeroDays.reduce((sum, point) => sum + point.value, 0) / nonZeroDays.length)
      : 0;

  return (
    <Screen noPadding>
      <FlatList
        data={state.days}
        keyExtractor={(item) => item.date}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          <View style={styles.headerContent}>
            <HistoryHero title={t('stats.caloriesHistory')} body={t('stats.caloriesHistoryBody')} />
            <PeriodPicker value={period} onChange={setPeriod} />
            <View
              style={[
                styles.chartCard,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              {state.seriesStatus === 'loading' ? (
                <SkeletonBlock height={260} borderRadius={radius.lg} />
              ) : state.seriesStatus === 'error' ? (
                <StateMessage title={t('errors.generic')} body={t('stats.errorBody')} />
              ) : nonZeroDays.length === 0 ? (
                <StateMessage title={t('stats.noCaloriesTitle')} body={t('stats.noCaloriesBody')} />
              ) : (
                <>
                  <BarChart
                    data={state.series}
                    height={260}
                    color={colors.secondary}
                    interactive={false}
                    unit={t('common.kcal')}
                    meanValue={average || null}
                    showValueLabels={period === '7d'}
                  />
                  <SummaryLine
                    label={t('stats.loggedDays', { count: nonZeroDays.length })}
                    value={t('stats.averageKcal', { kcal: average })}
                  />
                </>
              )}
            </View>
            {state.daysStatus === 'ready' && state.days.length > 0 ? (
              <View style={styles.sectionHeading}>
                <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
                  {t('stats.dailyHistory')}
                </Text>
                <Text style={[styles.sectionBody, { color: colors.textSecondary }]}>
                  {t('stats.dailyHistoryBody')}
                </Text>
              </View>
            ) : null}
            {state.daysStatus === 'error' ? (
              <View
                style={[
                  styles.historyError,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <Text style={[styles.historyErrorText, { color: colors.textSecondary }]}>
                  {t('stats.dailyHistoryError')}
                </Text>
              </View>
            ) : null}
          </View>
        }
        renderItem={({ item }) => (
          <DayHistoryRow
            day={item}
            expanded={expandedDate === item.date}
            locale={i18n.resolvedLanguage ?? i18n.language}
            onPress={() => setExpandedDate((current) => (current === item.date ? null : item.date))}
          />
        )}
      />
    </Screen>
  );
}

function DayHistoryRow({
  day,
  expanded,
  locale,
  onPress,
}: {
  day: CalorieDayHistoryEntry;
  expanded: boolean;
  locale: string;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const { t } = useTranslation();

  return (
    <View style={[styles.dayCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        accessibilityLabel={expanded ? t('stats.collapseDay') : t('stats.expandDay')}
        onPress={onPress}
        style={({ pressed }) => [styles.dayHeader, { opacity: pressed ? 0.7 : 1 }]}
      >
        <View style={styles.dayCopy}>
          <Text style={[styles.dayDate, { color: colors.textPrimary }]}>
            {formatHistoryDate(day.date, locale)}
          </Text>
          <Text style={[styles.dayMealCount, { color: colors.textSecondary }]}>
            {t('stats.mealsLogged', { count: day.meals.length })}
          </Text>
        </View>
        <View style={styles.dayValueBlock}>
          <Text style={[styles.dayCalories, { color: colors.secondary }]}>
            {day.calories} {t('common.kcal')}
          </Text>
          <Text style={[styles.chevron, { color: colors.textSecondary }]}>
            {expanded ? '⌃' : '⌄'}
          </Text>
        </View>
      </Pressable>
      {expanded ? (
        <View style={[styles.mealList, { borderTopColor: colors.border }]}>
          {day.meals.length === 0 ? (
            <Text style={[styles.emptyMeals, { color: colors.textSecondary }]}>
              {t('dashboard.noMealsLogged')}
            </Text>
          ) : (
            day.meals.map((meal, index) => (
              <MealHistoryRow key={meal.id} meal={meal} showBorder={index < day.meals.length - 1} />
            ))
          )}
        </View>
      ) : null}
    </View>
  );
}

function MealHistoryRow({ meal, showBorder }: { meal: UserMealEntry; showBorder: boolean }) {
  const { colors } = useTheme();
  const { t } = useTranslation();

  return (
    <View
      style={[
        styles.mealRow,
        showBorder && {
          borderBottomColor: colors.border,
          borderBottomWidth: StyleSheet.hairlineWidth,
        },
      ]}
    >
      <View style={styles.mealCopy}>
        <Text style={[styles.mealType, { color: colors.textSecondary }]}>
          {t(`meal.${meal.mealType}`)}
        </Text>
        <Text style={[styles.mealName, { color: colors.textPrimary }]}>{meal.name}</Text>
        <Text style={[styles.mealGrams, { color: colors.textSecondary }]}>
          {meal.grams} {t('common.g')}
        </Text>
      </View>
      <Text style={[styles.mealCalories, { color: colors.textPrimary }]}>
        {meal.calories} {t('common.kcal')}
      </Text>
    </View>
  );
}

function HistoryHero({ title, body }: { title: string; body: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.hero}>
      <Text style={[styles.title, { color: colors.textPrimary }]}>{title}</Text>
      <Text style={[styles.subtitle, { color: colors.textSecondary }]}>{body}</Text>
    </View>
  );
}

function StateMessage({ title, body }: { title: string; body: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.stateMessage}>
      <Text style={[styles.stateTitle, { color: colors.textPrimary }]}>{title}</Text>
      <Text style={[styles.stateBody, { color: colors.textSecondary }]}>{body}</Text>
    </View>
  );
}

function SummaryLine({ label, value }: { label: string; value: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.summaryLine}>
      <Text style={[styles.summaryLabel, { color: colors.textSecondary }]}>{label}</Text>
      <Text style={[styles.summaryValue, { color: colors.textPrimary }]}>{value}</Text>
    </View>
  );
}

function formatHistoryDate(date: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(new Date(`${date}T12:00:00`));
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.xxl,
    gap: spacing.sm,
  },
  headerContent: { gap: spacing.md, marginBottom: spacing.sm },
  hero: { gap: spacing.xs },
  title: { ...typography.largeTitle },
  subtitle: { ...typography.subhead },
  chartCard: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.xl,
    padding: spacing.lg,
    gap: spacing.md,
  },
  stateMessage: {
    minHeight: 220,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    padding: spacing.lg,
  },
  stateTitle: { ...typography.title2, textAlign: 'center' },
  stateBody: { ...typography.subhead, textAlign: 'center' },
  summaryLine: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md },
  summaryLabel: { ...typography.footnote, fontWeight: '700' },
  summaryValue: { ...typography.headline },
  sectionHeading: { gap: spacing.xs, marginTop: spacing.sm },
  sectionTitle: { ...typography.title2 },
  sectionBody: { ...typography.footnote },
  dayCard: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.lg,
    overflow: 'hidden',
    marginBottom: spacing.sm,
  },
  dayHeader: {
    minHeight: 76,
    padding: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  dayCopy: { flex: 1, gap: spacing.xs },
  dayDate: { ...typography.headline },
  dayMealCount: { ...typography.footnote },
  dayValueBlock: { alignItems: 'flex-end', gap: spacing.xs },
  dayCalories: { fontSize: 17, fontWeight: '800' },
  chevron: { fontSize: 18 },
  mealList: { borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: spacing.md },
  mealRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
  },
  mealCopy: { flex: 1, gap: 2 },
  mealType: { ...typography.label },
  mealName: { ...typography.headline },
  mealGrams: { ...typography.footnote },
  mealCalories: { fontSize: 15, fontWeight: '800' },
  emptyMeals: { ...typography.subhead, paddingVertical: spacing.md },
  historyError: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.lg,
    padding: spacing.md,
  },
  historyErrorText: { ...typography.subhead, textAlign: 'center' },
});
