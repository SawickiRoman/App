import React, { useState } from 'react';
import { useIsFocused } from '@react-navigation/native';
import { StyleSheet, Text, View } from 'react-native';
import { type NativeStackScreenProps } from '@react-navigation/native-stack';
import { PrimaryButton } from '../../components/PrimaryButton';
import { Screen } from '../../components/Screen';
import type { AuthStackParamList } from '../../navigation/AuthStack';
import {
  refreshCurrentUser,
  rememberVerifiedPasswordUserOnDevice,
  requiresEmailVerification,
  sendVerification,
  signOutSession,
} from '../../services/auth';
import { useAuthStore } from '../../store/authStore';
import { useTheme } from '../../theme';
import { spacing } from '../../theme/tokens';
import { useTranslation } from '../../i18n';
import { getNextVerificationPollDelayMs } from '../../utils/verificationBackoff';

type Props = NativeStackScreenProps<AuthStackParamList, 'VerifyEmailGate'>;

export function VerifyEmailGateScreen({ route }: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const isFocused = useIsFocused();
  const user = useAuthStore((state) => state.user);
  const setUser = useAuthStore((state) => state.setUser);

  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const isRefreshingRef = React.useRef(false);
  const pollDelayRef = React.useRef(0);

  async function handleRefresh(showPendingNotice = true) {
    if (isRefreshingRef.current) {
      return;
    }

    isRefreshingRef.current = true;
    setError('');
    if (showPendingNotice) {
      setNotice('');
    }
    setIsRefreshing(true);

    try {
      const nextUser = await refreshCurrentUser();

      if (!nextUser) {
        return;
      }

      await rememberVerifiedPasswordUserOnDevice(nextUser);
      setUser(nextUser);

      if (showPendingNotice && !nextUser.emailVerified) {
        setNotice(t('auth.verificationPending'));
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t('errors.generic'));
    } finally {
      isRefreshingRef.current = false;
      setIsRefreshing(false);
    }
  }

  async function handleResend() {
    if (!user) {
      return;
    }

    setError('');
    setNotice('');
    setIsResending(true);

    try {
      await sendVerification(user);
      setNotice(t('auth.verificationResent'));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t('errors.generic'));
    } finally {
      setIsResending(false);
    }
  }

  React.useEffect(() => {
    if (!isFocused || !user || !requiresEmailVerification(user)) {
      return;
    }

    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    let isCancelled = false;

    const scheduleNextPoll = () => {
      pollDelayRef.current = getNextVerificationPollDelayMs(pollDelayRef.current);
      timeoutId = setTimeout(() => {
        if (isCancelled) {
          return;
        }

        void handleRefresh(false).finally(() => {
          if (!isCancelled) {
            scheduleNextPoll();
          }
        });
      }, pollDelayRef.current);
    };

    scheduleNextPoll();

    return () => {
      isCancelled = true;
      pollDelayRef.current = 0;
      if (timeoutId) {
        clearTimeout(timeoutId);
      }
    };
  }, [isFocused, user, t]);

  React.useEffect(() => {
    if (!isFocused || !user || !requiresEmailVerification(user)) {
      return;
    }

    void handleRefresh(false);
  }, [isFocused, user?.uid]);

  return (
    <Screen>
      <View style={styles.container}>
        <Text style={[styles.title, { color: colors.textPrimary }]}>{t('auth.verifyEmail')}</Text>
        <Text style={[styles.body, { color: colors.textSecondary }]}>
          {t('auth.verifyEmailBody', { email: route.params.email })}
        </Text>

        {error ? <Text style={[styles.error, { color: colors.error }]}>{error}</Text> : null}
        {notice ? <Text style={[styles.notice, { color: colors.primary }]}>{notice}</Text> : null}

        <View style={styles.actions}>
          <PrimaryButton
            label={t('auth.checkVerification')}
            onPress={() => {
              void handleRefresh();
            }}
            isLoading={isRefreshing}
          />
          <PrimaryButton
            label={t('auth.resendEmail')}
            onPress={handleResend}
            isLoading={isResending}
          />
          <PrimaryButton label={t('auth.logout')} onPress={signOutSession} />
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    gap: spacing.lg,
  },
  title: {
    fontSize: 30,
    fontWeight: '700',
    textAlign: 'center',
  },
  body: {
    fontSize: 16,
    lineHeight: 24,
    textAlign: 'center',
  },
  error: {
    fontSize: 14,
    textAlign: 'center',
  },
  notice: {
    fontSize: 14,
    textAlign: 'center',
  },
  actions: {
    gap: spacing.md,
  },
});
