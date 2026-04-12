import React from 'react';
import { type NativeStackScreenProps } from '@react-navigation/native-stack';
import { ChoiceCard } from '../../components/ChoiceCard';
import { QuestionScreen } from '../../components/QuestionScreen';
import { useTranslation } from '../../i18n';
import type { OnboardingStackParamList } from '../../navigation/OnboardingStack';
import { getAnsweredQuestionCount, useOnboardingStore } from '../../store/onboardingStore';
import { stepProgress, TOTAL_ONBOARDING_QUESTIONS } from './shared';

type Props = NativeStackScreenProps<OnboardingStackParamList, 'Sex'>;

export function SexScreen({ navigation }: Props) {
  const { t } = useTranslation();
  const draft = useOnboardingStore((state) => state.draft);
  const setField = useOnboardingStore((state) => state.setField);
  const progress = Math.max(
    stepProgress(1),
    getAnsweredQuestionCount(draft) / TOTAL_ONBOARDING_QUESTIONS,
  );

  return (
    <QuestionScreen
      title={t('onboarding.sex')}
      subtitle={t('onboarding.sexSubtitle')}
      progress={progress}
      canGoBack={false}
      onNext={() => navigation.navigate('Age')}
      nextDisabled={!draft.sex}
    >
      <ChoiceCard
        title={t('onboarding.male')}
        selected={draft.sex === 'male'}
        onPress={() => setField('sex', 'male')}
      />
      <ChoiceCard
        title={t('onboarding.female')}
        selected={draft.sex === 'female'}
        onPress={() => setField('sex', 'female')}
      />
    </QuestionScreen>
  );
}
