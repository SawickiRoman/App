import React from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useIsFocused } from '@react-navigation/native';
import { format } from 'date-fns';
import { PrimaryButton } from '../../components/PrimaryButton';
import { AppConfirmDialog } from '../../components/AppConfirmDialog';
import { Screen } from '../../components/Screen';
import { SkeletonBlock } from '../../components/Skeleton';
import { useTranslation } from '../../i18n';
import type { AddMealStackParamList } from '../../navigation/AddMealStack';
import { addPremadeDishMealToDay } from '../../services/dayMeals';
import {
  deletePremadeDish,
  getPremadeDishesWithCache,
  type PremadeDishRecord,
} from '../../services/premadeDishes';
import { useAuthStore } from '../../store/authStore';
import { useTheme } from '../../theme';
import { radius, spacing } from '../../theme/tokens';

type Props = NativeStackScreenProps<AddMealStackParamList, 'PremadeList'>;

export function PremadeListScreen({ navigation, route }: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const isFocused = useIsFocused();
  const user = useAuthStore((state) => state.user);
  const [dishes, setDishes] = React.useState<PremadeDishRecord[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [pendingDishId, setPendingDishId] = React.useState<string | null>(null);
  const [pendingDeleteDish, setPendingDeleteDish] = React.useState<{
    dish: PremadeDishRecord;
    uid: string;
  } | null>(null);

  React.useEffect(() => {
    if (!user?.uid || !isFocused) {
      return;
    }

    let isActive = true;
    setIsLoading(true);
    setError(null);

    void getPremadeDishesWithCache(user.uid)
      .then((nextDishes) => {
        if (isActive) {
          setDishes(nextDishes);
        }
      })
      .catch(() => {
        if (isActive) {
          setError(t('errors.generic'));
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
  }, [isFocused, t, user?.uid]);

  async function handleAddDishToLog(dish: PremadeDishRecord) {
    if (!user?.uid) {
      return;
    }

    try {
      setPendingDishId(dish.id);

      await addPremadeDishMealToDay({
        uid: user.uid,
        dateKey: format(new Date(), 'yyyy-MM-dd'),
        mealType: route.params.mealType,
        dishId: dish.id,
        dish,
      });

      navigation.popToTop();
      navigation.getParent()?.navigate('Dashboard');
    } catch {
      Alert.alert(t('errors.generic'));
    } finally {
      setPendingDishId(null);
    }
  }

  function handleDeleteDish(dish: PremadeDishRecord) {
    if (!user?.uid) {
      return;
    }

    setPendingDeleteDish({ dish, uid: user.uid });
  }

  const confirmDeleteDish = async () => {
    if (!pendingDeleteDish) {
      return;
    }

    const { dish, uid } = pendingDeleteDish;
    if (!user?.uid || user.uid !== uid) {
      setPendingDeleteDish(null);
      return;
    }

    setPendingDishId(dish.id);
    try {
      await deletePremadeDish(uid, dish.id);
      setDishes((current) => current.filter((item) => item.id !== dish.id));
    } catch {
      Alert.alert(t('errors.generic'));
    } finally {
      setPendingDeleteDish(null);
      setPendingDishId(null);
    }
  };

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Text style={[styles.title, { color: colors.textPrimary }]}>
            {t('meal.premadeTitle', { mealType: t(`meal.${route.params.mealType}`) })}
          </Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
            {t('meal.premadeSubtitle')}
          </Text>
        </View>

        <PrimaryButton
          label={t('meal.createPremade')}
          onPress={() => navigation.navigate('PremadeEditor')}
        />

        {isLoading ? (
          <View style={styles.skeletonList}>
            {Array.from({ length: 2 }).map((_, index) => (
              <View
                key={`premade-skeleton-${index}`}
                style={[
                  styles.card,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <SkeletonBlock height={18} width="44%" />
                <SkeletonBlock height={14} width="62%" />
                <SkeletonBlock height={40} borderRadius={radius.md} />
              </View>
            ))}
          </View>
        ) : error ? (
          <View
            style={[
              styles.feedbackCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.feedbackTitle, { color: colors.textPrimary }]}>{error}</Text>
          </View>
        ) : dishes.length === 0 ? (
          <View
            style={[
              styles.feedbackCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.feedbackTitle, { color: colors.textPrimary }]}>
              {t('meal.noPremadeTitle')}
            </Text>
            <Text style={[styles.feedbackText, { color: colors.textSecondary }]}>
              {t('meal.noPremadeBody')}
            </Text>
          </View>
        ) : (
          dishes.map((dish) => (
            <View
              key={dish.id}
              style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
            >
              <View style={styles.cardHeader}>
                <View style={styles.cardCopy}>
                  <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>{dish.name}</Text>
                  <Text style={[styles.cardMeta, { color: colors.textSecondary }]}>
                    {t('meal.premadeIngredientCount', { count: dish.ingredients.length })}
                  </Text>
                </View>
                <Text style={[styles.cardCalories, { color: colors.primary }]}>
                  {t('meal.previewCalories', { calories: dish.totals.calories })}
                </Text>
              </View>

              <Text style={[styles.cardSummary, { color: colors.textSecondary }]}>
                {t('meal.premadeMacroSummary', {
                  grams: dish.totals.grams,
                  protein: dish.totals.proteinGrams,
                  fat: dish.totals.fatGrams,
                  carbs: dish.totals.carbsGrams,
                })}
              </Text>

              <PrimaryButton
                isLoading={pendingDishId === dish.id}
                label={t('meal.addPremadeToLog', {
                  mealType: t(`meal.${route.params.mealType}`),
                })}
                onPress={() => {
                  void handleAddDishToLog(dish);
                }}
              />

              <View style={styles.actions}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => navigation.navigate('PremadeEditor', { dish })}
                >
                  <Text style={[styles.actionText, { color: colors.primary }]}>
                    {t('common.edit')}
                  </Text>
                </Pressable>
                <Pressable accessibilityRole="button" onPress={() => handleDeleteDish(dish)}>
                  <Text style={[styles.actionText, { color: colors.error }]}>
                    {t('common.delete')}
                  </Text>
                </Pressable>
              </View>
            </View>
          ))
        )}
      </ScrollView>
      <AppConfirmDialog
        body={t('meal.deletePremadeBody', { name: pendingDeleteDish?.dish.name ?? '' })}
        cancelLabel={t('common.cancel')}
        onClose={() => setPendingDeleteDish(null)}
        primaryAction={{
          label: t('common.delete'),
          onPress: confirmDeleteDish,
          role: 'destructive',
        }}
        title={t('meal.deletePremadeTitle')}
        visible={pendingDeleteDish !== null}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingBottom: spacing.xxl,
    gap: spacing.md,
  },
  header: {
    gap: spacing.xs,
  },
  title: {
    fontSize: 28,
    fontWeight: '800',
  },
  subtitle: {
    fontSize: 15,
    lineHeight: 22,
  },
  feedback: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xl,
    gap: spacing.sm,
  },
  skeletonList: {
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
  card: {
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.md,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  cardCopy: {
    flex: 1,
    gap: spacing.xs,
  },
  cardTitle: {
    fontSize: 20,
    fontWeight: '800',
  },
  cardMeta: {
    fontSize: 13,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  cardCalories: {
    fontSize: 14,
    fontWeight: '700',
  },
  cardSummary: {
    fontSize: 14,
    lineHeight: 20,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  actionText: {
    fontSize: 14,
    fontWeight: '700',
  },
});
