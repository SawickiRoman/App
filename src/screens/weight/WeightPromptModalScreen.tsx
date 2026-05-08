import React from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { PrimaryButton } from '../../components/PrimaryButton';
import { Screen } from '../../components/Screen';
import { SegmentedToggle } from '../../components/SegmentedToggle';
import { TextField } from '../../components/TextField';
import { useTranslation } from '../../i18n';
import { addWeightEntry } from '../../services/weights';
import { useAuthStore } from '../../store/authStore';
import { useTheme } from '../../theme';
import { radius, spacing } from '../../theme/tokens';
import { roundWeightKg } from '../../utils/goals';

type WeightUnit = 'kg' | 'lb';

export type WeightPromptModalParams = undefined;

interface Props {
  navigation: {
    goBack: () => void;
  };
  route: {
    params?: WeightPromptModalParams;
  };
}

function kgToLb(weightKg: number): number {
  return Math.round((weightKg / 0.45359237) * 10) / 10;
}

function valueToKg(value: string, unit: WeightUnit): number | null {
  const normalized = Number(value.replace(',', '.'));
  if (!Number.isFinite(normalized) || normalized <= 0) {
    return null;
  }

  return roundWeightKg(unit === 'kg' ? normalized : normalized * 0.45359237);
}

export function WeightPromptModalScreen({ navigation, route }: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const user = useAuthStore((state) => state.user);
  const currentProfile = useAuthStore((state) => state.currentProfile);
  const setCurrentProfile = useAuthStore((state) => state.setCurrentProfile);
  const [unit, setUnit] = React.useState<WeightUnit>('kg');
  const [value, setValue] = React.useState(
    currentProfile?.weightKg ? String(roundWeightKg(currentProfile.weightKg)) : '',
  );
  const [error, setError] = React.useState<string | undefined>();
  const [isSaving, setIsSaving] = React.useState(false);

  const handleUnitChange = (nextUnit: WeightUnit) => {
    const currentKg = valueToKg(value, unit);
    setUnit(nextUnit);
    if (currentKg) {
      setValue(String(nextUnit === 'kg' ? currentKg : kgToLb(currentKg)));
    }
  };

  const handleSave = async () => {
    if (!user?.uid) {
      return;
    }

    const weightKg = valueToKg(value, unit);
    if (!weightKg) {
      setError(t('weight.invalidWeight'));
      return;
    }

    setIsSaving(true);
    try {
      const entry = await addWeightEntry(user.uid, {
        weightKg,
      });

      if (currentProfile) {
        setCurrentProfile({
          ...currentProfile,
          weightKg: entry.weightKg,
          lastWeighInAt: entry.date,
          updatedAt: entry.createdAt,
        });
      }

      navigation.goBack();
    } catch {
      Alert.alert(t('weight.promptTitle'), t('errors.generic'));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Screen>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.hero}>
          <Text style={[styles.title, { color: colors.textPrimary }]}>
            {t('weight.promptTitle')}
          </Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
            {t('weight.promptBody')}
          </Text>
        </View>

        <View
          style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
        >
          <TextField
            accessibilityLabel={t('weight.valueLabel')}
            label={t('weight.valueLabel')}
            value={value}
            onChangeText={(nextValue) => {
              setValue(nextValue);
              setError(undefined);
            }}
            error={error}
            keyboardType="decimal-pad"
            placeholder={unit === 'kg' ? '82.0' : '180.8'}
          />
          <SegmentedToggle
            value={unit}
            onChange={handleUnitChange}
            options={[
              { label: t('weight.kg'), value: 'kg' },
              { label: t('weight.lb'), value: 'lb' },
            ]}
          />
        </View>

        <PrimaryButton
          accessibilityLabel={t('weight.saveWeighIn')}
          label={t('weight.saveWeighIn')}
          onPress={() => void handleSave()}
          isLoading={isSaving}
        />
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingTop: spacing.md,
    paddingBottom: spacing.xxl,
    gap: spacing.md,
  },
  hero: {
    gap: spacing.xs,
  },
  title: {
    fontSize: 30,
    fontWeight: '800',
  },
  subtitle: {
    fontSize: 15,
    lineHeight: 22,
  },
  card: {
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.md,
  },
});
