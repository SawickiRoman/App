import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from '../i18n';
import { useTheme } from '../theme';
import { radius, spacing } from '../theme/tokens';

interface WaterBarProps {
  waterMl: number;
  targetMl: number;
  onAddPress?: () => void;
  addDisabled?: boolean;
}

export function WaterBar({ waterMl, targetMl, onAddPress, addDisabled }: WaterBarProps) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const progress = targetMl > 0 ? Math.min(waterMl / targetMl, 1) : 0;
  const pct = Math.round(progress * 100);

  return (
    <View style={[styles.card, { backgroundColor: colors.surface }]}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Text style={[styles.eyebrow, { color: colors.textSecondary }]}>
            💧 {t('dashboard.water')}
          </Text>
          <Text style={[styles.title, { color: colors.textPrimary }]}>
            {t('dashboard.waterSummary', { waterMl, targetMl })}
          </Text>
        </View>

        {/* Add button — pill style */}
        <Pressable
          accessibilityLabel={t('water.add')}
          accessibilityRole="button"
          accessibilityState={{ disabled: Boolean(addDisabled) }}
          disabled={addDisabled}
          onPress={onAddPress}
          style={[
            styles.addButton,
            {
              backgroundColor: colors.primary,
              opacity: addDisabled ? 0.5 : 1,
            },
          ]}
        >
          <Text style={styles.addButtonLabel}>+ {t('water.add') ?? 'Add'}</Text>
        </Pressable>
      </View>

      {/* Progress track */}
      <View style={[styles.track, { backgroundColor: colors.border }]}>
        {progress > 0 ? (
          <View
            style={[
              styles.fill,
              {
                width: `${progress * 100}%`,
                backgroundColor: colors.primary,
              },
            ]}
          />
        ) : null}
      </View>

      {/* Percentage label */}
      <Text style={[styles.pctLabel, { color: colors.textSecondary }]}>
        {pct}% · {100 - pct}% {t('dashboard.remaining')}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.md,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  headerLeft: {
    gap: 3,
    flex: 1,
  },
  eyebrow: {
    fontSize: 13,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  addButton: {
    height: 34,
    borderRadius: 17,
    paddingHorizontal: spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addButtonLabel: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  track: {
    height: 14,
    borderRadius: 999,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    minWidth: 14,
    borderRadius: 999,
  },
  pctLabel: {
    fontSize: 13,
    fontWeight: '500',
    marginTop: -spacing.xs,
  },
});
