import React from 'react';
import { format, parseISO } from 'date-fns';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from '../i18n';
import { useTheme } from '../theme';
import { radius, spacing } from '../theme/tokens';
import type { MealType, UserMealEntry } from '../types/firestore';

const MEAL_TYPES: MealType[] = ['breakfast', 'lunch', 'dinner', 'snack'];
const MEAL_ICONS: Record<MealType, string> = {
  breakfast: '🌅',
  lunch: '☀️',
  dinner: '🌙',
  snack: '🍎',
};

type MealListVariant = 'compact' | 'expandable';

interface MealListProps {
  meals: UserMealEntry[];
  emptyTitle: string;
  emptyBody?: string;
  showEmptyGroups?: boolean;
  variant?: MealListVariant;
}

function getMealGroups(meals: UserMealEntry[]) {
  return MEAL_TYPES.map((mealType) => ({
    mealType,
    meals: meals.filter((meal) => meal.mealType === mealType),
  }));
}

function getMealSourceLabelKey(source: UserMealEntry['source']): string {
  switch (source) {
    case 'premade':
      return 'dashboard.mealSourcePremade';
    case 'curated_food':
      return 'dashboard.mealSourceCurated';
    case 'local_food':
      return 'dashboard.mealSourceLocal';
    case 'open_food_facts':
    default:
      return 'dashboard.mealSourceOpenFoodFacts';
  }
}

function getMealPortionLabel(
  meal: UserMealEntry,
  t: (key: string, options?: Record<string, unknown>) => string,
): string {
  const unit = meal.servingUnit ?? 'g';
  const amount = meal.servingAmount ?? meal.grams;

  return `${amount} ${t(`common.${unit}`)}`;
}

