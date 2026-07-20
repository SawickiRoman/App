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
import { getUserProfile, signUpEmail, sendVerification } from '../../services/auth';
import {
  GOOGLE_SIGN_IN_CONFIGURATION_ERROR_CODE,
  isGoogleSignInConfigured,
  useGoogleSignIn,
} from '../../hooks/useGoogleSignIn';
import { deriveNicknameFromEmail } from '../../utils/nickname';
import { getPasswordStrengthScore, validatePasswordPolicy } from '../../utils/passwordPolicy';
import type { AuthStackParamList } from '../../navigation/AuthStack';

type Props = NativeStackScreenProps<AuthStackParamList, 'SignUp'>;

export function SignUpScreen({ navigation, route }: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation();

  const [email, setEmail] = useState(route.params?.email ?? '');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [isGoogleBlocked, setIsGoogleBlocked] = useState(false);
  const googleEnabled = isGoogleSignInConfigured();
  const passwordScore = getPasswordStrengthScore(password, [email]);
  const strengthPercent = password ? (passwordScore / 4) * 100 : 0;

  async function handleSignUp() {
    if (!email.trim() || !password) {
      setError(t('auth.signupMissingFields'));
      return;
    }

    setError('');
    setIsLoading(true);
    try {
      const passwordPolicy = await validatePasswordPolicy(password, email.trim(), {
        checkPwnedPassword: process.env.NODE_ENV !== 'test',
      });

      if (!passwordPolicy.isValid) {
        setError(t('auth.passwordPolicyFailed'));
        return;
      }

      const user = await signUpEmail(email.trim(), password);
      await sendVerification(user);
      navigation.navigate('VerifyEmailGate', { email: email.trim() });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t('auth.errorGeneric'));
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

  // Suppress unused var warning — used for auto-fill of nickname later
  void deriveNicknameFromEmail;

  return (
    <Screen>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.flex}
      >
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          <Text style={[styles.title, { color: colors.textPrimary }]}>{t('app.name')}</Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>{t('auth.signup')}</Text>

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
              autoComplete="new-password"
              returnKeyType="done"
              onSubmitEditing={handleSignUp}
              placeholder="••••••••"
            />
            <View
              style={[
                styles.passwordRequirements,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <Text style={[styles.passwordRequirementsTitle, { color: colors.textPrimary }]}>
                {t('auth.passwordRequirementsTitle')}
              </Text>
              <Text style={[styles.passwordRequirementsText, { color: colors.textSecondary }]}>
                {t('auth.passwordRequirementLength')}
              </Text>
              <Text style={[styles.passwordRequirementsText, { color: colors.textSecondary }]}>
                {t('auth.passwordRequirementComplexity')}
              </Text>
              <Text style={[styles.passwordRequirementsText, { color: colors.textSecondary }]}>
                {t('auth.passwordRequirementEmail')}
              </Text>
              <Text style={[styles.passwordRequirementsText, { color: colors.textSecondary }]}>
                {t('auth.passwordRequirementBreachCheck')}
              </Text>
            </View>
            {password ? (
              <View
                style={styles.strengthMeter}
                accessible
                accessibilityRole="progressbar"
                accessibilityLabel={t('auth.passwordStrength')}
                accessibilityValue={{ min: 0, max: 4, now: passwordScore }}
              >
                <View style={[styles.strengthTrack, { backgroundColor: colors.border }]}>
                  <View
                    style={[
                      styles.strengthFill,
                      {
                        width: `${strengthPercent}%`,
                        backgroundColor: passwordScore >= 3 ? colors.primary : colors.error,
                      },
                    ]}
                  />
                </View>
                <Text style={[styles.strengthText, { color: colors.textSecondary }]}>
                  {t('auth.passwordStrengthScore', { score: passwordScore })}
                </Text>
              </View>
            ) : null}

            {error ? (
              <Text style={[styles.errorText, { color: colors.error }]}>{error}</Text>
            ) : null}

            <PrimaryButton label={t('auth.signup')} onPress={handleSignUp} isLoading={isLoading} />

            <View style={styles.dividerRow}>
              <View style={[styles.divider, { backgroundColor: colors.border }]} />
              <Text style={[styles.dividerText, { color: colors.textSecondary }]}>
                {t('auth.or')}
              </Text>
              <View style={[styles.divider, { backgroundColor: colors.border }]} />
            </View>

            {googleEnabled ? (
              <GoogleSignupButton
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

          <TouchableOpacity onPress={() => navigation.navigate('Login')} accessibilityRole="link">
            <Text style={[styles.switchText, { color: colors.textSecondary }]}>
              {t('auth.hasAccount')}{' '}
              <Text style={{ color: colors.primary }}>{t('auth.login')}</Text>
            </Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

function GoogleSignupButton({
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
  passwordRequirements: {
    borderWidth: 1,
    borderRadius: 10,
    padding: spacing.md,
    gap: spacing.xs,
  },
  passwordRequirementsTitle: {
    fontSize: 14,
    fontWeight: '600',
  },
  passwordRequirementsText: {
    fontSize: 13,
    lineHeight: 19,
  },
  strengthMeter: {
    gap: 6,
  },
  strengthTrack: {
    height: 6,
    borderRadius: 3,
    overflow: 'hidden',
  },
  strengthFill: {
    height: '100%',
    borderRadius: 3,
  },
  strengthText: {
    fontSize: 12,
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
