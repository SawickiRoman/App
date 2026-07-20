import React, { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text } from 'react-native';
import { type NativeStackScreenProps } from '@react-navigation/native-stack';
import { PrimaryButton } from '../../components/PrimaryButton';
import { Screen } from '../../components/Screen';
import { TextField } from '../../components/TextField';
import { useTranslation } from '../../i18n';
import type { AuthStackParamList } from '../../navigation/AuthStack';
import { createUserProfile } from '../../services/auth';
import { useAuthStore } from '../../store/authStore';
import { useTheme } from '../../theme';
import { spacing } from '../../theme/tokens';
import { deriveNicknameFromEmail } from '../../utils/nickname';

type Props = NativeStackScreenProps<AuthStackParamList, 'NicknamePrompt'>;

export function NicknamePromptScreen(_: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const user = useAuthStore((state) => state.user);
  const setProfile = useAuthStore((state) => state.setProfile);

  const [nickname, setNickname] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (user?.email) {
      setNickname((current) => current || deriveNicknameFromEmail(user.email ?? ''));
    }
  }, [user?.email]);

  async function handleSave() {
    if (!user?.uid || !user.email || !nickname.trim()) {
      return;
    }

    setError('');
    setIsLoading(true);

    try {
      const trimmedNickname = nickname.trim();

      await createUserProfile(user.uid, user.email, trimmedNickname);

      setProfile({
        uid: user.uid,
        email: user.email,
        nickname: trimmedNickname,
        createdAt: new Date().toISOString(),
        onboardingComplete: false,
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t('errors.generic'));
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <Screen>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.flex}
      >
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          <Text style={[styles.title, { color: colors.textPrimary }]}>{t('auth.nickname')}</Text>
          <Text style={[styles.body, { color: colors.textSecondary }]}>
            {t('auth.nicknameBody')}
          </Text>

          <TextField
            label={t('auth.nickname')}
            value={nickname}
            onChangeText={setNickname}
            autoCapitalize="none"
            autoCorrect={false}
            placeholder={t('auth.nicknamePlaceholder')}
          />

          {error ? <Text style={[styles.error, { color: colors.error }]}>{error}</Text> : null}

          <PrimaryButton
            label={t('auth.save')}
            onPress={handleSave}
            isLoading={isLoading}
            disabled={!nickname.trim()}
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  container: {
    flexGrow: 1,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xxl,
    paddingBottom: spacing.xl,
    gap: spacing.lg,
  },
  title: {
    fontSize: 30,
    fontWeight: '700',
  },
  body: {
    fontSize: 16,
    lineHeight: 24,
  },
  error: {
    fontSize: 14,
  },
});
