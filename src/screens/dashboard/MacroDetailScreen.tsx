import React from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { MealList } from '../../components/MealList';
import { Screen } from '../../components/Screen';
import { SkeletonBlock } from '../../components/Skeleton';
import { useTranslation } from '../../i18n';
import type { DashboardStackParamList } from '../../navigation/DashboardStack';
import { getEmptyDayDoc, subscribeToDayDoc, type DayListenerState } from '../../services/dashboard';
import { useAuthStore } from '../../store/authStore';
import { useTheme } from '../../theme';
import { radius, spacing } from '../../theme/tokens';

type Props = NativeStackScreenProps<DashboardStackParamList, 'MacroDetail'>;

export function MacroDetailScreen({ route }: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const user = useAuthStore((state) => state.user);
  const { dateKey, proteinGrams, fatGrams, carbsGrams, calorieTarget, meals } = route.params;
  const [dayState, setDayState] = React.useState<DayListenerState>({
    status: 'loading',
    data: {
      ...getEmptyDayDoc(dateKey),
      totals: {
        calories: proteinGrams * 4 + fatGrams * 9 + carbsGrams * 4,
        proteinGrams,
        fatGrams,
        carbsGrams,
      },
      meals,
    },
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

  const totals =
    dayState.status === 'error'
      ? {
          proteinGrams,
          fatGrams,
          carbsGrams,
        }
      : dayState.data.totals;
  const macros = [
    {
      key: 'protein',
      label: t('onboarding.protein'),
      grams: totals.proteinGrams,
      color: colors.primary,
      calories: totals.proteinGrams * 4,
    },
    {
      key: 'fat',
      label: t('onboarding.fat'),
      grams: totals.fatGrams,
      color: colors.tertiary,
      calories: totals.fatGrams * 9,
    },
    {
      key: 'carbs',
      label: t('onboarding.carbs'),
      grams: totals.carbsGrams,
      color: colors.secondary,
      calories: totals.carbsGrams * 4,
    },
  ];

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.hero}>
          <Text style={[styles.title, { color: colors.textPrimary }]}>
            {t('dashboard.macroBreakdown')}
          </Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
            {t('dashboard.macroDetailSubtitle', { calorieTarget })}
          </Text>
        </View>

        {macros.map((macro) => (
          <View
            key={macro.key}
            style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <View style={styles.cardHeader}>
              <View style={styles.cardLabel}>
                <View style={[styles.swatch, { backgroundColor: macro.color }]} />
                <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>{macro.label}</Text>
              </View>
              <Text style={[styles.cardValue, { color: colors.textPrimary }]}>
                {macro.grams}
                {t('common.g')}
              </Text>
            </View>
            <Text style={[styles.cardMeta, { color: colors.textSecondary }]}>
              {t('dashboard.macroCalories', { calories: macro.calories })}
            </Text>
          </View>
        ))}

        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
            {t('dashboard.dayMeals')}
          </Text>
        </View>

        {dayState.status === 'loading' ? (
          <View style={styles.skeletonStack}>
            <View
              style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
            >
              <SkeletonBlock height={18} width="28%" />
              <SkeletonBlock height={88} borderRadius={radius.md} />
              <SkeletonBlock height={88} borderRadius={radius.md} />
            </View>
          </View>
        ) : dayState.status === 'error' ? (
          <MealList
            meals={meals}
            emptyTitle={t('dashboard.noMealsLoggedToday')}
            showEmptyGroups={false}
            variant="compact"
          />
        ) : (
          <MealList
            meals={dayState.data.meals}
            emptyTitle={t('dashboard.noMealsLoggedToday')}
            showEmptyGroups={false}
            variant="compact"
          />
        )}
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
  sectionHeader: {
    marginTop: spacing.sm,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '700',
  },
  card: {
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  cardLabel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  swatch: {
    width: 12,
    height: 12,
    borderRadius: 999,
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  cardValue: {
    fontSize: 20,
    fontWeight: '800',
  },
  cardMeta: {
    fontSize: 14,
    lineHeight: 20,
  },
  skeletonStack: {
    gap: spacing.md,
  },
});
