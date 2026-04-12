import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { radius, spacing } from '../theme';
import { useTheme } from '../theme';

interface ChoiceCardProps {
  title: string;
  description?: string;
  selected?: boolean;
  onPress: () => void;
}

export function ChoiceCard({ title, description, selected, onPress }: ChoiceCardProps) {
  const { colors } = useTheme();

  return (
    <TouchableOpacity
      accessibilityRole="button"
      onPress={onPress}
      style={[
        styles.card,
        {
          backgroundColor: selected ? colors.primary : colors.surface,
          borderColor: selected ? colors.primary : colors.border,
        },
      ]}
    >
      <View style={styles.copy}>
        <Text style={[styles.title, { color: selected ? '#FFFFFF' : colors.textPrimary }]}>
          {title}
        </Text>
        {description ? (
          <Text
            style={[styles.description, { color: selected ? '#E2E8F0' : colors.textSecondary }]}
          >
            {description}
          </Text>
        ) : null}
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: radius.md,
    minHeight: 72,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
  },
  copy: {
    gap: spacing.xs,
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
  },
  description: {
    fontSize: 14,
    lineHeight: 20,
  },
});
