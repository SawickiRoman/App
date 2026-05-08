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
import { TextField } from './TextField';
import { useTranslation } from '../i18n';
import { useTheme } from '../theme';
import { radius, spacing } from '../theme/tokens';

export interface FoodNutritionFormValues {
  calories: string;
  protein: string;
  fat: string;
  carbs: string;
}

interface FoodNutritionEditorModalProps {
  visible: boolean;
  foodName: string;
  values: FoodNutritionFormValues;
  onChange: (field: keyof FoodNutritionFormValues, value: string) => void;
  onClose: () => void;
  onSave: () => void;
}

export function FoodNutritionEditorModal({
  visible,
  foodName,
  values,
  onChange,
  onClose,
  onSave,
}: FoodNutritionEditorModalProps) {
  const { colors } = useTheme();
  const { t } = useTranslation();

  return (
    <Modal animationType="fade" onRequestClose={onClose} transparent visible={visible}>
      <View style={styles.overlay}>
        <Pressable accessibilityRole="button" onPress={onClose} style={StyleSheet.absoluteFill} />

        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.sheetWrap}
        >
          <View
            accessibilityViewIsModal
            style={[
              styles.sheet,
              {
                backgroundColor: colors.background,
                borderColor: colors.border,
              },
            ]}
          >
            <View style={styles.header}>
              <Text style={[styles.title, { color: colors.textPrimary }]}>
                {t('meal.completeNutrition')}
              </Text>
              <Pressable accessibilityRole="button" onPress={onClose}>
                <Text style={[styles.closeLabel, { color: colors.textSecondary }]}>
                  {t('common.cancel')}
                </Text>
              </Pressable>
            </View>

            <Text style={[styles.body, { color: colors.textSecondary }]}>
              {t('meal.completeNutritionBody', { name: foodName })}
            </Text>

            <TextField
              keyboardType="decimal-pad"
              label={t('meal.manualCalories')}
              onChangeText={(value) => onChange('calories', value)}
              value={values.calories}
            />
            <TextField
              keyboardType="decimal-pad"
              label={t('meal.manualProtein')}
              onChangeText={(value) => onChange('protein', value)}
              value={values.protein}
            />
            <TextField
              keyboardType="decimal-pad"
              label={t('meal.manualFat')}
              onChangeText={(value) => onChange('fat', value)}
              value={values.fat}
            />
            <TextField
              keyboardType="decimal-pad"
              label={t('meal.manualCarbs')}
              onChangeText={(value) => onChange('carbs', value)}
              value={values.carbs}
            />

            <PrimaryButton label={t('meal.saveNutrition')} onPress={onSave} />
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
    backgroundColor: 'rgba(15, 23, 42, 0.38)',
  },
  sheetWrap: {
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    borderWidth: 1,
    borderBottomWidth: 0,
    padding: spacing.lg,
    gap: spacing.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  title: {
    flex: 1,
    fontSize: 22,
    fontWeight: '800',
  },
  closeLabel: {
    fontSize: 14,
    fontWeight: '700',
  },
  body: {
    fontSize: 14,
    lineHeight: 20,
  },
});
