import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from '../i18n';
import { useTheme } from '../theme';
import { radius, spacing } from '../theme/tokens';

interface WaterBarProps {
  waterMl: number;
  targetMl: number;
  onPress?: () => void;
}

export function WaterBar({ waterMl, targetMl, onPress }: WaterBarProps) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const progress = targetMl > 0 ? Math.min(waterMl / targetMl, 1) : 0;
  const bubbleCount = Math.round(progress * 8);

  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      onPress={onPress}
      style={[
        styles.card,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
        },
      ]}
    >
      <View style={styles.header}>
        <View>
          <Text style={[styles.eyebrow, { color: colors.textSecondary }]}>
            {t('dashboard.water')}
          </Text>
          <Text style={[styles.title, { color: colors.textPrimary }]}>
            {t('dashboard.waterSummary', { waterMl, targetMl })}
          </Text>
        </View>
        <Text style={[styles.progressText, { color: colors.secondary }]}>
          {Math.round(progress * 100)}%
        </Text>
      </View>

      <View style={[styles.track, { backgroundColor: colors.border }]}>
        {progress > 0 ? (
          <View
            style={[
              styles.fill,
              {
                width: `${progress * 100}%`,
                backgroundColor: colors.secondary,
              },
            ]}
          >
            <View style={styles.bubbles}>
              {Array.from({ length: bubbleCount }).map((_, index) => (
                <View
                  key={index}
                  style={[
                    styles.bubble,
                    {
                      opacity: 0.45 + index * 0.08,
                    },
                  ]}
                />
              ))}
            </View>
          </View>
        ) : null}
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
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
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
  progressText: {
    fontSize: 18,
    fontWeight: '800',
  },
  track: {
    height: 28,
    borderRadius: 999,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    minWidth: 10,
    borderRadius: 999,
    justifyContent: 'center',
  },
  bubbles: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
  },
  bubble: {
    width: 10,
    height: 10,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
  },
});
