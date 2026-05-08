import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import { useTranslation } from '../../../i18n';
import type { StatsPeriod } from '../../../services/stats';
import { useTheme } from '../../../theme';
import { radius, spacing } from '../../../theme/tokens';

interface PeriodPickerProps {
  value: StatsPeriod;
  onChange: (value: StatsPeriod) => void;
}

const PERIODS: StatsPeriod[] = ['7d', '30d', '90d', '1y', 'all'];

export function PeriodPicker({ value, onChange }: PeriodPickerProps) {
  const { colors } = useTheme();
  const { t } = useTranslation();

  return (
    <ScrollView
      horizontal
      contentContainerStyle={styles.content}
      showsHorizontalScrollIndicator={false}
    >
      {PERIODS.map((period) => {
        const selected = period === value;

        return (
          <Pressable
            key={period}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            onPress={() => onChange(period)}
            style={[
              styles.option,
              {
                backgroundColor: selected ? colors.primary : colors.surface,
                borderColor: selected ? colors.primary : colors.border,
              },
            ]}
          >
            <Text style={[styles.label, { color: selected ? '#FFFFFF' : colors.textPrimary }]}>
              {t(`stats.period.${period}`)}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: spacing.sm,
    paddingVertical: 2,
  },
  option: {
    minWidth: 64,
    minHeight: 36,
    borderWidth: 1,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  label: {
    fontSize: 13,
    fontWeight: '800',
  },
});
