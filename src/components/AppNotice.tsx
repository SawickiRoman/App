import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../theme';
import { radius, spacing } from '../theme/tokens';

type AppNoticeTone = 'info' | 'success' | 'error';

interface AppNoticeProps {
  title?: string;
  message: string;
  tone?: AppNoticeTone;
  actionLabel?: string;
  onAction?: () => void;
}

export function AppNotice({ title, message, tone = 'info', actionLabel, onAction }: AppNoticeProps) {
  const { colors } = useTheme();
  const accentColor =
    tone === 'success' ? colors.success : tone === 'error' ? colors.error : colors.primary;

  return (
    <View
      accessibilityRole={tone === 'error' ? 'alert' : 'text'}
      style={[styles.notice, { backgroundColor: colors.surface, borderLeftColor: accentColor }]}
    >
      {title ? <Text style={[styles.title, { color: colors.textPrimary }]}>{title}</Text> : null}
      <Text style={[styles.message, { color: colors.textPrimary }]}>{message}</Text>
      {actionLabel && onAction ? (
        <Pressable accessibilityRole="button" onPress={onAction} style={styles.action}>
          <Text style={[styles.actionLabel, { color: accentColor }]}>{actionLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  notice: {
    borderRadius: radius.sm,
    borderLeftWidth: 4,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    gap: spacing.xs,
  },
  title: {
    fontSize: 13,
    fontWeight: '800',
  },
  message: {
    fontSize: 15,
    fontWeight: '500',
    lineHeight: 20,
  },
  action: {
    alignSelf: 'flex-start',
    paddingVertical: spacing.xs,
  },
  actionLabel: {
    fontSize: 14,
    fontWeight: '800',
  },
});
