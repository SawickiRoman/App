import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { type NativeStackScreenProps } from '@react-navigation/native-stack';
import { PrimaryButton } from '../../components/PrimaryButton';
import { Screen } from '../../components/Screen';
import { TextField } from '../../components/TextField';
import { useTranslation } from '../../i18n';
import type { AuthStackParamList } from '../../navigation/AuthStack';
import { sendPasswordReset } from '../../services/auth';
import { useTheme } from '../../theme';
import { spacing } from '../../theme/tokens';

type Props = NativeStackScreenProps<AuthStackParamList, 'ForgotPassword'>;

export function ForgotPasswordScreen({ navigation, route }: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation();

  const [email, setEmail] = useState(route.params?.email ?? '');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  async function handleReset() {
    if (!email.trim()) {
      return;
    }

    setError('');
    setSuccess('');
    setIsLoading(true);

    try {
      await sendPasswordReset(email.trim());
      setSuccess(t('auth.resetEmailSent', { email: email.trim() }));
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
          <Text style={[styles.title, { color: colors.textPrimary }]}>
            {t('auth.forgotPassword')}
          </Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
            {t('auth.forgotPasswordBody')}
          </Text>

          <View style={styles.form}>
            <TextField
              label={t('auth.email')}
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
              placeholder="you@example.com"
            />

            {error ? <Text style={[styles.error, { color: colors.error }]}>{error}</Text> : null}
            {success ? (
              <Text style={[styles.success, { color: colors.primary }]}>{success}</Text>
            ) : null}

            <PrimaryButton
              label={t('auth.sendReset')}
              onPress={handleReset}
              isLoading={isLoading}
              disabled={!email.trim()}
            />
          </View>

          <TouchableOpacity
            accessibilityRole="link"
            onPress={() => navigation.navigate('Login')}
            style={styles.link}
          >
            <Text style={{ color: colors.primary }}>{t('auth.backToLogin')}</Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingVertical: spacing.xxl,
  },
  title: {
    fontSize: 30,
    fontWeight: '700',
    marginBottom: spacing.sm,
  },
  subtitle: {
    fontSize: 16,
    marginBottom: spacing.xl,
  },
  form: {
    gap: spacing.sm,
  },
  error: {
    fontSize: 14,
  },
  success: {
    fontSize: 14,
  },
  link: {
    alignSelf: 'center',
    marginTop: spacing.xl,
    minHeight: 44,
    justifyContent: 'center',
  },
});
