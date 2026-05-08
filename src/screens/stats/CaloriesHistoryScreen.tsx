import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { BarChart } from '../../components/charts/BarChart';
import { Screen } from '../../components/Screen';
import { SkeletonBlock } from '../../components/Skeleton';
import { useTranslation } from '../../i18n';
import { getCalorieSeries, getStatsDateRange } from '../../services/stats';
import type { StatPoint, StatsPeriod } from '../../services/stats';
import { useAuthStore } from '../../store/authStore';
import { useTheme } from '../../theme';
import { radius, spacing } from '../../theme/tokens';
import { PeriodPicker } from './components/PeriodPicker';

type HistoryState = {
  status: 'loading' | 'ready' | 'error';
  data: StatPoint[];
};

export function CaloriesHistoryScreen() {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const user = useAuthStore((state) => state.user);
  const [period, setPeriod] = React.useState<StatsPeriod>('7d');
  const [state, setState] = React.useState<HistoryState>({ status: 'loading', data: [] });

  React.useEffect(() => {
    if (!user?.uid) {
      setState({ status: 'error', data: [] });
      return;
    }

    let isActive = true;
    const uid = user.uid;

    setState((current) => ({ ...current, status: 'loading' }));
    const range = getStatsDateRange(period);
    getCalorieSeries(uid, range.fromDate, range.toDate)
      .then((data) => {
        if (isActive) {
          setState({ status: 'ready', data });
        }
      })
      .catch((error: unknown) => {
        console.error('[CaloriesHistoryScreen] Failed to load calorie series:', error);
        if (isActive) {
          setState({ status: 'error', data: [] });
        }
      });

    return () => {
      isActive = false;
    };
  }, [period, user?.uid]);

  const nonZeroDays = state.data.filter((point) => point.value > 0);
  const average =
    nonZeroDays.length > 0
      ? Math.round(nonZeroDays.reduce((sum, point) => sum + point.value, 0) / nonZeroDays.length)
      : 0;

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.hero}>
          <Text style={[styles.title, { color: colors.textPrimary }]}>
            {t('stats.caloriesHistory')}
          </Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
            {t('stats.caloriesHistoryBody')}
          </Text>
        </View>

        <PeriodPicker value={period} onChange={setPeriod} />

        <View
          style={[
            styles.chartCard,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          {state.status === 'loading' ? (
            <SkeletonBlock height={260} borderRadius={radius.lg} />
          ) : state.status === 'error' ? (
            <StateMessage title={t('errors.generic')} body={t('stats.errorBody')} />
          ) : nonZeroDays.length === 0 ? (
            <StateMessage title={t('stats.noCaloriesTitle')} body={t('stats.noCaloriesBody')} />
          ) : (
            <>
              <BarChart
                data={state.data}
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
      </ScrollView>
    </Screen>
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

const styles = StyleSheet.create({
  content: {
    paddingBottom: spacing.xxl,
    gap: spacing.md,
  },
  hero: {
    gap: spacing.xs,
  },
  title: {
    fontSize: 30,
    fontWeight: '800',
  },
  subtitle: {
    fontSize: 15,
    lineHeight: 22,
  },
  chartCard: {
    borderWidth: 1,
    borderRadius: radius.lg,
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
  stateTitle: {
    fontSize: 18,
    fontWeight: '800',
    textAlign: 'center',
  },
  stateBody: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
  summaryLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  summaryLabel: {
    fontSize: 13,
    fontWeight: '700',
  },
  summaryValue: {
    fontSize: 16,
    fontWeight: '800',
  },
});
