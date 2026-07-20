import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { BarChart } from '../../components/charts/BarChart';
import { LineChart } from '../../components/charts/LineChart';
import { Screen } from '../../components/Screen';
import { SkeletonBlock } from '../../components/Skeleton';
import { useTranslation } from '../../i18n';
import type { StatsStackParamList } from '../../navigation/StatsStack';
import {
  getActiveCalorieSeries,
  getCalorieSeries,
  getStatsDateRange,
  getWeightSeries,
} from '../../services/stats';
import type { StatPoint } from '../../services/stats';
import { useAuthStore } from '../../store/authStore';
import { useTheme } from '../../theme';
import { radius, spacing, typography } from '../../theme/tokens';

type Props = NativeStackScreenProps<StatsStackParamList, 'StatsHome'>;

interface StatsHomeState {
  status: 'loading' | 'ready' | 'error';
  weight: StatPoint[];
  calories: StatPoint[];
  activeCalories: StatPoint[];
}

export function StatsHomeScreen({ navigation }: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const user = useAuthStore((state) => state.user);
  const [state, setState] = React.useState<StatsHomeState>({
    status: 'loading',
    weight: [],
    calories: [],
    activeCalories: [],
  });

  React.useEffect(() => {
    if (!user?.uid) {
      setState({ status: 'error', weight: [], calories: [], activeCalories: [] });
      return;
    }

    let isActive = true;
    const uid = user.uid;

    setState((current) => ({ ...current, status: 'loading' }));

    const range = getStatsDateRange('7d');
    Promise.allSettled([
      getWeightSeries(uid, range.fromDate, range.toDate),
      getCalorieSeries(uid, range.fromDate, range.toDate),
      getActiveCalorieSeries(uid, range.fromDate, range.toDate),
    ])
      .then(([weightResult, calorieResult, activeCalorieResult]) => {
        if (!isActive) {
          return;
        }

        if (weightResult.status === 'rejected') {
          console.error('[StatsHomeScreen] Failed to load weight stats:', weightResult.reason);
        }

        if (calorieResult.status === 'rejected') {
          console.error('[StatsHomeScreen] Failed to load calorie stats:', calorieResult.reason);
        }

        if (activeCalorieResult.status === 'rejected') {
          console.error(
            '[StatsHomeScreen] Failed to load active calorie stats:',
            activeCalorieResult.reason,
          );
        }

        if (
          weightResult.status === 'rejected' &&
          calorieResult.status === 'rejected' &&
          activeCalorieResult.status === 'rejected'
        ) {
          setState({ status: 'error', weight: [], calories: [], activeCalories: [] });
          return;
        }

        setState({
          status: 'ready',
          weight: weightResult.status === 'fulfilled' ? weightResult.value : [],
          calories: calorieResult.status === 'fulfilled' ? calorieResult.value : [],
          activeCalories:
            activeCalorieResult.status === 'fulfilled' ? activeCalorieResult.value : [],
        });
      })
      .catch((error: unknown) => {
        if (isActive) {
          console.error('[StatsHomeScreen] Failed to load stats:', error);
          setState({ status: 'error', weight: [], calories: [], activeCalories: [] });
        }
      });

    return () => {
      isActive = false;
    };
  }, [user?.uid]);

  const renderBody = () => {
    if (state.status === 'loading') {
      return <StatsSkeleton />;
    }

    if (state.status === 'error') {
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
            {t('stats.errorBody')}
          </Text>
        </View>
      );
    }

    return (
      <View style={styles.cardGroup}>
        <StatsCard
          title={t('stats.weight')}
          subtitle={t('stats.last7Days')}
          unit={t('common.kg')}
          data={state.weight}
          sparseCount={state.weight.length}
          currentLabel={t('stats.current')}
          averageLabel={t('stats.average')}
          emptyTitle={t('stats.noWeightTitle')}
          emptyBody={t('stats.noWeightBody')}
          sparseBody={t('stats.sparseDataBody')}
          onPress={() => navigation.navigate('WeightHistory')}
          chart={
            <LineChart
              data={state.weight}
              height={142}
              color={colors.primary}
              interactive={false}
            />
          }
        />

        <StatsCard
          title={t('stats.caloriesPerDay')}
          subtitle={t('stats.last7Days')}
          unit={t('common.kcal')}
          data={state.calories}
          sparseCount={state.calories.filter((point) => point.value > 0).length}
          currentLabel={t('stats.current')}
          averageLabel={t('stats.average')}
          emptyTitle={t('stats.noCaloriesTitle')}
          emptyBody={t('stats.noCaloriesBody')}
          sparseBody={t('stats.sparseDataBody')}
          onPress={() => navigation.navigate('CaloriesHistory')}
          chart={
            <BarChart
              data={state.calories}
              height={142}
              color={colors.secondary}
              interactive={false}
            />
          }
        />

        <StatsCard
          title={t('stats.caloriesBurned')}
          subtitle={t('stats.last7Days')}
          unit={t('common.kcal')}
          data={state.activeCalories}
          sparseCount={state.activeCalories.filter((point) => point.value > 0).length}
          currentLabel={t('stats.current')}
          averageLabel={t('stats.average')}
          emptyTitle={t('stats.noBurnedCaloriesTitle')}
          emptyBody={t('stats.noBurnedCaloriesBody')}
          sparseBody={t('stats.sparseDataBody')}
          onPress={() => navigation.navigate('CaloriesBurnedHistory')}
          chart={
            <BarChart
              data={state.activeCalories}
              height={142}
              color={colors.primary}
              interactive={false}
            />
          }
        />
      </View>
    );
  };

  return (
    <Screen edges={['top']} noPadding>
      <ScrollView
        contentContainerStyle={[styles.content, { backgroundColor: colors.background }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.hero}>
          <Text style={[styles.title, { color: colors.textPrimary }]}>{t('stats.title')}</Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
            {t('stats.subtitle')}
          </Text>
        </View>

        {renderBody()}
      </ScrollView>
    </Screen>
  );
}

