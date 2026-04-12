import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useTranslation } from '../i18n';
import { useTheme } from '../theme';
import { radius, spacing } from '../theme/tokens';

interface MacrosHalfPieProps {
  proteinGrams: number;
  fatGrams: number;
  carbsGrams: number;
  onPress?: () => void;
}

function polarToCartesian(cx: number, cy: number, radiusValue: number, angleInDegrees: number) {
  const angleInRadians = (Math.PI / 180) * angleInDegrees;

  return {
    x: cx + radiusValue * Math.cos(angleInRadians),
    y: cy + radiusValue * Math.sin(angleInRadians),
  };
}

function describeArc(
  cx: number,
  cy: number,
  radiusValue: number,
  startAngle: number,
  endAngle: number,
) {
  const start = polarToCartesian(cx, cy, radiusValue, endAngle);
  const end = polarToCartesian(cx, cy, radiusValue, startAngle);
  const largeArcFlag = endAngle - startAngle <= 180 ? '0' : '1';

  return `M ${start.x} ${start.y} A ${radiusValue} ${radiusValue} 0 ${largeArcFlag} 0 ${end.x} ${end.y}`;
}

export function MacrosHalfPie({ proteinGrams, fatGrams, carbsGrams, onPress }: MacrosHalfPieProps) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const total = proteinGrams + fatGrams + carbsGrams;
  const safeTotal = total > 0 ? total : 1;
  const size = 240;
  const strokeWidth = 28;
  const centerX = size / 2;
  const centerY = size - 10;
  const radiusValue = 84;
  const segments = [
    { key: 'protein', label: t('onboarding.protein'), color: colors.primary, value: proteinGrams },
    { key: 'fat', label: t('onboarding.fat'), color: colors.tertiary, value: fatGrams },
    { key: 'carbs', label: t('onboarding.carbs'), color: colors.secondary, value: carbsGrams },
  ];

  let cursor = 180;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('dashboard.macros')}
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
          {t('dashboard.macros')}
        </Text>
        <Text style={[styles.title, { color: colors.textPrimary }]}>
          {t('dashboard.macroSummary', { protein: proteinGrams, fat: fatGrams, carbs: carbsGrams })}
        </Text>
      </View>

      <View style={styles.chartWrap}>
        <Svg width={size} height={140}>
          <Path
            d={describeArc(centerX, centerY, radiusValue, 180, 360)}
            stroke={colors.border}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            fill="none"
          />
          {segments.map((segment) => {
            const sweep = 180 * (segment.value / safeTotal);
            const start = cursor;
            const end = cursor + sweep;
            cursor = end;

            if (segment.value <= 0) {
              return null;
            }

            return (
              <Path
                key={segment.key}
                d={describeArc(centerX, centerY, radiusValue, start, end)}
                stroke={segment.color}
                strokeWidth={strokeWidth}
                strokeLinecap="round"
                fill="none"
              />
            );
          })}
        </Svg>
      </View>

      <View style={styles.legend}>
        {segments.map((segment) => (
          <View key={segment.key} style={styles.legendItem}>
            <View style={[styles.swatch, { backgroundColor: segment.color }]} />
            <Text style={[styles.legendLabel, { color: colors.textSecondary }]}>
              {segment.label}
            </Text>
            <Text style={[styles.legendValue, { color: colors.textPrimary }]}>
              {segment.value}
              {t('common.g')}
            </Text>
          </View>
        ))}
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
    fontSize: 20,
    fontWeight: '700',
    marginTop: spacing.xs,
  },
  chartWrap: {
    alignItems: 'center',
    marginTop: spacing.sm,
  },
  legend: {
    gap: spacing.sm,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  swatch: {
    width: 10,
    height: 10,
    borderRadius: 999,
  },
  legendLabel: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
  },
  legendValue: {
    fontSize: 14,
    fontWeight: '700',
  },
});
