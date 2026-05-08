import React from 'react';
import { Alert, Linking, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { PrimaryButton } from '../../components/PrimaryButton';
import { Screen } from '../../components/Screen';
import { TextField } from '../../components/TextField';
import { useTranslation } from '../../i18n';
import type { MoreStackParamList } from '../../navigation/MoreStack';
import { useTheme } from '../../theme';
import { radius, spacing } from '../../theme/tokens';

type Props = NativeStackScreenProps<MoreStackParamList, 'Feedback'>;

const FEEDBACK_EMAIL = 'gofit.supportemail@gmail.com';
const FEEDBACK_MAX_LENGTH = 500;

export function FeedbackScreen(_props: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const [feedback, setFeedback] = React.useState('');

  const trimmedFeedback = feedback.trim();
  const canSend = trimmedFeedback.length > 0;

  const handleChangeText = (value: string) => {
    setFeedback(value.slice(0, FEEDBACK_MAX_LENGTH));
  };

  const handleSend = async () => {
    if (!canSend) return;

    const subject = encodeURIComponent(t('feedback.emailSubject'));
    const body = encodeURIComponent(trimmedFeedback);

    try {
      await Linking.openURL(`mailto:${FEEDBACK_EMAIL}?subject=${subject}&body=${body}`);
    } catch {
      Alert.alert(t('errors.generic'));
    }
  };

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={[styles.card, { backgroundColor: colors.surface }]}>
          <Text style={[styles.body, { color: colors.textSecondary }]}>{t('feedback.body')}</Text>

          <TextField
            accessibilityLabel={t('feedback.messageLabel')}
            maxLength={FEEDBACK_MAX_LENGTH}
            multiline
            onChangeText={handleChangeText}
            placeholder={t('feedback.placeholder')}
            returnKeyType="default"
            style={styles.input}
            textAlignVertical="top"
            value={feedback}
          />

          <Text style={[styles.counter, { color: colors.textSecondary }]}>
            {t('feedback.counter', { count: feedback.length, max: FEEDBACK_MAX_LENGTH })}
          </Text>

          <PrimaryButton disabled={!canSend} label={t('feedback.send')} onPress={handleSend} />
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingBottom: spacing.xl,
  },
  card: {
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.md,
  },
  body: {
    fontSize: 15,
    lineHeight: 21,
  },
  input: {
    minHeight: 156,
  },
  counter: {
    fontSize: 13,
    fontWeight: '500',
    textAlign: 'right',
    marginTop: -spacing.sm,
  },
});
