import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { LineChart } from '../../components/charts/LineChart';
import { Screen } from '../../components/Screen';
import { SkeletonBlock } from '../../components/Skeleton';
import { useTranslation } from '../../i18n';
import { getStatsDateRange, getWeightSeries } from '../../services/stats';
import type { StatPoint, StatsPeriod } from '../../services/stats';
import { useAuthStore } from '../../store/authStore';
import { useTheme } from '../../theme';
import { radius, spacing } from '../../theme/tokens';
import { PeriodPicker } from './components/PeriodPicker';

type HistoryState = {
  status: 'loading' | 'ready' | 'error';
  data: StatPoint[];
};

export function WeightHistoryScreen() {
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
    getWeightSeries(uid, range.fromDate, range.toDate)
      .then((data) => {
        if (isActive) {
          setState({ status: 'ready', data });
        }
      })
      .catch((error: unknown) => {
        console.error('[WeightHistoryScreen] Failed to load weight series:', error);
        if (isActive) {
          setState({ status: 'error', data: [] });
        }
      });

    return () => {
      isActive = false;
    };
  }, [period, user?.uid]);

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.hero}>
          <Text style={[styles.title, { color: colors.textPrimary }]}>
            {t('stats.weightHistory')}
          </Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
            {t('stats.weightHistoryBody')}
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
          ) : state.data.length === 0 ? (
            <StateMessage title={t('stats.noWeightTitle')} body={t('stats.noWeightBody')} />
          ) : (
            <>
              <LineChart
                data={state.data}
                height={260}
                color={colors.primary}
                interactive={false}
                unit={t('common.kg')}
                meanValue={getMeanValue(state.data)}
                showValueLabels={period === '7d'}
              />
              <View style={styles.entryList}>
                {state.data.map((point) => (
                  <View key={point.date} style={[styles.entryRow, { borderColor: colors.border }]}>
                    <Text style={[styles.entryDate, { color: colors.textSecondary }]}>
                      {point.date}
                    </Text>
                    <Text style={[styles.entryValue, { color: colors.textPrimary }]}>
                      {point.value} {t('common.kg')}
                    </Text>
                  </View>
                ))}
              </View>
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

function getMeanValue(data: StatPoint[]): number | null {
  if (data.length === 0) {
    return null;
  }

  return data.reduce((sum, point) => sum + point.value, 0) / data.length;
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
  entryList: {
    gap: spacing.xs,
  },
  entryRow: {
    minHeight: 42,
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  entryDate: {
    fontSize: 13,
    fontWeight: '700',
  },
  entryValue: {
    fontSize: 15,
    fontWeight: '800',
  },
});
