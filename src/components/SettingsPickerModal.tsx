import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from '../i18n';
import { useTheme } from '../theme';
import { radius, spacing } from '../theme/tokens';
import { AppBottomSheet } from './AppBottomSheet';

interface SettingsPickerOption {
  label: string;
  value: string;
}

interface SettingsPickerModalProps {
  visible: boolean;
  title: string;
  options: SettingsPickerOption[];
  selectedValue?: string;
  disabled?: boolean;
  onClose: () => void;
  onSelect: (value: string) => void;
}

export function SettingsPickerModal({
  visible,
  title,
  options,
  selectedValue,
  disabled = false,
  onClose,
  onSelect,
}: SettingsPickerModalProps) {
  const { colors } = useTheme();
  const { t } = useTranslation();

  return (
    <AppBottomSheet onClose={onClose} visible={visible}>
      <Text style={[styles.title, { color: colors.textSecondary }]}>{title}</Text>
      <View
        accessibilityLabel={title}
        accessibilityRole="radiogroup"
        style={[styles.optionGroup, { backgroundColor: colors.surfaceElevated }]}
      >
        {options.map((option, index) => {
          const isSelected = option.value === selectedValue;
          const isLast = index === options.length - 1;

          return (
            <Pressable
              key={option.value}
              accessibilityRole="radio"
              accessibilityState={{ checked: isSelected, disabled }}
              disabled={disabled}
              onPress={() => onSelect(option.value)}
              style={({ pressed }) => [
                styles.option,
                pressed && { opacity: 0.6 },
                !isLast && {
                  borderBottomWidth: StyleSheet.hairlineWidth,
                  borderBottomColor: colors.border,
                },
              ]}
            >
              <Text
                style={[
                  styles.optionLabel,
                  { color: isSelected ? colors.primary : colors.textPrimary },
                ]}
              >
                {option.label}
              </Text>
              {isSelected ? (
                <Text style={[styles.checkmark, { color: colors.primary }]}>✓</Text>
              ) : null}
            </Pressable>
          );
        })}
      </View>
      <Pressable
        accessibilityRole="button"
        disabled={disabled}
        onPress={onClose}
        style={({ pressed }) => [
          styles.cancelButton,
          {
            backgroundColor: colors.surfaceElevated,
            opacity: pressed ? 0.7 : 1,
          },
        ]}
      >
        <Text style={[styles.cancelLabel, { color: colors.primary }]}>{t('common.cancel')}</Text>
      </Pressable>
    </AppBottomSheet>
  );
}

const styles = StyleSheet.create({
  title: {
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 0.5,
    marginBottom: spacing.xs,
    textAlign: 'center',
    textTransform: 'uppercase',
  },
  optionGroup: {
    borderRadius: radius.md,
    marginBottom: spacing.md,
    overflow: 'hidden',
  },
  option: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    minHeight: 54,
    paddingHorizontal: spacing.md,
  },
  optionLabel: { fontSize: 17, fontWeight: '400' },
  checkmark: { fontSize: 17, fontWeight: '600' },
  cancelButton: {
    alignItems: 'center',
    borderRadius: radius.md,
    justifyContent: 'center',
    minHeight: 54,
  },
  cancelLabel: { fontSize: 17, fontWeight: '600' },
});
