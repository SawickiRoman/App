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
  const { i18n, t } = useTranslation();
  const isRtl = i18n.dir(i18n.resolvedLanguage ?? i18n.language) === 'rtl';
  const progress = target > 0 ? Math.min(eaten / target, 1) : 0;
  const remaining = Math.max(target - eaten, 0);
  const overBudget = eaten > target && target > 0;
  const centerValue = overBudget ? eaten : remaining;
  const size = 160;
  const strokeWidth = 18;
  const radiusValue = (size - strokeWidth) / 2;
  const circumference = Math.PI * 2 * radiusValue;
  const eatenTargetLabel = isRtl
    ? `\u200E${eaten} / ${target}\u200E ${t('common.kcal')}`
    : t('dashboard.eatenTarget', { eaten, target });

  const arcColor = overBudget ? colors.tertiary : colors.primary;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('dashboard.calories')}
      onPress={onPress}
      style={[styles.card, { backgroundColor: colors.surface }]}
    >
      {/* Top row: label + eaten/target */}
      <View style={styles.topRow}>
        <Text style={[styles.eyebrow, { color: colors.textSecondary }]}>
          {t('dashboard.calories')}
        </Text>
        <Text style={[styles.eatenlabel, { color: colors.textSecondary }]}>{eatenTargetLabel}</Text>
      </View>

      <View style={styles.chartWrap}>
        <Svg width={size} height={size}>
          {/* Track */}
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={radiusValue}
            stroke={colors.border}
            strokeWidth={strokeWidth}
            fill="none"
          />
          {/* Progress arc */}
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={radiusValue}
            stroke={arcColor}
            strokeWidth={strokeWidth}
            fill="none"
            strokeDasharray={`${circumference} ${circumference}`}
            strokeDashoffset={circumference * (1 - progress)}
            strokeLinecap="round"
            rotation="-90"
            origin={`${size / 2}, ${size / 2}`}
          />
        </Svg>

        {/* Center label */}
        <View style={styles.chartCenter}>
          <Text
            style={[
              styles.centerValue,
              { color: overBudget ? colors.tertiary : colors.textPrimary },
            ]}
          >
            {centerValue}
          </Text>
          <Text style={[styles.centerUnit, { color: colors.textSecondary }]}>
            {t('common.kcal')}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  eyebrow: {
    fontSize: 13,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  eatenlabel: {
    fontSize: 13,
    fontWeight: '500',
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
    fontSize: 38,
    fontWeight: '800',
    letterSpacing: -1,
  },
  centerUnit: {
    fontSize: 13,
    fontWeight: '600',
    marginTop: -2,
  },
  centerCaption: {
    fontSize: 11,
    fontWeight: '500',
    marginTop: 2,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
});
