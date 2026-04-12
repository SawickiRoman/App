import React from 'react';
import { type NativeStackScreenProps } from '@react-navigation/native-stack';
import { ChoiceCard } from '../../components/ChoiceCard';
import { QuestionScreen } from '../../components/QuestionScreen';
import { useTranslation } from '../../i18n';
import type { OnboardingStackParamList } from '../../navigation/OnboardingStack';
import { getAnsweredQuestionCount, useOnboardingStore } from '../../store/onboardingStore';
import { stepProgress, TOTAL_ONBOARDING_QUESTIONS } from './shared';

type Props = NativeStackScreenProps<OnboardingStackParamList, 'GoalDirection'>;

export function GoalDirectionScreen({ navigation }: Props) {
  const { t } = useTranslation();
  const draft = useOnboardingStore((state) => state.draft);
  const setField = useOnboardingStore((state) => state.setField);
  const progress = Math.max(
    stepProgress(5),
    getAnsweredQuestionCount(draft) / TOTAL_ONBOARDING_QUESTIONS,
  );

  function handleNext() {
    if (draft.goalDirection === 'maintain') {
      navigation.navigate('ActivityLevel');
      return;
    }

    navigation.navigate('Pace');
  }

  return (
    <QuestionScreen
      title={t('onboarding.goalDirection')}
      subtitle={t('onboarding.goalSubtitle')}
      progress={progress}
      onBack={() => navigation.goBack()}
      onNext={handleNext}
      nextDisabled={!draft.goalDirection}
    >
      <ChoiceCard
        title={t('onboarding.lose')}
        selected={draft.goalDirection === 'lose'}
        onPress={() => setField('goalDirection', 'lose')}
      />
      <ChoiceCard
        title={t('onboarding.maintain')}
        selected={draft.goalDirection === 'maintain'}
        onPress={() => {
          setField('goalDirection', 'maintain');
          setField('pace', '');
        }}
      />
      <ChoiceCard
        title={t('onboarding.gain')}
        selected={draft.goalDirection === 'gain'}
        onPress={() => setField('goalDirection', 'gain')}
      />
    </QuestionScreen>
  );
}
