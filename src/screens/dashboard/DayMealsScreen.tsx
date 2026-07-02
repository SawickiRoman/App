import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { format } from 'date-fns';
import { Screen } from '../../components/Screen';
import { useTranslation } from '../../i18n';
import type { DashboardStackParamList } from '../../navigation/DashboardStack';
import { getEmptyDayDoc, subscribeToDayDoc, type DayListenerState } from '../../services/dashboard';
import { useAuthStore } from '../../store/authStore';
import { useTheme } from '../../theme';
import { radius, spacing } from '../../theme/tokens';
import type { UserMealEntry } from '../../types/firestore';

type Props = NativeStackScreenProps<DashboardStackParamList, 'DayReport'>;

function getMealPortionLabel(
  meal: UserMealEntry,
  t: (key: string, options?: Record<string, unknown>) => string,
): string {
  const unit = meal.servingUnit ?? 'g';
  const amount = meal.servingAmount ?? meal.grams;

  return `${amount} ${t(`common.${unit}`)}`;
}

export function DayMealsScreen({ route }: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const user = useAuthStore((state) => state.user);
  const selectedDate = route.params?.dateKey ?? format(new Date(), 'yyyy-MM-dd');
  const [dayState, setDayState] = React.useState<DayListenerState>({
    status: 'loading',
    data: getEmptyDayDoc(selectedDate),
  });

  React.useEffect(() => {
    if (!user?.uid) {
      setDayState({
        status: 'error',
        data: getEmptyDayDoc(selectedDate),
      });
      return;
    }

    const unsubscribe = subscribeToDayDoc(user.uid, selectedDate, setDayState);
    return unsubscribe;
  }, [selectedDate, user?.uid]);

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View>
          <Text style={[styles.title, { color: colors.textPrimary }]}>{t('dashboard.dayLog')}</Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
            {t('dashboard.dateLabel', { date: selectedDate })}
          </Text>
        </View>

        {dayState.status !== 'ready' || dayState.data.meals.length === 0 ? (
          <View
            style={[
              styles.emptyCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.emptyTitle, { color: colors.textPrimary }]}>
              {t('dashboard.noMealsLogged')}
            </Text>
            <Text style={[styles.emptyBody, { color: colors.textSecondary }]}>
              {t('dashboard.noMealsLoggedBody')}
            </Text>
          </View>
        ) : (
          dayState.data.meals.map((meal) => (
            <View
              key={meal.id}
              style={[
                styles.mealCard,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <View style={styles.mealHeader}>
                <Text style={[styles.mealName, { color: colors.textPrimary }]}>{meal.name}</Text>
                <Text style={[styles.mealCalories, { color: colors.primary }]}>
                  {meal.calories}
                  {t('common.kcal')}
                </Text>
              </View>
              <Text style={[styles.mealMeta, { color: colors.textSecondary }]}>
                {t(`meal.${meal.mealType}`)} · {getMealPortionLabel(meal, t)}
              </Text>
            </View>
          ))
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
  title: {
    fontSize: 28,
    fontWeight: '800',
  },
  subtitle: {
    fontSize: 15,
    lineHeight: 22,
    marginTop: spacing.xs,
  },
  emptyCard: {
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  emptyBody: {
    fontSize: 14,
    lineHeight: 20,
  },
  mealCard: {
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.xs,
  },
  mealHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  mealName: {
    flex: 1,
    fontSize: 18,
    fontWeight: '700',
  },
  mealCalories: {
    fontSize: 16,
    fontWeight: '800',
  },
  mealMeta: {
    fontSize: 14,
    lineHeight: 20,
  },
});
