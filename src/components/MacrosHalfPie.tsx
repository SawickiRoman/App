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
  proteinTargetGrams: number;
  fatTargetGrams: number;
  carbsTargetGrams: number;
  onPress?: () => void;
}

interface MacroHalfDonutRowProps {
  label: string;
  accentColor: string;
  value: number;
  target: number;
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

export function MacrosHalfPie({
  proteinGrams,
  fatGrams,
  carbsGrams,
  proteinTargetGrams,
  fatTargetGrams,
  carbsTargetGrams,
  onPress,
}: MacrosHalfPieProps) {
  const { colors } = useTheme();
  const { t } = useTranslation();

  const macros = [
    {
      key: 'protein',
      label: t('onboarding.protein'),
      accentColor: colors.primary,
      value: proteinGrams,
      target: proteinTargetGrams,
    },
    {
      key: 'fat',
      label: t('onboarding.fat'),
      accentColor: colors.tertiary,
      value: fatGrams,
      target: fatTargetGrams,
    },
    {
      key: 'carbs',
      label: t('onboarding.carbs'),
      accentColor: colors.secondary,
      value: carbsGrams,
      target: carbsTargetGrams,
    },
  ];

  return (
    <View style={[styles.card, { backgroundColor: colors.surface }]}>
      <Text style={[styles.eyebrow, { color: colors.textSecondary }]}>{t('dashboard.macros')}</Text>

      <View style={styles.rows}>
        {macros.map((macro) => (
          <MacroHalfDonutRow
            key={macro.key}
            label={macro.label}
            accentColor={macro.accentColor}
            value={macro.value}
            target={macro.target}
            onPress={onPress}
          />
        ))}
      </View>
    </View>
  );
}

function MacroHalfDonutRow({ label, accentColor, value, target, onPress }: MacroHalfDonutRowProps) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const size = 88;
  const svgHeight = 52;
  const strokeWidth = 12;
  const centerX = size / 2;
  const centerY = 46;
  const radiusValue = 28;
  const progress = target > 0 ? Math.min(value / target, 1) : 0;
  const progressText = `${value}${t('common.g')} / ${target}${t('common.g')}`;
  const accessibilityLabel = `${label}, ${value}${t('common.g')} of ${target}${t('common.g')}`;
  const pct = target > 0 ? Math.round((value / target) * 100) : 0;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={styles.row}
    >
      {/* Half-donut chart */}
      <View style={styles.rowChartWrap}>
        <Svg width={size} height={svgHeight}>
          <Path
            d={describeArc(centerX, centerY, radiusValue, 180, 360)}
            stroke={colors.border}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            fill="none"
          />
          {progress > 0 ? (
            <Path
              d={describeArc(centerX, centerY, radiusValue, 180, 180 + 180 * progress)}
              stroke={accentColor}
              strokeWidth={strokeWidth}
              strokeLinecap="round"
              fill="none"
            />
          ) : null}
        </Svg>
      </View>

      {/* Label + value */}
      <View style={styles.rowCopy}>
        <Text style={[styles.rowLabel, { color: colors.textPrimary }]}>{label}</Text>
        <Text style={[styles.rowValue, { color: colors.textSecondary }]}>{progressText}</Text>
      </View>

      {/* Percentage badge */}
      <View style={[styles.pctBadge, { backgroundColor: `${accentColor}18` }]}>
        <Text style={[styles.pctText, { color: accentColor }]}>{pct}%</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.sm,
    paddingHorizontal: spacing.lg,
    gap: spacing.sm,
  },
  eyebrow: {
    fontSize: 13,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: spacing.xs,
  },
  rows: {
    gap: 0,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    gap: spacing.sm,
    minHeight: 68,
  },

  rowChartWrap: {
    width: 88,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  rowCopy: {
    flex: 1,
    gap: 2,
  },
  rowLabel: {
    fontSize: 15,
    fontWeight: '600',
  },
  rowValue: {
    fontSize: 13,
    fontWeight: '400',
  },
  pctBadge: {
    minWidth: 44,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
  },
  pctText: {
    fontSize: 12,
    fontWeight: '700',
  },
});