interface StatsCardProps {
  title: string;
  subtitle: string;
  unit: string;
  data: StatPoint[];
  sparseCount: number;
  currentLabel: string;
  averageLabel: string;
  emptyTitle: string;
  emptyBody: string;
  sparseBody: string;
  onPress: () => void;
  chart: React.ReactNode;
}

function StatsCard({
  title,
  subtitle,
  unit,
  data,
  sparseCount,
  currentLabel,
  averageLabel,
  emptyTitle,
  emptyBody,
  sparseBody,
  onPress,
  chart,
}: StatsCardProps) {
  const { colors } = useTheme();
  const nonZeroPoints = data.filter((point) => point.value > 0);
  const current = nonZeroPoints[nonZeroPoints.length - 1]?.value ?? 0;
  const average =
    nonZeroPoints.length > 0
      ? Math.round(
          nonZeroPoints.reduce((sum, point) => sum + point.value, 0) / nonZeroPoints.length,
        )
      : 0;
  const hasData = nonZeroPoints.length > 0;
  const showSparseHint = hasData && sparseCount < 7;

  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
          opacity: pressed ? 0.76 : 1,
        },
      ]}
    >
      <View style={styles.cardHeader}>
        <View style={styles.cardTitleBlock}>
          <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>{title}</Text>
          <Text style={[styles.cardSubtitle, { color: colors.textSecondary }]}>{subtitle}</Text>
        </View>
        <Text style={[styles.cardChevron, { color: colors.textSecondary }]}>›</Text>
      </View>

      {hasData ? (
        chart
      ) : (
        <View style={[styles.emptyChart, { borderColor: colors.border }]}>
          <Text style={[styles.emptyTitle, { color: colors.textPrimary }]}>{emptyTitle}</Text>
          <Text style={[styles.emptyBody, { color: colors.textSecondary }]}>{emptyBody}</Text>
        </View>
      )}

      <View style={styles.metricsRow}>
        <Metric label={currentLabel} value={formatStatValue(current, unit)} />
        <Metric label={averageLabel} value={formatStatValue(average, unit)} />
      </View>

      {showSparseHint ? (
        <Text style={[styles.sparseHint, { color: colors.textSecondary }]}>{sparseBody}</Text>
      ) : null}
    </Pressable>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  const { colors } = useTheme();

  return (
    <View style={styles.metric}>
      <Text style={[styles.metricLabel, { color: colors.textSecondary }]}>{label}</Text>
      <Text style={[styles.metricValue, { color: colors.textPrimary }]}>{value}</Text>
    </View>
  );
}

function StatsSkeleton() {
  const { colors } = useTheme();

  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <SkeletonBlock height={16} width="30%" />
      <SkeletonBlock height={142} borderRadius={radius.lg} />
      <SkeletonBlock height={42} borderRadius={radius.md} />
    </View>
  );
}

function formatStatValue(value: number, unit: string): string {
  return value > 0 ? `${value} ${unit}` : '--';
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
    paddingBottom: spacing.xxl + spacing.lg,
    gap: spacing.md,
  },
  subtitle: {
    ...typography.subhead,
  },
  hero: { gap: spacing.xs, marginBottom: spacing.xs },
  title: { ...typography.largeTitle },
  card: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.xl,
    padding: spacing.lg,
    gap: spacing.md,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  cardTitleBlock: {
    flex: 1,
    gap: 3,
  },
  cardTitle: {
    ...typography.title2,
  },
  cardSubtitle: {
    ...typography.label,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  cardChevron: { fontSize: 28, lineHeight: 28, fontWeight: '300' },
  emptyChart: {
    minHeight: 142,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderRadius: radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
    gap: spacing.xs,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '800',
    textAlign: 'center',
  },
  emptyBody: {
    fontSize: 14,
    lineHeight: 19,
    textAlign: 'center',
  },
  metricsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  metric: {
    flex: 1,
    gap: 3,
  },
  metricLabel: {
    ...typography.label,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  metricValue: {
    ...typography.title2,
  },
  sparseHint: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
  },
  feedbackCard: {
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  feedbackTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  feedbackBody: {
    fontSize: 14,
    lineHeight: 20,
  },
  cardGroup: {
    gap: spacing.md,
  },
});
