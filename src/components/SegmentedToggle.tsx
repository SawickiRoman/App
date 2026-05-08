import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { radius, spacing } from '../theme';
import { useTheme } from '../theme';

interface SegmentedToggleOption<T extends string> {
  label: string;
  value: T;
}

interface SegmentedToggleProps<T extends string> {
  options: SegmentedToggleOption<T>[];
  value: T;
  onChange: (value: T) => void;
}

export function SegmentedToggle<T extends string>({
  options,
  value,
  onChange,
}: SegmentedToggleProps<T>) {
  const { colors, scheme } = useTheme();

  // iOS UISegmentedControl background  colors
  const trackBg = scheme === 'dark' ? '#3A3A3C' : '#E5E5EA';
  const thumbBg = scheme === 'dark' ? '#636366' : '#FFFFFF';

  return (
    <View style={[styles.track, { backgroundColor: trackBg }]}>
      {options.map((option) => {
        const selected = option.value === value;

        return (
          <TouchableOpacity
            key={option.value}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            onPress={() => onChange(option.value)}
            style={[
              styles.option,
              selected && {
                backgroundColor: thumbBg,
              },
            ]}
          >
            <Text
              ellipsizeMode="tail"
              numberOfLines={1}
              style={[
                styles.label,
                { color: selected ? colors.textPrimary : colors.textSecondary },
              ]}
            >
              {option.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    borderRadius: radius.sm,
    padding: 3,
    gap: 3,
  },
  option: {
    flex: 1,
    minHeight: 32,
    borderRadius: radius.xs + 2,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
    flexShrink: 1,
  },
});
