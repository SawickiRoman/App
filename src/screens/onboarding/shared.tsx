import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { radius, spacing } from '../../theme';
import { useTheme } from '../../theme';

export const TOTAL_ONBOARDING_QUESTIONS = 7;

export function stepProgress(step: number) {
  return step / TOTAL_ONBOARDING_QUESTIONS;
}

export function FieldHint({ children }: { children: React.ReactNode }) {
  const { colors } = useTheme();

  return <Text style={[styles.hint, { color: colors.textSecondary }]}>{children}</Text>;
}

export function MetricCard({ label, value }: { label: string; value: string }) {
  const { colors } = useTheme();

  return (
    <View style={[styles.metric, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <Text style={[styles.metricLabel, { color: colors.textSecondary }]}>{label}</Text>
      <Text style={[styles.metricValue, { color: colors.textPrimary }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  hint: {
    fontSize: 14,
    lineHeight: 20,
  },
  metric: {
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    gap: spacing.xs,
  },
  metricLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  metricValue: {
    fontSize: 22,
    fontWeight: '700',
  },
});
