import React from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { StyleSheet, Text, View } from 'react-native';
import { Screen } from '../../components/Screen';
import { useTranslation } from '../../i18n';
import type { DashboardStackParamList } from '../../navigation/DashboardStack';
import { useTheme } from '../../theme';
import { radius, spacing } from '../../theme/tokens';

type Props = NativeStackScreenProps<DashboardStackParamList, 'MacroDetail'>;

export function MacroDetailScreen({ route }: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const { proteinGrams, fatGrams, carbsGrams, calorieTarget } = route.params;
  const macros = [
    {
      key: 'protein',
      label: t('onboarding.protein'),
      grams: proteinGrams,
      color: colors.primary,
      calories: proteinGrams * 4,
    },
    {
      key: 'fat',
      label: t('onboarding.fat'),
      grams: fatGrams,
      color: colors.tertiary,
      calories: fatGrams * 9,
    },
    {
      key: 'carbs',
      label: t('onboarding.carbs'),
      grams: carbsGrams,
      color: colors.secondary,
      calories: carbsGrams * 4,
    },
  ];

  return (
    <Screen>
      <View style={styles.container}>
        <View>
          <Text style={[styles.title, { color: colors.textPrimary }]}>{t('dashboard.macros')}</Text>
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
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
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
});
