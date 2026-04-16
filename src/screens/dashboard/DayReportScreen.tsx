import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { format, parseISO } from 'date-fns';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Screen } from '../../components/Screen';
import { SkeletonBlock } from '../../components/Skeleton';
import { useTranslation } from '../../i18n';
import type { DashboardStackParamList } from '../../navigation/DashboardStack';
import { getEmptyDayDoc, subscribeToDayDoc, type DayListenerState } from '../../services/dashboard';
import { useAuthStore } from '../../store/authStore';
import { useTheme } from '../../theme';
import { radius, spacing } from '../../theme/tokens';
import type { MealType, UserMealEntry } from '../../types/firestore';

type Props = NativeStackScreenProps<DashboardStackParamList, 'DayReport'>;

const MEAL_TYPES: MealType[] = ['breakfast', 'lunch', 'dinner', 'snack'];

function getMealGroups(meals: UserMealEntry[]) {
  return MEAL_TYPES.map((mealType) => ({
    mealType,
    meals: meals.filter((meal) => meal.mealType === mealType),
  }));
}

export function DayReportScreen({ route }: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const user = useAuthStore((state) => state.user);
  const dateKey = route.params?.dateKey ?? format(new Date(), 'yyyy-MM-dd');
  const parsedDate = parseISO(`${dateKey}T00:00:00`);
  const [expandedMealIds, setExpandedMealIds] = React.useState<string[]>([]);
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

  const toggleMeal = (mealId: string) => {
    setExpandedMealIds((current) =>
      current.includes(mealId) ? current.filter((entry) => entry !== mealId) : [...current, mealId],
    );
  };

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
            style={[styles.stateCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <SkeletonBlock height={14} width="36%" />
            <SkeletonBlock height={18} width="72%" />
          </View>
          <View
            style={[styles.stateCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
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

    return getMealGroups(dayState.data.meals).map(({ mealType, meals }) => (
      <View key={mealType} style={styles.group}>
        <View style={styles.groupHeader}>
          <Text style={[styles.groupTitle, { color: colors.textPrimary }]}>
            {t(`meal.${mealType}`)}
          </Text>
          <Text style={[styles.groupCount, { color: colors.textSecondary }]}>
            {t('dashboard.mealCount', { count: meals.length })}
          </Text>
        </View>

        {meals.length === 0 ? (
          <View
            style={[
              styles.groupEmptyCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.groupEmptyText, { color: colors.textSecondary }]}>
              {t('dashboard.noMealsForType')}
            </Text>
          </View>
        ) : (
          meals.map((meal) => {
            const isExpanded = expandedMealIds.includes(meal.id);
            return (
              <Pressable
                key={meal.id}
                accessibilityRole="button"
                accessibilityLabel={
                  isExpanded ? t('dashboard.collapseMeal') : t('dashboard.expandMeal')
                }
                onPress={() => toggleMeal(meal.id)}
                style={[
                  styles.mealCard,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <View style={styles.mealHeader}>
                  <View style={styles.mealHeaderCopy}>
                    <Text style={[styles.mealName, { color: colors.textPrimary }]}>
                      {meal.name}
                    </Text>
                    <Text style={[styles.mealMeta, { color: colors.textSecondary }]}>
                      {meal.grams}
                      {t('common.g')}
                      {meal.brand ? ` · ${meal.brand}` : ''}
                    </Text>
                  </View>
                  <View style={styles.mealHeaderStats}>
                    <Text style={[styles.mealCalories, { color: colors.primary }]}>
                      {meal.calories}
                      {t('common.kcal')}
                    </Text>
                    <Text style={[styles.expandLabel, { color: colors.textSecondary }]}>
                      {isExpanded ? '-' : '+'}
                    </Text>
                  </View>
                </View>

                {isExpanded ? (
                  <View style={[styles.mealDetails, { borderTopColor: colors.border }]}>
                    <Text style={[styles.detailLine, { color: colors.textSecondary }]}>
                      {t('dashboard.macroSummary', {
                        protein: meal.proteinGrams,
                        fat: meal.fatGrams,
                        carbs: meal.carbsGrams,
                      })}
                    </Text>
                    <Text style={[styles.detailLine, { color: colors.textSecondary }]}>
                      {t('dashboard.mealSource', {
                        source:
                          meal.source === 'premade'
                            ? t('dashboard.mealSourcePremade')
                            : t('dashboard.mealSourceOpenFoodFacts'),
                      })}
                    </Text>
                    <Text style={[styles.detailLine, { color: colors.textSecondary }]}>
                      {t('dashboard.mealLoggedAt', {
                        time: format(parseISO(meal.createdAt), 'HH:mm'),
                      })}
                    </Text>
                  </View>
                ) : null}
              </Pressable>
            );
          })
        )}
      </View>
    ));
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
  group: {
    gap: spacing.sm,
  },
  groupHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  groupTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  groupCount: {
    fontSize: 13,
    fontWeight: '600',
  },
  groupEmptyCard: {
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  groupEmptyText: {
    fontSize: 14,
    lineHeight: 20,
  },
  mealCard: {
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  mealHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  mealHeaderCopy: {
    flex: 1,
    gap: spacing.xs,
  },
  mealHeaderStats: {
    alignItems: 'flex-end',
    gap: spacing.xs,
  },
  mealName: {
    fontSize: 18,
    fontWeight: '700',
  },
  mealMeta: {
    fontSize: 14,
    lineHeight: 20,
  },
  mealCalories: {
    fontSize: 16,
    fontWeight: '800',
  },
  expandLabel: {
    fontSize: 24,
    fontWeight: '400',
    lineHeight: 24,
  },
  mealDetails: {
    borderTopWidth: 1,
    paddingTop: spacing.sm,
    gap: spacing.xs,
  },
  detailLine: {
    fontSize: 14,
    lineHeight: 20,
  },
});
