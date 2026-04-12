import React from 'react';
import { KeyboardAvoidingView, Platform } from 'react-native';
import { type NativeStackScreenProps } from '@react-navigation/native-stack';
import { QuestionScreen } from '../../components/QuestionScreen';
import { TextField } from '../../components/TextField';
import { useTranslation } from '../../i18n';
import type { OnboardingStackParamList } from '../../navigation/OnboardingStack';
import {
  canProceedFromStep,
  getAnsweredQuestionCount,
  useOnboardingStore,
} from '../../store/onboardingStore';
import { FieldHint, stepProgress, TOTAL_ONBOARDING_QUESTIONS } from './shared';

type Props = NativeStackScreenProps<OnboardingStackParamList, 'Pace'>;

export function PaceScreen({ navigation }: Props) {
  const { t } = useTranslation();
  const draft = useOnboardingStore((state) => state.draft);
  const setField = useOnboardingStore((state) => state.setField);
  const progress = Math.max(
    stepProgress(6),
    getAnsweredQuestionCount(draft) / TOTAL_ONBOARDING_QUESTIONS,
  );

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={{ flex: 1 }}
    >
      <QuestionScreen
        title={t('onboarding.pace')}
        subtitle={t('onboarding.paceSubtitle')}
        progress={progress}
        onBack={() => navigation.goBack()}
        onNext={() => navigation.navigate('ActivityLevel')}
        nextDisabled={!canProceedFromStep(draft, 'pace')}
      >
        <TextField
          label={t('onboarding.paceUnit')}
          value={draft.pace}
          onChangeText={(value) => setField('pace', value.replace(/[^0-9.]/g, ''))}
          keyboardType="decimal-pad"
          placeholder="0.25"
        />
        <FieldHint>{t('onboarding.paceHint')}</FieldHint>
      </QuestionScreen>
    </KeyboardAvoidingView>
  );
}
