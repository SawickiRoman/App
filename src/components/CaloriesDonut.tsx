import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { useTranslation } from '../i18n';
import { useTheme } from '../theme';
import { radius, spacing } from '../theme/tokens';

interface CaloriesDonutProps {
  eaten: number;
  target: number;
  onPress?: () => void;
}

export function CaloriesDonut({ eaten, target, onPress }: CaloriesDonutProps) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const progress = target > 0 ? Math.min(eaten / target, 1) : 0;
  const remaining = Math.max(target - eaten, 0);
  const size = 168;
  const strokeWidth = 16;
  const radiusValue = (size - strokeWidth) / 2;
  const circumference = Math.PI * 2 * radiusValue;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('dashboard.calories')}
      onPress={onPress}
      style={[
        styles.card,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
        },
      ]}
    >
      <View>
        <Text style={[styles.eyebrow, { color: colors.textSecondary }]}>
          {t('dashboard.calories')}
        </Text>
        <Text style={[styles.title, { color: colors.textPrimary }]}>
          {t('dashboard.eatenTarget', { eaten, target })}
        </Text>
      </View>

      <View style={styles.chartWrap}>
        <Svg width={size} height={size}>
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={radiusValue}
            stroke={colors.border}
            strokeWidth={strokeWidth}
            fill="none"
          />
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={radiusValue}
            stroke={colors.primary}
            strokeWidth={strokeWidth}
            fill="none"
            strokeDasharray={`${circumference} ${circumference}`}
            strokeDashoffset={circumference * (1 - progress)}
            strokeLinecap="round"
            rotation="-90"
            origin={`${size / 2}, ${size / 2}`}
          />
        </Svg>

        <View style={styles.chartCenter}>
          <Text style={[styles.centerValue, { color: colors.textPrimary }]}>{eaten}</Text>
          <Text style={[styles.centerUnit, { color: colors.textSecondary }]}>
            {t('common.kcal')}
          </Text>
        </View>
      </View>

      <View style={styles.metricsRow}>
        <View style={styles.metric}>
          <Text style={[styles.metricLabel, { color: colors.textSecondary }]}>
            {t('dashboard.remaining')}
          </Text>
          <Text style={[styles.metricValue, { color: colors.textPrimary }]}>{remaining}</Text>
        </View>
        <View style={styles.metric}>
          <Text style={[styles.metricLabel, { color: colors.textSecondary }]}>
            {t('dashboard.target')}
          </Text>
          <Text style={[styles.metricValue, { color: colors.textPrimary }]}>{target}</Text>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.md,
  },
  eyebrow: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    marginTop: spacing.xs,
  },
  chartWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  chartCenter: {
    position: 'absolute',
    alignItems: 'center',
  },
  centerValue: {
    fontSize: 34,
    fontWeight: '800',
  },
  centerUnit: {
    fontSize: 13,
    fontWeight: '600',
  },
  metricsRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  metric: {
    flex: 1,
    gap: spacing.xs,
  },
  metricLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  metricValue: {
    fontSize: 18,
    fontWeight: '700',
  },
});
