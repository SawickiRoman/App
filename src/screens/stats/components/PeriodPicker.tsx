import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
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
    <View style={[styles.content, { backgroundColor: colors.surface, borderColor: colors.border }]}>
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
                backgroundColor: selected ? colors.primary : 'transparent',
              },
            ]}
          >
            <Text style={[styles.label, { color: selected ? '#FFFFFF' : colors.textSecondary }]}>
              {t(`stats.period.${period}`)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    flexDirection: 'row',
    gap: spacing.xs,
    padding: spacing.xs,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.md,
  },
  option: {
    flex: 1,
    minHeight: 38,
    borderRadius: radius.xs,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xs,
  },
  label: {
    fontSize: 13,
    fontWeight: '800',
  },
});
