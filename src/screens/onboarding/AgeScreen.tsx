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
import { stepProgress, TOTAL_ONBOARDING_QUESTIONS } from './shared';

type Props = NativeStackScreenProps<OnboardingStackParamList, 'Age'>;

export function AgeScreen({ navigation }: Props) {
  const { t } = useTranslation();
  const draft = useOnboardingStore((state) => state.draft);
  const setField = useOnboardingStore((state) => state.setField);
  const progress = Math.max(
    stepProgress(2),
    getAnsweredQuestionCount(draft) / TOTAL_ONBOARDING_QUESTIONS,
  );

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={{ flex: 1 }}
    >
      <QuestionScreen
        title={t('onboarding.age')}
        progress={progress}
        onBack={() => navigation.goBack()}
        onNext={() => navigation.navigate('Weight')}
        nextDisabled={!canProceedFromStep(draft, 'age')}
      >
        <TextField
          label={t('onboarding.age')}
          value={draft.age}
          onChangeText={(value) => setField('age', value.replace(/[^0-9]/g, ''))}
          keyboardType="number-pad"
          placeholder={t('onboarding.agePlaceholder')}
        />
      </QuestionScreen>
    </KeyboardAvoidingView>
  );
}
