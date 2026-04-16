import React from 'react';
import { Alert, Image, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { format } from 'date-fns';
import { PrimaryButton } from '../../components/PrimaryButton';
import { Screen } from '../../components/Screen';
import { SkeletonBlock } from '../../components/Skeleton';
import { TextField } from '../../components/TextField';
import { useTranslation } from '../../i18n';
import type { AddMealStackParamList } from '../../navigation/AddMealStack';
import { addMealToDay } from '../../services/dayMeals';
import { getProduct, type OpenFoodFactsFood } from '../../services/openFoodFacts';
import { useAuthStore } from '../../store/authStore';
import { useTheme } from '../../theme';
import { radius, spacing } from '../../theme/tokens';

type Props = NativeStackScreenProps<AddMealStackParamList, 'FoodDetail'>;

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

export function FoodDetailScreen({ navigation, route }: Props) {
  const { colors } = useTheme();
  const { i18n, t } = useTranslation();
  const user = useAuthStore((state) => state.user);
  const [food, setFood] = React.useState<OpenFoodFactsFood | null>(
    route.params.initialFood ?? null,
  );
  const [grams, setGrams] = React.useState('100');
  const [isLoading, setIsLoading] = React.useState(
    !route.params.skipLookup && !route.params.initialFood,
  );
  const [isSaving, setIsSaving] = React.useState(false);

  React.useEffect(() => {
    if (route.params.skipLookup || route.params.initialFood) {
      setFood(route.params.initialFood ?? null);
      setIsLoading(false);
      return;
    }

    let isActive = true;
    setIsLoading(true);

    void getProduct(route.params.productId, i18n.resolvedLanguage ?? i18n.language)
      .then((nextFood) => {
        if (isActive) {
          setFood(nextFood);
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

  const parsedGrams = Math.max(1, Number(grams) || 0);
  const scaled = food ? getScaledValues(food, parsedGrams) : null;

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
        name: food.name,
        brand: food.brand,
        imageUrl: food.imageUrl,
        grams: parsedGrams,
        nutritionPer100g: food.nutritionPer100g,
      });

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
        ) : !food.isSelectable || !food.nutritionPer100g ? (
          <View
            style={[
              styles.feedbackCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.feedbackTitle, { color: colors.textPrimary }]}>{food.name}</Text>
            <Text style={[styles.feedbackText, { color: colors.textSecondary }]}>
              {t('meal.missingNutritionBody')}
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
                <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
                  {food.brand ?? t('meal.unbranded')}
                </Text>
              </View>
            </View>

            <TextField
              keyboardType="number-pad"
              label={t('meal.portion')}
              onChangeText={setGrams}
              value={grams}
            />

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
  title: {
    fontSize: 22,
    fontWeight: '800',
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 20,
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
