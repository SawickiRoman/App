import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from '../i18n';
import { useTheme } from '../theme';
import { radius, spacing } from '../theme/tokens';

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
    <Modal animationType="slide" onRequestClose={onClose} transparent visible={visible}>
      <View style={styles.overlay}>
        {/* Dimmed backdrop tap to close */}
        <Pressable accessibilityRole="button" onPress={onClose} style={StyleSheet.absoluteFill} />

        {/* Bottom sheet — iOS action-sheet style */}
        <View
          accessibilityViewIsModal
          style={[
            styles.sheet,
            {
              backgroundColor: colors.surface,
              borderWidth: 1,
              borderColor: colors.border,
            },
          ]}
        >
          {/* Drag handle */}
          <View style={[styles.handle, { backgroundColor: colors.border }]} />

          {/* Title */}
          <Text style={[styles.title, { color: colors.textSecondary }]}>{title}</Text>

          {/* Options — grouped with hairline separators */}
          <View style={[styles.optionGroup, { backgroundColor: colors.surfaceElevated }]}>
            {options.map((option, index) => {
              const isSelected = option.value === selectedValue;
              const isLast = index === options.length - 1;

              return (
                <Pressable
                  key={option.value}
                  accessibilityRole="button"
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
                  {/* iOS-style checkmark on selected */}
                  {isSelected ? (
                    <Text style={[styles.checkmark, { color: colors.primary }]}>✓</Text>
                  ) : null}
                </Pressable>
              );
            })}
          </View>

          {/* Separate cancel group */}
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
            <Text style={[styles.cancelLabel, { color: colors.primary }]}>
              {t('common.cancel')}
            </Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0, 0, 0, 0.3)',
  },
  sheet: {
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingTop: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.xl,
    gap: spacing.md,
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: spacing.xs,
  },
  title: {
    fontSize: 13,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    textAlign: 'center',
    marginBottom: spacing.xs,
  },
  optionGroup: {
    borderRadius: radius.md,
    overflow: 'hidden',
  },
  option: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
  },
  optionLabel: {
    fontSize: 17,
    fontWeight: '400',
  },
  checkmark: {
    fontSize: 17,
    fontWeight: '600',
  },
  cancelButton: {
    borderRadius: radius.md,
    minHeight: 54,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelLabel: {
    fontSize: 17,
    fontWeight: '600',
  },
});
