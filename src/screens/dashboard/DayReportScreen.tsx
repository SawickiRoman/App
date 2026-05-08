import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { format, parseISO } from 'date-fns';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { MealList } from '../../components/MealList';
import { Screen } from '../../components/Screen';
import { SkeletonBlock } from '../../components/Skeleton';
import { useTranslation } from '../../i18n';
import type { DashboardStackParamList } from '../../navigation/DashboardStack';
import { getEmptyDayDoc, subscribeToDayDoc, type DayListenerState } from '../../services/dashboard';
import { useAuthStore } from '../../store/authStore';
import { useTheme } from '../../theme';
import { radius, spacing } from '../../theme/tokens';

type Props = NativeStackScreenProps<DashboardStackParamList, 'DayReport'>;

export function DayReportScreen({ route }: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const user = useAuthStore((state) => state.user);
  const dateKey = route.params?.dateKey ?? format(new Date(), 'yyyy-MM-dd');
  const parsedDate = parseISO(`${dateKey}T00:00:00`);
  const [dayState, setDayState] = React.useState<DayListenerState>({
    status: 'loading',
    data: getEmptyDayDoc(dateKey),
  });

  React.useEffect(() => {
    if (!user?.uid) {
      setDayState({
        status: 'error',
        data: getEmptyDayDoc(dateKey),
      });
      return;
    }

    const unsubscribe = subscribeToDayDoc(user.uid, dateKey, setDayState);
    return unsubscribe;
  }, [dateKey, user?.uid]);

  const renderStateCard = (title: string, body: string) => (
    <View
      style={[styles.stateCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
    >
      <Text style={[styles.stateTitle, { color: colors.textPrimary }]}>{title}</Text>
      <Text style={[styles.stateBody, { color: colors.textSecondary }]}>{body}</Text>
    </View>
  );

  const renderMeals = () => {
    if (dayState.status === 'loading') {
      return (
        <View style={styles.skeletonStack}>
          <View
            style={[
              styles.stateCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <SkeletonBlock height={14} width="36%" />
            <SkeletonBlock height={18} width="72%" />
          </View>
          <View
            style={[
              styles.stateCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <SkeletonBlock height={18} width="30%" />
            <SkeletonBlock height={92} borderRadius={radius.md} />
            <SkeletonBlock height={92} borderRadius={radius.md} />
          </View>
        </View>
      );
    }

    if (dayState.status === 'error') {
      return renderStateCard(t('errors.generic'), t('dashboard.errorBody'));
    }

    if (dayState.data.meals.length === 0) {
      return renderStateCard(t('dashboard.noMealsLogged'), t('dashboard.dayReportEmptyBody'));
    }

    return (
      <MealList
        meals={dayState.data.meals}
        emptyTitle={t('dashboard.noMealsLogged')}
        emptyBody={t('dashboard.dayReportEmptyBody')}
      />
    );
  };

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.hero}>
          <Text style={[styles.title, { color: colors.textPrimary }]}>
            {t('dashboard.dayReport')}
          </Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
            {t('dashboard.dayReportSubtitle', { date: format(parsedDate, 'EEEE, MMM d') })}
          </Text>
        </View>

        <View style={styles.summaryGrid}>
          <View
            style={[
              styles.summaryCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.summaryLabel, { color: colors.textSecondary }]}>
              {t('dashboard.calories')}
            </Text>
            <Text style={[styles.summaryValue, { color: colors.textPrimary }]}>
              {dayState.data.totals.calories}
              {t('common.kcal')}
            </Text>
          </View>
          <View
            style={[
              styles.summaryCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.summaryLabel, { color: colors.textSecondary }]}>
              {t('dashboard.water')}
            </Text>
            <Text style={[styles.summaryValue, { color: colors.textPrimary }]}>
              {dayState.data.water_ml}
              {t('common.ml')}
            </Text>
          </View>
        </View>

        <View
          style={[
            styles.macroCard,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
            {t('dashboard.macros')}
          </Text>
          <Text style={[styles.macroLine, { color: colors.textSecondary }]}>
            {t('dashboard.macroSummary', {
              protein: dayState.data.totals.proteinGrams,
              fat: dayState.data.totals.fatGrams,
              carbs: dayState.data.totals.carbsGrams,
            })}
          </Text>
        </View>

        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
            {t('dashboard.dayMeals')}
          </Text>
        </View>

        {renderMeals()}
      </ScrollView>
    </Screen>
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
  summaryGrid: {
    flexDirection: 'row',
    gap: spacing.md,
    marginTop: -spacing.xs,
  },
  summaryCard: {
    flex: 1,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.xs,
  },
  summaryLabel: {
    fontSize: 13,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  summaryValue: {
    fontSize: 28,
    fontWeight: '800',
  },
  macroCard: {
    borderWidth: 1,
    borderRadius: radius.lg,
    marginTop: -spacing.sm,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  sectionHeader: {
    marginTop: spacing.sm,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '700',
  },
  macroLine: {
    fontSize: 15,
    lineHeight: 22,
    fontWeight: '600',
  },
  stateCard: {
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  skeletonStack: {
    gap: spacing.md,
  },
  stateTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  stateBody: {
    fontSize: 14,
    lineHeight: 20,
  },
});
