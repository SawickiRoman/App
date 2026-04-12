import React from 'react';
import { type NativeStackScreenProps } from '@react-navigation/native-stack';
import { ChoiceCard } from '../../components/ChoiceCard';
import { QuestionScreen } from '../../components/QuestionScreen';
import { useTranslation } from '../../i18n';
import type { OnboardingStackParamList } from '../../navigation/OnboardingStack';
import { getAnsweredQuestionCount, useOnboardingStore } from '../../store/onboardingStore';
import { stepProgress, TOTAL_ONBOARDING_QUESTIONS } from './shared';

type Props = NativeStackScreenProps<OnboardingStackParamList, 'ActivityLevel'>;

export function ActivityLevelScreen({ navigation }: Props) {
  const { t } = useTranslation();
  const draft = useOnboardingStore((state) => state.draft);
  const setField = useOnboardingStore((state) => state.setField);
  const progress = Math.max(
    stepProgress(7),
    getAnsweredQuestionCount(draft) / TOTAL_ONBOARDING_QUESTIONS,
  );

  return (
    <QuestionScreen
      title={t('onboarding.activityLevel')}
      subtitle={t('onboarding.activitySubtitle')}
      progress={progress}
      onBack={() =>
        navigation.navigate(draft.goalDirection === 'maintain' ? 'GoalDirection' : 'Pace')
      }
      onNext={() => navigation.navigate('ResultsPreview')}
      nextDisabled={!draft.activityLevel}
      nextLabel={t('onboarding.finish')}
    >
      <ChoiceCard
        title={t('onboarding.sedentary')}
        description={t('onboarding.sedentaryDesc')}
        selected={draft.activityLevel === 'sedentary'}
        onPress={() => setField('activityLevel', 'sedentary')}
      />
      <ChoiceCard
        title={t('onboarding.light')}
        description={t('onboarding.lightDesc')}
        selected={draft.activityLevel === 'light'}
        onPress={() => setField('activityLevel', 'light')}
      />
      <ChoiceCard
        title={t('onboarding.moderate')}
        description={t('onboarding.moderateDesc')}
        selected={draft.activityLevel === 'moderate'}
        onPress={() => setField('activityLevel', 'moderate')}
      />
      <ChoiceCard
        title={t('onboarding.very')}
        description={t('onboarding.veryDesc')}
        selected={draft.activityLevel === 'very'}
        onPress={() => setField('activityLevel', 'very')}
      />
    </QuestionScreen>
  );
}
