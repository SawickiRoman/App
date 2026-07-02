import React from 'react';
import { Alert, Image, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { format } from 'date-fns';
import {
  FoodNutritionEditorModal,
  type FoodNutritionFormValues,
} from '../../components/FoodNutritionEditorModal';
import { PrimaryButton } from '../../components/PrimaryButton';
import { Screen } from '../../components/Screen';
import { SegmentedToggle } from '../../components/SegmentedToggle';
import { SkeletonBlock } from '../../components/Skeleton';
import { TextField } from '../../components/TextField';
import { useTranslation } from '../../i18n';
import type { AddMealStackParamList } from '../../navigation/AddMealStack';
import { getCuratedById, isCuratedId } from '../../services/curatedFoods';
import { addMealToDay } from '../../services/dayMeals';
import { remember as rememberLocalFood } from '../../services/localFoodIndex';
import { getProduct, type OpenFoodFactsFood } from '../../services/openFoodFacts';
import { useAuthStore } from '../../store/authStore';
import { useTheme } from '../../theme';
import { radius, spacing } from '../../theme/tokens';
import {
  OUNCE_TO_ML,
  normalizeServingAmount,
  roundServingAmount,
  type FoodServingUnit,
} from '../../utils/foodPortions';

type Props = NativeStackScreenProps<AddMealStackParamList, 'FoodDetail'>;

const emptyManualNutritionForm: FoodNutritionFormValues = {
  calories: '',
  protein: '',
  fat: '',
  carbs: '',
};

type LiquidServingUnit = Extract<FoodServingUnit, 'ml' | 'oz'>;

function getScaledValues(food: OpenFoodFactsFood, grams: number) {
  if (!food.nutritionPer100g) {
    return null;
  }

  const scale = grams / 100;

  return {
    calories: Math.round(food.nutritionPer100g.calories * scale),
    proteinGrams: Math.round(food.nutritionPer100g.proteinGrams * scale),
    fatGrams: Math.round(food.nutritionPer100g.fatGrams * scale),
    carbsGrams: Math.round(food.nutritionPer100g.carbsGrams * scale),
  };
}

function parseNumber(value: string): number | null {
  const normalized = value.replace(',', '.').trim();

  if (!normalized) {
    return null;
  }

  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

function toManualNutritionForm(food: OpenFoodFactsFood | null): FoodNutritionFormValues {
  if (!food?.nutritionPer100g) {
    return emptyManualNutritionForm;
  }

  return {
    calories: String(food.nutritionPer100g.calories),
    protein: String(food.nutritionPer100g.proteinGrams),
    fat: String(food.nutritionPer100g.fatGrams),
    carbs: String(food.nutritionPer100g.carbsGrams),
  };
}

function buildManualNutrition(form: FoodNutritionFormValues) {
  const calories = parseNumber(form.calories);
  const protein = parseNumber(form.protein);
  const fat = parseNumber(form.fat);
  const carbs = parseNumber(form.carbs);

  if (
    calories === null ||
    protein === null ||
    fat === null ||
    carbs === null ||
    calories <= 0 ||
    protein < 0 ||
    fat < 0 ||
    carbs < 0
  ) {
    return null;
  }

  return {
    calories: Math.round(calories),
    proteinGrams: Math.round(protein * 10) / 10,
    fatGrams: Math.round(fat * 10) / 10,
    carbsGrams: Math.round(carbs * 10) / 10,
  };
}

export function FoodDetailScreen({ navigation, route }: Props) {
  const { colors } = useTheme();
  const { i18n, t } = useTranslation();
  const user = useAuthStore((state) => state.user);
  const [food, setFood] = React.useState<OpenFoodFactsFood | null>(
    route.params.initialFood ?? null,
  );
  const [portionAmount, setPortionAmount] = React.useState('100');
  const [liquidServingUnit, setLiquidServingUnit] = React.useState<LiquidServingUnit>('ml');
  const [isLoading, setIsLoading] = React.useState(
    !route.params.skipLookup && !route.params.initialFood,
  );
  const [isSaving, setIsSaving] = React.useState(false);
  const [isNutritionModalVisible, setIsNutritionModalVisible] = React.useState(false);
  const [manualNutritionForm, setManualNutritionForm] = React.useState<FoodNutritionFormValues>(
    () => toManualNutritionForm(route.params.initialFood ?? null),
  );

  React.useEffect(() => {
    setManualNutritionForm(toManualNutritionForm(food));
  }, [food]);

  React.useEffect(() => {
    if (route.params.autoOpenNutritionEditor && food && !food.nutritionPer100g) {
      setIsNutritionModalVisible(true);
    }
  }, [food, route.params.autoOpenNutritionEditor]);

  React.useEffect(() => {
    const preferredLanguage = i18n.resolvedLanguage ?? i18n.language;

    if (route.params.skipLookup) {
      setFood(route.params.initialFood ?? null);
      setIsLoading(false);
      return;
    }

    if (isCuratedId(route.params.productId)) {
      setFood(getCuratedById(route.params.productId, preferredLanguage));
      setIsLoading(false);
      return;
    }

    let isActive = true;
    const shouldRefreshIncompleteFood =
      Boolean(route.params.initialFood) && !(route.params.initialFood?.nutritionPer100g ?? null);

    if (!route.params.initialFood || shouldRefreshIncompleteFood) {
      setIsLoading(true);
    }

    if (route.params.initialFood) {
      setFood(route.params.initialFood);
    }

    void getProduct(route.params.productId, preferredLanguage)
      .then((nextFood) => {
        if (isActive) {
          setFood(nextFood ?? route.params.initialFood ?? null);
        }
      })
      .finally(() => {
        if (isActive) {
          setIsLoading(false);
        }
      });

    return () => {
      isActive = false;
    };
  }, [i18n.language, route.params.initialFood, route.params.productId, route.params.skipLookup]);

  const isLiquidFood = food?.servingUnit === 'ml';
  const servingUnit: FoodServingUnit = isLiquidFood ? liquidServingUnit : 'g';
  const parsedPortionAmount = Math.max(1, parseNumber(portionAmount) ?? 0);
  const normalizedNutritionAmount = normalizeServingAmount(parsedPortionAmount, servingUnit);
  const scaled = food ? getScaledValues(food, normalizedNutritionAmount) : null;
  const portionUnitLabel = t(`common.${servingUnit}`);

  function handleLiquidServingUnitChange(nextUnit: LiquidServingUnit) {
    if (nextUnit === liquidServingUnit) {
      return;
    }

    const currentAmount = parseNumber(portionAmount);

    if (currentAmount !== null) {
      const currentMl = normalizeServingAmount(currentAmount, liquidServingUnit);
      const nextAmount = nextUnit === 'oz' ? currentMl / OUNCE_TO_ML : currentMl;
      setPortionAmount(String(roundServingAmount(nextAmount, nextUnit)));
    }

    setLiquidServingUnit(nextUnit);
  }

  function handleManualNutritionSave() {
    const manualNutrition = buildManualNutrition(manualNutritionForm);

    if (!food || !manualNutrition) {
      Alert.alert(t('meal.completeNutritionValidation'));
      return;
    }

    setFood({
      ...food,
      nutritionPer100g: manualNutrition,
      isSelectable: true,
      classification: food.classification === 'non_food' ? 'unknown' : food.classification,
      nonFoodReason: food.classification === 'non_food' ? undefined : food.nonFoodReason,
    });
    setIsNutritionModalVisible(false);
  }

  async function handleAddMeal() {
    if (!user?.uid || !food?.nutritionPer100g || !scaled) {
      return;
    }

    try {
      setIsSaving(true);

      await addMealToDay({
        uid: user.uid,
        dateKey: format(new Date(), 'yyyy-MM-dd'),
        mealType: route.params.mealType,
        productId: food.id,
        source:
          route.params.source ??
          (isCuratedId(route.params.productId) ? 'curated_food' : 'open_food_facts'),
        name: food.name,
        brand: food.brand,
        imageUrl: food.imageUrl,
        grams: normalizedNutritionAmount,
        ...(servingUnit !== 'g'
          ? {
              servingAmount: roundServingAmount(parsedPortionAmount, servingUnit),
              servingUnit,
            }
          : {}),
        nutritionPer100g: food.nutritionPer100g,
      });
      await rememberLocalFood(food, route.params.mealType, new Date().getHours());

      navigation.popToTop();
      navigation.getParent()?.navigate('Dashboard');
    } catch {
      Alert.alert(t('errors.generic'));
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <Screen>
      <View style={styles.content}>
        {isLoading ? (
          <View style={styles.skeletonStack}>
            <View
              style={[styles.hero, { backgroundColor: colors.surface, borderColor: colors.border }]}
            >
              <SkeletonBlock height={92} width={92} borderRadius={radius.md} />
              <View style={styles.heroCopy}>
                <SkeletonBlock height={20} width="74%" />
                <SkeletonBlock height={14} width="48%" />
              </View>
            </View>
            <View
              style={[
                styles.summaryCard,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <SkeletonBlock height={18} width="36%" />
              <SkeletonBlock height={14} width="52%" />
              <SkeletonBlock height={14} width="48%" />
              <SkeletonBlock height={14} width="42%" />
              <SkeletonBlock height={14} width="44%" />
            </View>
            <SkeletonBlock height={52} borderRadius={radius.md} />
          </View>
        ) : !food ? (
          <View
            style={[
              styles.feedbackCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.feedbackTitle, { color: colors.textPrimary }]}>
              {t('meal.notFound')}
            </Text>
            <Text style={[styles.feedbackText, { color: colors.textSecondary }]}>
              {t('meal.productUnavailable')}
            </Text>
          </View>
        ) : (
          <>
            <View
              style={[styles.hero, { backgroundColor: colors.surface, borderColor: colors.border }]}
            >
              {food.imageUrl ? (
                <Image source={{ uri: food.imageUrl }} style={styles.image} />
              ) : null}
              <View style={styles.heroCopy}>
                <Text style={[styles.title, { color: colors.textPrimary }]}>{food.name}</Text>
                <View style={styles.brandRow}>
                  <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
                    {food.brand ?? t('meal.unbranded')}
                  </Text>
                  {food.nonFoodReason === 'supplement' ? (
                    <View
                      style={[
                        styles.badge,
                        {
                          backgroundColor: colors.surface,
                          borderColor: colors.primary,
                        },
                      ]}
                    >
                      <Text style={[styles.badgeText, { color: colors.primary }]}>
                        {t('food.supplementBadge')}
                      </Text>
                    </View>
                  ) : null}
                </View>
              </View>
            </View>

            <TextField
              keyboardType={isLiquidFood && servingUnit === 'oz' ? 'decimal-pad' : 'number-pad'}
              label={t('meal.portionWithUnit', { unit: portionUnitLabel })}
              onChangeText={setPortionAmount}
              value={portionAmount}
            />
            {isLiquidFood ? (
              <SegmentedToggle<LiquidServingUnit>
                onChange={handleLiquidServingUnitChange}
                options={[
                  { label: t('common.ml'), value: 'ml' },
                  { label: t('common.oz'), value: 'oz' },
                ]}
                value={liquidServingUnit}
              />
            ) : null}

            {!food.isSelectable || !food.nutritionPer100g ? (
              <>
                <View
                  style={[
                    styles.feedbackCard,
                    { backgroundColor: colors.surface, borderColor: colors.border },
                  ]}
                >
                  <Text style={[styles.feedbackTitle, { color: colors.textPrimary }]}>
                    {food.name}
                  </Text>
                  <Text style={[styles.feedbackText, { color: colors.textSecondary }]}>
                    {t('meal.missingNutritionBody')}
                  </Text>
                </View>

                <PrimaryButton
                  label={t('meal.completeNutrition')}
                  onPress={() => setIsNutritionModalVisible(true)}
                />
              </>
            ) : (
              <>
                <View
                  style={[
                    styles.summaryCard,
                    { backgroundColor: colors.surface, borderColor: colors.border },
                  ]}
                >
                  <Text style={[styles.summaryTitle, { color: colors.textPrimary }]}>
                    {t('meal.livePreview')}
                  </Text>
                  <Text style={[styles.summaryText, { color: colors.textSecondary }]}>
                    {t('meal.previewCalories', { calories: scaled?.calories ?? 0 })}
                  </Text>
                  <Text style={[styles.summaryText, { color: colors.textSecondary }]}>
                    {t('meal.previewProtein', { protein: scaled?.proteinGrams ?? 0 })}
                  </Text>
                  <Text style={[styles.summaryText, { color: colors.textSecondary }]}>
                    {t('meal.previewFat', { fat: scaled?.fatGrams ?? 0 })}
                  </Text>
                  <Text style={[styles.summaryText, { color: colors.textSecondary }]}>
                    {t('meal.previewCarbs', { carbs: scaled?.carbsGrams ?? 0 })}
                  </Text>
                </View>

                <PrimaryButton label={t('meal.add')} isLoading={isSaving} onPress={handleAddMeal} />
              </>
            )}

            <FoodNutritionEditorModal
              visible={isNutritionModalVisible}
              foodName={food.name}
              onChange={(field, value) =>
                setManualNutritionForm((current) => ({
                  ...current,
                  [field]: value,
                }))
              }
              onClose={() => setIsNutritionModalVisible(false)}
              onSave={handleManualNutritionSave}
              values={manualNutritionForm}
            />
          </>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    flex: 1,
    paddingTop: spacing.md,
    gap: spacing.md,
  },
  hero: {
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
    flexDirection: 'row',
    gap: spacing.md,
  },
  image: {
    width: 92,
    height: 92,
    borderRadius: radius.md,
    backgroundColor: '#D9D9D9',
  },
  heroCopy: {
    flex: 1,
    justifyContent: 'center',
    gap: spacing.xs,
  },
  brandRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.xs,
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 20,
  },
  badge: {
    borderWidth: 1,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
  },
  badgeText: {
    fontSize: 12,
    fontWeight: '700',
  },
  summaryCard: {
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.xs,
  },
  summaryTitle: {
    fontSize: 18,
    fontWeight: '700',
    marginBottom: spacing.xs,
  },
  summaryText: {
    fontSize: 15,
    lineHeight: 22,
  },
  feedback: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xl,
    gap: spacing.sm,
  },
  skeletonStack: {
    gap: spacing.md,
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
  feedbackText: {
    fontSize: 14,
    lineHeight: 20,
  },
});