export function MealList({
  meals,
  emptyTitle,
  emptyBody,
  showEmptyGroups = true,
  variant = 'expandable',
}: MealListProps) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const [expandedMealIds, setExpandedMealIds] = React.useState<string[]>([]);

  const groups = showEmptyGroups
    ? getMealGroups(meals)
    : getMealGroups(meals).filter((group) => group.meals.length > 0);

  const toggleMeal = (mealId: string) => {
    setExpandedMealIds((current) =>
      current.includes(mealId) ? current.filter((entry) => entry !== mealId) : [...current, mealId],
    );
  };

  if (meals.length === 0) {
    return (
      <View style={[styles.stateCard, { backgroundColor: colors.surface }]}>
        <Text style={[styles.stateTitle, { color: colors.textPrimary }]}>{emptyTitle}</Text>
        {emptyBody ? (
          <Text style={[styles.stateBody, { color: colors.textSecondary }]}>{emptyBody}</Text>
        ) : null}
      </View>
    );
  }

  return (
    <>
      {groups.map(({ mealType, meals: groupMeals }) => (
        <View key={mealType} style={styles.group}>
          {/* Section header — iOS grouped style */}
          <View style={styles.groupHeader}>
            <Text style={styles.groupIcon}>{MEAL_ICONS[mealType]}</Text>
            <Text style={[styles.groupTitle, { color: colors.textPrimary }]}>
              {t(`meal.${mealType}`)}
            </Text>
            <Text style={[styles.groupCount, { color: colors.textSecondary }]}>
              {t('dashboard.mealCount', { count: groupMeals.length })}
            </Text>
          </View>

          {/* Grouped card */}
          <View style={[styles.sectionCard, { backgroundColor: colors.surface }]}>
            {groupMeals.length === 0 ? (
              <View style={styles.emptyRow}>
                <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
                  {t('dashboard.noMealsForType')}
                </Text>
              </View>
            ) : (
              groupMeals.map((meal, mealIndex) =>
                variant === 'compact' ? (
                  <View
                    key={meal.id}
                    style={[
                      styles.mealRow,
                      mealIndex < groupMeals.length - 1 && {
                        borderBottomWidth: StyleSheet.hairlineWidth,
                        borderBottomColor: colors.border,
                      },
                    ]}
                  >
                    <View style={styles.mealRowCopy}>
                      <Text style={[styles.mealName, { color: colors.textPrimary }]}>
                        {meal.name}
                      </Text>
                      {meal.brand ? (
                        <Text style={[styles.mealMeta, { color: colors.textSecondary }]}>
                          {meal.brand}
                        </Text>
                      ) : null}
                    </View>
                    <View style={styles.mealRowStats}>
                      <Text style={[styles.mealGrams, { color: colors.textSecondary }]}>
                        {getMealPortionLabel(meal, t)}
                      </Text>
                      <Text style={[styles.macroLine, { color: colors.textSecondary }]}>
                        {t('dashboard.macroSummary', {
                          protein: meal.proteinGrams,
                          fat: meal.fatGrams,
                          carbs: meal.carbsGrams,
                        })}
                      </Text>
                    </View>
                  </View>
                ) : (
                  <Pressable
                    key={meal.id}
                    accessibilityRole="button"
                    accessibilityLabel={
                      expandedMealIds.includes(meal.id)
                        ? t('dashboard.collapseMeal')
                        : t('dashboard.expandMeal')
                    }
                    onPress={() => toggleMeal(meal.id)}
                    style={[
                      styles.mealRow,
                      mealIndex < groupMeals.length - 1 && {
                        borderBottomWidth: StyleSheet.hairlineWidth,
                        borderBottomColor: colors.border,
                      },
                    ]}
                  >
                    <View style={styles.mealRowCopy}>
                      <Text style={[styles.mealName, { color: colors.textPrimary }]}>
                        {meal.name}
                      </Text>
                      <Text style={[styles.mealMeta, { color: colors.textSecondary }]}>
                        {getMealPortionLabel(meal, t)}
                        {meal.brand ? ` · ${meal.brand}` : ''}
                      </Text>
                      {expandedMealIds.includes(meal.id) ? (
                        <View style={[styles.expandedDetails, { borderTopColor: colors.border }]}>
                          <Text style={[styles.detailLine, { color: colors.textSecondary }]}>
                            {t('dashboard.macroSummary', {
                              protein: meal.proteinGrams,
                              fat: meal.fatGrams,
                              carbs: meal.carbsGrams,
                            })}
                          </Text>
                          <Text style={[styles.detailLine, { color: colors.textSecondary }]}>
                            {t('dashboard.mealSource', {
                              source: t(getMealSourceLabelKey(meal.source)),
                            })}
                          </Text>
                          <Text style={[styles.detailLine, { color: colors.textSecondary }]}>
                            {t('dashboard.mealLoggedAt', {
                              time: format(parseISO(meal.createdAt), 'HH:mm'),
                            })}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                    <View style={styles.mealRowStats}>
                      <Text style={[styles.mealCalories, { color: colors.primary }]}>
                        {meal.calories}
                        {t('common.kcal')}
                      </Text>
                      <Text style={[styles.expandChevron, { color: colors.textSecondary }]}>
                        {expandedMealIds.includes(meal.id) ? '⌃' : '⌄'}
                      </Text>
                    </View>
                  </Pressable>
                ),
              )
            )}
          </View>
        </View>
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  stateCard: {
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  stateTitle: {
    fontSize: 17,
    fontWeight: '600',
  },
  stateBody: {
    fontSize: 15,
    lineHeight: 20,
  },
  group: {
    gap: spacing.xs + 2,
  },
  groupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.xs,
  },
  groupIcon: {
    fontSize: 14,
  },
  groupTitle: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  groupCount: {
    fontSize: 13,
    fontWeight: '400',
  },
  sectionCard: {
    borderRadius: radius.md,
    overflow: 'hidden',
  },
  emptyRow: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
  },
  emptyText: {
    fontSize: 15,
    lineHeight: 20,
  },
  mealRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    gap: spacing.md,
    minHeight: 56,
  },
  mealRowCopy: {
    flex: 1,
    gap: 3,
  },
  mealRowStats: {
    alignItems: 'flex-end',
    gap: 3,
  },
  mealName: {
    fontSize: 17,
    fontWeight: '600',
  },
  mealMeta: {
    fontSize: 13,
    lineHeight: 18,
  },
  mealGrams: {
    fontSize: 15,
    fontWeight: '500',
  },
  mealCalories: {
    fontSize: 15,
    fontWeight: '700',
  },
  macroLine: {
    fontSize: 12,
  },
  expandChevron: {
    fontSize: 18,
    fontWeight: '400',
    lineHeight: 20,
  },
  expandedDetails: {
    marginTop: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: spacing.xs,
  },
  detailLine: {
    fontSize: 13,
    lineHeight: 18,
  },
});
