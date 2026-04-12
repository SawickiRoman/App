import React from 'react';
import { KeyboardAvoidingView, Platform } from 'react-native';
import { type NativeStackScreenProps } from '@react-navigation/native-stack';
import { QuestionScreen } from '../../components/QuestionScreen';
import { SegmentedToggle } from '../../components/SegmentedToggle';
import { TextField } from '../../components/TextField';
import { useTranslation } from '../../i18n';
import type { OnboardingStackParamList } from '../../navigation/OnboardingStack';
import {
  canProceedFromStep,
  getAnsweredQuestionCount,
  useOnboardingStore,
} from '../../store/onboardingStore';
import { kgToLb, lbToKg } from '../../utils/units';
import { FieldHint, stepProgress, TOTAL_ONBOARDING_QUESTIONS } from './shared';

type Props = NativeStackScreenProps<OnboardingStackParamList, 'Weight'>;

export function WeightScreen({ navigation }: Props) {
  const { t } = useTranslation();
  const draft = useOnboardingStore((state) => state.draft);
  const setField = useOnboardingStore((state) => state.setField);
  const progress = Math.max(
    stepProgress(3),
    getAnsweredQuestionCount(draft) / TOTAL_ONBOARDING_QUESTIONS,
  );

  function changeUnit(nextUnit: 'kg' | 'lb') {
    if (nextUnit === draft.weightUnit) {
      return;
    }

    const current = Number(draft.weight);
    if (Number.isFinite(current) && current > 0) {
      const converted = nextUnit === 'kg' ? lbToKg(current) : kgToLb(current);
      setField('weight', converted.toFixed(1).replace(/\.0$/, ''));
    }
    setField('weightUnit', nextUnit);
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={{ flex: 1 }}
    >
      <QuestionScreen
        title={t('onboarding.weight')}
        subtitle={t('onboarding.weightSubtitle')}
        progress={progress}
        onBack={() => navigation.goBack()}
        onNext={() => navigation.navigate('Height')}
        nextDisabled={!canProceedFromStep(draft, 'weight')}
      >
        <SegmentedToggle
          value={draft.weightUnit}
          onChange={changeUnit}
          options={[
            { label: t('common.kg'), value: 'kg' },
            { label: t('common.lb'), value: 'lb' },
          ]}
        />
        <TextField
          label={t('onboarding.weight')}
          value={draft.weight}
          onChangeText={(value) => setField('weight', value.replace(/[^0-9.]/g, ''))}
          keyboardType="decimal-pad"
          placeholder={draft.weightUnit === 'kg' ? '75' : '165'}
        />
        <FieldHint>{t('onboarding.weightHint', { unit: draft.weightUnit })}</FieldHint>
      </QuestionScreen>
    </KeyboardAvoidingView>
  );
}
