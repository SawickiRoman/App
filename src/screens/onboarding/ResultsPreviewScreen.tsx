import React, { useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { type NativeStackScreenProps } from '@react-navigation/native-stack';
import { calculateDailyGoals } from '../../calc/engine';
import { QuestionScreen } from '../../components/QuestionScreen';
import { useTranslation } from '../../i18n';
import type { OnboardingStackParamList } from '../../navigation/OnboardingStack';
import { saveOnboardingProfile } from '../../services/profile';
import { useAuthStore } from '../../store/authStore';
import { getHeightCm, getWeightKg, useOnboardingStore } from '../../store/onboardingStore';
import { useTheme } from '../../theme';
import { spacing } from '../../theme/tokens';
import { MetricCard } from './shared';

type Props = NativeStackScreenProps<OnboardingStackParamList, 'ResultsPreview'>;

export function ResultsPreviewScreen({ navigation }: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const draft = useOnboardingStore((state) => state.draft);
  const reset = useOnboardingStore((state) => state.reset);
  const authUser = useAuthStore((state) => state.user);
  const accountProfile = useAuthStore((state) => state.profile);
  const setCompletedOnboarding = useAuthStore((state) => state.setCompletedOnboarding);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const saveInFlightRef = useRef(false);

  const weightKg = Number(getWeightKg(draft).toFixed(1));
  const heightCm = Math.round(getHeightCm(draft));
  const age = Number(draft.age);
  const paceKgPerWeek = Number(draft.pace);
  const isDraftComplete =
    Boolean(draft.sex && draft.goalDirection && draft.activityLevel) &&
    Number.isFinite(age) &&
    age > 0 &&
    Number.isFinite(weightKg) &&
    weightKg > 0 &&
    Number.isFinite(heightCm) &&
    heightCm > 0 &&
    (draft.goalDirection === 'maintain' || (Number.isFinite(paceKgPerWeek) && paceKgPerWeek > 0));
  const goals =
    isDraftComplete && draft.sex && draft.goalDirection && draft.activityLevel
      ? calculateDailyGoals({
          sex: draft.sex,
          age,
          weightKg,
          heightCm,
          goalDirection: draft.goalDirection,
          paceKgPerWeek: draft.goalDirection === 'maintain' ? 0 : paceKgPerWeek,
          activityLevel: draft.activityLevel,
        })
      : {
          calories: 0,
          proteinGrams: 0,
          fatGrams: 0,
          carbsGrams: 0,
          waterMl: 0,
        };

  async function handleFinish() {
    if (
      !authUser ||
      !accountProfile ||
      !isDraftComplete ||
      !draft.sex ||
      !draft.goalDirection ||
      !draft.activityLevel
    ) {
      return;
    }

    if (saveInFlightRef.current) {
      return;
    }

    saveInFlightRef.current = true;
    setError('');
    setIsSaving(true);

    try {
      const savedCurrentProfile = await saveOnboardingProfile(authUser.uid, {
        sex: draft.sex,
        age,
        weightKg,
        heightCm,
        goalDirection: draft.goalDirection,
        paceKgPerWeek: draft.goalDirection === 'maintain' ? 0 : paceKgPerWeek,
        activityLevel: draft.activityLevel,
        goals,
      });

      setCompletedOnboarding({ ...accountProfile, onboardingComplete: true }, savedCurrentProfile);
      reset();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t('errors.generic'));
    } finally {
      saveInFlightRef.current = false;
      setIsSaving(false);
    }
  }

  return (
    <QuestionScreen
      title={t('onboarding.results')}
      subtitle={t('onboarding.resultsSubtitle')}
      progress={1}
      onBack={() => navigation.goBack()}
      onNext={handleFinish}
      nextLabel={isSaving ? t('common.loading') : t('onboarding.confirmResults')}
      nextDisabled={isSaving || !isDraftComplete}
    >
      <MetricCard
        label={t('onboarding.calories')}
        value={`${goals.calories} ${t('common.kcal')}`}
      />
      <View style={styles.row}>
        <View style={styles.column}>
          <MetricCard
            label={t('onboarding.protein')}
            value={`${goals.proteinGrams}${t('common.g')}`}
          />
        </View>
        <View style={styles.column}>
          <MetricCard label={t('onboarding.fat')} value={`${goals.fatGrams}${t('common.g')}`} />
        </View>
      </View>
      <View style={styles.row}>
        <View style={styles.column}>
          <MetricCard label={t('onboarding.carbs')} value={`${goals.carbsGrams}${t('common.g')}`} />
        </View>
        <View style={styles.column}>
          <MetricCard label={t('onboarding.water')} value={`${goals.waterMl}${t('common.ml')}`} />
        </View>
      </View>
      <Text style={[styles.disclaimer, { color: colors.textSecondary }]}>
        {t('onboarding.resultsDisclaimer')}
      </Text>
      {error ? <Text style={[styles.error, { color: colors.error }]}>{error}</Text> : null}
    </QuestionScreen>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  column: {
    flex: 1,
  },
  disclaimer: {
    fontSize: 14,
    lineHeight: 20,
  },
  error: {
    fontSize: 14,
  },
});
