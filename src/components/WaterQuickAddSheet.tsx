import React from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { PrimaryButton } from './PrimaryButton';
import { SegmentedToggle } from './SegmentedToggle';
import { TextField } from './TextField';
import { useTranslation } from '../i18n';
import { useTheme } from '../theme';
import { radius, spacing } from '../theme/tokens';

type WaterUnit = 'ml' | 'oz';

const QUICK_ADD_AMOUNTS: Record<WaterUnit, number[]> = {
  ml: [100, 200, 250, 500],
  oz: [4, 8, 12, 16],
};

const OUNCE_TO_ML = 29.5735;

interface WaterQuickAddSheetProps {
  visible: boolean;
  isSubmitting?: boolean;
  onClose: () => void;
  onSubmit: (amountMl: number) => Promise<boolean> | boolean;
}

export function WaterQuickAddSheet({
  visible,
  isSubmitting,
  onClose,
  onSubmit,
}: WaterQuickAddSheetProps) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const [amountText, setAmountText] = React.useState('');
  const [unit, setUnit] = React.useState<WaterUnit>('ml');

  React.useEffect(() => {
    if (!visible) {
      return;
    }
    setAmountText('');
    setUnit('ml');
  }, [visible]);

  const parsedAmount = Number(amountText.replace(',', '.'));
  const amountMl =
    Number.isFinite(parsedAmount) && parsedAmount > 0
      ? unit === 'ml'
        ? Math.round(parsedAmount)
        : Math.round(parsedAmount * OUNCE_TO_ML)
      : 0;
  const canSubmit = amountMl > 0 && !isSubmitting;

  const handleSave = async () => {
    if (!canSubmit) {
      return;
    }
    const shouldClose = await onSubmit(amountMl);
    if (shouldClose !== false) {
      onClose();
    }
  };

  const handleUnitChange = (nextUnit: WaterUnit) => {
    setUnit(nextUnit);
    setAmountText('');
  };

  return (
    <Modal animationType="slide" onRequestClose={onClose} transparent visible={visible}>
      <View style={styles.overlay}>
        {/* Tap backdrop to close */}
        <Pressable accessibilityRole="button" onPress={onClose} style={StyleSheet.absoluteFill} />

        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.sheetWrap}
        >
          <View
            style={[
              styles.sheet,
              {
                backgroundColor: colors.surface,
              },
            ]}
          >
            {/* Drag handle */}
            <View style={[styles.handle, { backgroundColor: colors.border }]} />

            {/* Header */}
            <View style={styles.header}>
              <Text style={[styles.title, { color: colors.textPrimary }]}>
                {t('water.quickAdd')}
              </Text>
              {/* iOS-style Cancel button (tappable text) */}
              <Pressable accessibilityRole="button" onPress={onClose}>
                <Text style={[styles.cancelLabel, { color: colors.primary }]}>
                  {t('common.cancel')}
                </Text>
              </Pressable>
            </View>

            {/* Amount input */}
            <TextField
              accessibilityLabel={t('water.amount')}
              keyboardType="decimal-pad"
              label={t('water.amount')}
              onChangeText={setAmountText}
              placeholder="250"
              value={amountText}
            />

            {/* Unit toggle — iOS UISegmentedControl */}
            <SegmentedToggle<WaterUnit>
              onChange={handleUnitChange}
              options={[
                { label: t('water.unit.ml'), value: 'ml' },
                { label: t('water.unit.oz'), value: 'oz' },
              ]}
              value={unit}
            />

            {/* Quick-add amount chips */}
            <View style={styles.quickAddSection}>
              <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>
                {t('water.add')}
              </Text>
              <View style={styles.chipRow}>
                {QUICK_ADD_AMOUNTS[unit].map((chipValue) => {
                  const selected = amountText === String(chipValue);

                  return (
                    <Pressable
                      key={`${unit}-${chipValue}`}
                      accessibilityRole="button"
                      onPress={() => setAmountText(String(chipValue))}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: selected ? colors.secondary : colors.surfaceElevated,
                          borderWidth: selected ? 0 : StyleSheet.hairlineWidth,
                          borderColor: colors.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.chipLabel,
                          { color: selected ? '#FFFFFF' : colors.textPrimary },
                        ]}
                      >
                        {chipValue} {t(`water.unit.${unit}`)}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <PrimaryButton
              disabled={!canSubmit}
              isLoading={isSubmitting}
              label={t('water.save')}
              onPress={() => {
                void handleSave();
              }}
            />
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.4)',
  },
  sheetWrap: {
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingTop: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xl,
    gap: spacing.lg,
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: spacing.xs,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  cancelLabel: {
    fontSize: 17,
    fontWeight: '400',
  },
  quickAddSection: {
    gap: spacing.sm,
  },
  sectionLabel: {
    fontSize: 13,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  chip: {
    minWidth: 88,
    minHeight: 40,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  chipLabel: {
    fontSize: 15,
    fontWeight: '600',
  },
});
