import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import { type NativeStackScreenProps } from '@react-navigation/native-stack';
import type { User } from 'firebase/auth';
import { useTheme } from '../../theme';
import { spacing } from '../../theme/tokens';
import { useTranslation } from '../../i18n';
import { TextField } from '../../components/TextField';
import { PasswordField } from '../../components/PasswordField';
import { PrimaryButton } from '../../components/PrimaryButton';
import { SocialButton } from '../../components/SocialButton';
import { GoogleMark } from '../../components/GoogleMark';
import { Screen } from '../../components/Screen';
import {
  getUserProfile,
  requiresEmailVerification,
  resolveSessionUserForAccess,
  signInEmail,
} from '../../services/auth';
import {
  checkLoginAllowed,
  getLoginAttemptMessage,
  recordLoginFailure,
  recordLoginSuccess,
} from '../../services/authSecurity';
import {
  GOOGLE_SIGN_IN_CONFIGURATION_ERROR_CODE,
  isGoogleSignInConfigured,
  useGoogleSignIn,
} from '../../hooks/useGoogleSignIn';
import type { AuthStackParamList } from '../../navigation/AuthStack';

type Props = NativeStackScreenProps<AuthStackParamList, 'Login'>;

export function LoginScreen({ navigation }: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [isGoogleBlocked, setIsGoogleBlocked] = useState(false);
  const googleEnabled = isGoogleSignInConfigured();

  async function handleLogin() {
    if (!email.trim() || !password) {
      setError(t('auth.loginMissingFields'));
      return;
    }

    setError('');
    setIsLoading(true);
    const trimmedEmail = email.trim();
    try {
      const precheck = await checkLoginAllowed(trimmedEmail);
      const precheckMessage = getLoginAttemptMessage(precheck);

      if (!precheck.allowed || precheckMessage) {
        setError(precheckMessage ?? t('auth.loginTemporarilyBlocked'));
        return;
      }

      const nextUser = await signInEmail(trimmedEmail, password);
      await recordLoginSuccess(trimmedEmail);
      const resolvedUser = await resolveSessionUserForAccess(nextUser);

      if (requiresEmailVerification(resolvedUser)) {
        navigation.replace('VerifyEmailGate', { email: resolvedUser.email ?? trimmedEmail });
        return;
      }

      const existingProfile = await getUserProfile(resolvedUser.uid);

      if (!existingProfile) {
        navigation.replace('NicknamePrompt');
        return;
      }
    } catch (err: unknown) {
      try {
        const decision = await recordLoginFailure(trimmedEmail);
        setError(
          getLoginAttemptMessage(decision) ??
            (err instanceof Error ? err.message : t('auth.errorGeneric')),
        );
      } catch {
        setError(err instanceof Error ? err.message : t('auth.errorGeneric'));
      }
    } finally {
      setIsLoading(false);
    }
  }

  async function handleGoogleSuccess(nextUser: User) {
    setError('');
    try {
      const existingProfile = await getUserProfile(nextUser.uid);

      if (!existingProfile) {
        navigation.replace('NicknamePrompt');
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t('auth.errorGeneric'));
    }
  }

  return (
    <Screen>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.flex}
      >
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          <Text style={[styles.title, { color: colors.textPrimary }]}>{t('app.name')}</Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>{t('auth.login')}</Text>

          <View style={styles.form}>
            <TextField
              label={t('auth.email')}
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
              returnKeyType="next"
              placeholder="you@example.com"
            />
            <PasswordField
              label={t('auth.password')}
              value={password}
              onChangeText={setPassword}
              autoComplete="current-password"
              returnKeyType="done"
              onSubmitEditing={handleLogin}
              placeholder="••••••••"
            />

            {error ? (
              <Text style={[styles.errorText, { color: colors.error }]}>{error}</Text>
            ) : null}

            <TouchableOpacity
              onPress={() => navigation.navigate('ForgotPassword', { email: email.trim() })}
              style={styles.forgotLink}
              accessibilityRole="link"
            >
              <Text style={{ color: colors.primary }}>{t('auth.forgotPassword')}</Text>
            </TouchableOpacity>

            <PrimaryButton label={t('auth.login')} onPress={handleLogin} isLoading={isLoading} />

            <View style={styles.dividerRow}>
              <View style={[styles.divider, { backgroundColor: colors.border }]} />
              <Text style={[styles.dividerText, { color: colors.textSecondary }]}>
                {t('auth.or')}
              </Text>
              <View style={[styles.divider, { backgroundColor: colors.border }]} />
            </View>

            {googleEnabled ? (
              <GoogleLoginButton
                onSuccess={(nextUser) => void handleGoogleSuccess(nextUser)}
                onError={(message, isConfigurationError) => {
                  setError(message);
                  if (isConfigurationError) {
                    setIsGoogleBlocked(true);
                  }
                }}
                disabled={isGoogleBlocked}
              />
            ) : (
              <Text style={[styles.googleUnavailableText, { color: colors.textSecondary }]}>
                {t('auth.googleUnavailable')}
              </Text>
            )}
            {Platform.OS === 'ios' ? (
              <SocialButton
                label={t('auth.continueWithApple')}
                onPress={() => setError(t('auth.appleSoon'))}
              />
            ) : null}
          </View>

          <TouchableOpacity onPress={() => navigation.navigate('SignUp')} accessibilityRole="link">
            <Text style={[styles.switchText, { color: colors.textSecondary }]}>
              {t('auth.noAccount')}{' '}
              <Text style={{ color: colors.primary }}>{t('auth.signup')}</Text>
            </Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

function GoogleLoginButton({
  onSuccess,
  onError,
  disabled,
}: {
  onSuccess: (user: User) => void;
  onError: (message: string, isConfigurationError: boolean) => void;
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  const { promptAsync, isLoading, isReady } = useGoogleSignIn(onSuccess, (err) =>
    onError(getGoogleSignInMessage(err, t), isGoogleSignInConfigurationDisplayError(err)),
  );

  return (
    <SocialButton
      label={t('auth.continueWithGoogle')}
      icon={<GoogleMark />}
      onPress={() =>
        void promptAsync().catch((err: unknown) => {
          onError(getGoogleSignInMessage(err, t), isGoogleSignInConfigurationDisplayError(err));
        })
      }
      isLoading={isLoading}
      disabled={disabled || !isReady}
    />
  );
}

function isGoogleSignInConfigurationDisplayError(error: unknown): boolean {
  return (
    error instanceof Error &&
    (error.name === GOOGLE_SIGN_IN_CONFIGURATION_ERROR_CODE ||
      error.message === GOOGLE_SIGN_IN_CONFIGURATION_ERROR_CODE)
  );
}

function getGoogleSignInMessage(error: unknown, t: (key: string) => string): string {
  if (isGoogleSignInConfigurationDisplayError(error)) {
    return t('auth.googleConfigurationError');
  }

  return error instanceof Error ? error.message : t('auth.errorGeneric');
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: {
    flexGrow: 1,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xxl,
    paddingBottom: spacing.xl,
  },
  title: {
    fontSize: 36,
    fontWeight: '700',
    letterSpacing: -0.72,
    marginBottom: spacing.xs,
  },
  subtitle: {
    fontSize: 16,
    marginBottom: spacing.xl,
  },
  form: {
    flex: 1,
    gap: spacing.sm,
  },
  errorText: {
    fontSize: 14,
    marginBottom: spacing.sm,
  },
  forgotLink: {
    alignSelf: 'flex-end',
    marginTop: -spacing.sm,
    marginBottom: spacing.sm,
    minHeight: 44,
    justifyContent: 'center',
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: spacing.md,
    gap: spacing.sm,
  },
  divider: {
    flex: 1,
    height: 1,
  },
  dividerText: {
    fontSize: 12,
  },
  googleUnavailableText: {
    fontSize: 13,
    lineHeight: 20,
    textAlign: 'center',
    marginTop: -spacing.sm,
  },
  switchText: {
    textAlign: 'center',
    marginTop: spacing.lg,
    fontSize: 14,
  },
});
