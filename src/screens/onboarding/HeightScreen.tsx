import React from 'react';
import { KeyboardAvoidingView, Platform, View } from 'react-native';
import { type NativeStackScreenProps } from '@react-navigation/native-stack';
import { QuestionScreen } from '../../components/QuestionScreen';
import { SegmentedToggle } from '../../components/SegmentedToggle';
import { TextField } from '../../components/TextField';
import { useTranslation } from '../../i18n';
import type { OnboardingStackParamList } from '../../navigation/OnboardingStack';
import {
  canProceedFromStep,
  getAnsweredQuestionCount,
  getHeightCm,
  useOnboardingStore,
} from '../../store/onboardingStore';
import { cmToFtIn, ftInToCm } from '../../utils/units';
import { FieldHint, stepProgress, TOTAL_ONBOARDING_QUESTIONS } from './shared';

type Props = NativeStackScreenProps<OnboardingStackParamList, 'Height'>;

export function HeightScreen({ navigation }: Props) {
  const { t } = useTranslation();
  const draft = useOnboardingStore((state) => state.draft);
  const setField = useOnboardingStore((state) => state.setField);
  const progress = Math.max(
    stepProgress(4),
    getAnsweredQuestionCount(draft) / TOTAL_ONBOARDING_QUESTIONS,
  );

  function changeUnit(nextUnit: 'cm' | 'ft-in') {
    if (nextUnit === draft.heightUnit) {
      return;
    }

    const currentHeightCm = getHeightCm(draft);

    if (currentHeightCm > 0) {
      if (nextUnit === 'cm') {
        setField('heightCm', String(Math.round(currentHeightCm)));
      } else {
        const converted = cmToFtIn(currentHeightCm);
        setField('heightFt', String(converted.feet));
        setField('heightIn', String(converted.inches));
      }
    }

    setField('heightUnit', nextUnit);
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={{ flex: 1 }}
    >
      <QuestionScreen
        title={t('onboarding.height')}
        subtitle={t('onboarding.heightSubtitle')}
        progress={progress}
        onBack={() => navigation.goBack()}
        onNext={() => navigation.navigate('GoalDirection')}
        nextDisabled={!canProceedFromStep(draft, 'height')}
      >
        <SegmentedToggle
          value={draft.heightUnit}
          onChange={changeUnit}
          options={[
            { label: t('common.cm'), value: 'cm' },
            { label: `${t('common.ft')}/${t('common.in')}`, value: 'ft-in' },
          ]}
        />
        {draft.heightUnit === 'cm' ? (
          <TextField
            label={t('onboarding.height')}
            value={draft.heightCm}
            onChangeText={(value) => setField('heightCm', value.replace(/[^0-9.]/g, ''))}
            keyboardType="decimal-pad"
            placeholder="175"
          />
        ) : (
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <TextField
                label={t('common.ft')}
                value={draft.heightFt}
                onChangeText={(value) => setField('heightFt', value.replace(/[^0-9]/g, ''))}
                keyboardType="number-pad"
                placeholder="5"
              />
            </View>
            <View style={{ flex: 1 }}>
              <TextField
                label={t('common.in')}
                value={draft.heightIn}
                onChangeText={(value) => setField('heightIn', value.replace(/[^0-9]/g, ''))}
                keyboardType="number-pad"
                placeholder="11"
              />
            </View>
          </View>
        )}
        <FieldHint>
          {draft.heightUnit === 'cm'
            ? t('onboarding.heightHintMetric')
            : t('onboarding.heightHintImperial', {
                cm: Math.round(
                  ftInToCm(Number(draft.heightFt || '0'), Number(draft.heightIn || '0')) || 0,
                ),
              })}
        </FieldHint>
      </QuestionScreen>
    </KeyboardAvoidingView>
  );
}
