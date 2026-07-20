import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { BarChart } from '../../components/charts/BarChart';
import { Screen } from '../../components/Screen';
import { SkeletonBlock } from '../../components/Skeleton';
import { useTranslation } from '../../i18n';
import {
  getActiveCalorieSeries,
  getStatsDateRange,
  type StatPoint,
  type StatsPeriod,
} from '../../services/stats';
import { useAuthStore } from '../../store/authStore';
import { useTheme } from '../../theme';
import { radius, spacing, typography } from '../../theme/tokens';
import { PeriodPicker } from './components/PeriodPicker';

type State = { status: 'loading' | 'ready' | 'error'; data: StatPoint[] };

export function CaloriesBurnedHistoryScreen() {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const user = useAuthStore((state) => state.user);
  const [period, setPeriod] = React.useState<StatsPeriod>('7d');
  const [state, setState] = React.useState<State>({ status: 'loading', data: [] });

  React.useEffect(() => {
    if (!user?.uid) {
      setState({ status: 'error', data: [] });
      return;
    }
    let isActive = true;
    const range = getStatsDateRange(period);
    setState((current) => ({ ...current, status: 'loading' }));
    getActiveCalorieSeries(user.uid, range.fromDate, range.toDate)
      .then((data) => isActive && setState({ status: 'ready', data }))
      .catch((error: unknown) => {
        console.error('[CaloriesBurnedHistoryScreen] Failed to load active calorie series:', error);
        if (isActive) setState({ status: 'error', data: [] });
      });
    return () => {
      isActive = false;
    };
  }, [period, user?.uid]);

  const logged = state.data.filter((point) => point.value > 0);
  const average = logged.length
    ? Math.round(logged.reduce((sum, point) => sum + point.value, 0) / logged.length)
    : 0;

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.hero}>
          <Text style={[styles.title, { color: colors.textPrimary }]}>
            {t('stats.caloriesBurnedHistory')}
          </Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
            {t('stats.caloriesBurnedHistoryBody')}
          </Text>
        </View>
        <PeriodPicker value={period} onChange={setPeriod} />
        <View
          style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
        >
          {state.status === 'loading' ? (
            <SkeletonBlock height={260} borderRadius={radius.lg} />
          ) : state.status === 'error' ? (
            <Message title={t('errors.generic')} body={t('stats.errorBody')} />
          ) : logged.length === 0 ? (
            <Message
              title={t('stats.noBurnedCaloriesTitle')}
              body={t('stats.noBurnedCaloriesBody')}
            />
          ) : (
            <>
              <BarChart
                data={state.data}
                height={260}
                color={colors.primary}
                interactive={false}
                unit={t('common.kcal')}
                meanValue={average}
                showValueLabels={period === '7d'}
              />
              <View style={styles.summary}>
                <Text style={[styles.summaryLabel, { color: colors.textSecondary }]}>
                  {t('stats.loggedDays', { count: logged.length })}
                </Text>
                <Text style={[styles.summaryValue, { color: colors.textPrimary }]}>
                  {t('stats.averageKcal', { kcal: average })}
                </Text>
              </View>
            </>
          )}
        </View>
      </ScrollView>
    </Screen>
  );
}

function Message({ title, body }: { title: string; body: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.message}>
      <Text style={[styles.messageTitle, { color: colors.textPrimary }]}>{title}</Text>
      <Text style={[styles.messageBody, { color: colors.textSecondary }]}>{body}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingBottom: spacing.xxl, gap: spacing.md },
  hero: { gap: spacing.xs },
  title: { ...typography.largeTitle },
  subtitle: { ...typography.subhead },
  card: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.xl,
    padding: spacing.lg,
    gap: spacing.md,
  },
  summary: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md },
  summaryLabel: { ...typography.footnote, fontWeight: '700' },
  summaryValue: { ...typography.headline },
  message: {
    minHeight: 220,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    padding: spacing.lg,
  },
  messageTitle: { ...typography.title2, textAlign: 'center' },
  messageBody: { ...typography.subhead, textAlign: 'center' },
});
