import React from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { format } from 'date-fns';
import { useTranslation } from '../../i18n';
import { PrimaryButton } from '../../components/PrimaryButton';
import { AppConfirmDialog } from '../../components/AppConfirmDialog';
import { Screen } from '../../components/Screen';
import {
  disconnectHealthConnect,
  getHealthConnectPermissionStatus,
  requestHealthConnectPermissions,
  type HealthConnectPermissionStatus,
} from '../../services/healthConnect';
import { subscribeToHealthSample } from '../../services/healthSamples';
import { syncHealthConnectWindow } from '../../services/healthSync';
import type { HealthSampleDoc } from '../../types/firestore';
import { useAuthStore } from '../../store/authStore';
import { useTheme } from '../../theme';
import { radius, spacing, typography } from '../../theme/tokens';

const EMPTY_SAMPLE: HealthSampleDoc = {
  date: '',
  steps: 0,
  activeKcal: 0,
  sleepMinutes: 0,
  weightKg: null,
  source: 'health_connect',
  syncedAt: '',
};

export function ConnectionsListScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const user = useAuthStore((state) => state.user);
  const [connectionStatus, setConnectionStatus] =
    React.useState<HealthConnectPermissionStatus>('notConnected');
  const [isChecking, setIsChecking] = React.useState(true);
  const [isSyncing, setIsSyncing] = React.useState(false);
  const [sample, setSample] = React.useState<HealthSampleDoc>(EMPTY_SAMPLE);
  const [error, setError] = React.useState<string | null>(null);
  const [pendingConfirmation, setPendingConfirmation] = React.useState<'disconnect' | null>(null);
  const dateKey = format(new Date(), 'yyyy-MM-dd');
  const isConnected = connectionStatus === 'connected';
  const isUnavailable = connectionStatus === 'unavailable' || connectionStatus === 'updateRequired';

  React.useEffect(() => {
    let mounted = true;

    getHealthConnectPermissionStatus()
      .then((state) => {
        if (!mounted) {
          return;
        }

        setConnectionStatus(state.status);
        setError(statusToMessage(state.status, t));
      })
      .catch((err: Error) => {
        if (mounted) {
          setError(err.message);
        }
      })
      .finally(() => {
        if (mounted) {
          setIsChecking(false);
        }
      });

    return () => {
      mounted = false;
    };
  }, [t]);

  React.useEffect(() => {
    if (!user?.uid) {
      setSample(EMPTY_SAMPLE);
      return;
    }

    return subscribeToHealthSample(
      user.uid,
      dateKey,
      (nextSample) => {
        setSample(nextSample ?? EMPTY_SAMPLE);
      },
      (err) => {
        setError(err.message);
      },
    );
  }, [dateKey, user?.uid]);

  async function handleConnect() {
    if (isUnavailable) {
      setError(statusToMessage(connectionStatus, t));
      return;
    }

    setIsSyncing(true);
    setError(null);

    try {
      const state = await requestHealthConnectPermissions();
      setConnectionStatus(state.status);

      if (state.status !== 'connected') {
        setError(statusToMessage(state.status, t));
        return;
      }

      await syncToday();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('connections.healthConnectSyncFailed'));
    } finally {
      setIsSyncing(false);
    }
  }

  async function handleSync() {
    if (!isConnected) {
      await handleConnect();
      return;
    }

    setIsSyncing(true);
    setError(null);

    try {
      await syncToday();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('connections.healthConnectSyncFailed'));
    } finally {
      setIsSyncing(false);
    }
  }

  async function syncToday() {
    if (!user?.uid) {
      throw new Error(t('connections.signInRequired'));
    }

    await syncHealthConnectWindow(user.uid, { force: true });
    setConnectionStatus('connected');
  }

  async function handleDisconnect() {
    await disconnectHealthConnect();
    setConnectionStatus('notConnected');
    setSample(EMPTY_SAMPLE);
    setError(null);
  }

  async function confirmDisconnect() {
    if (pendingConfirmation !== 'disconnect') {
      return;
    }

    try {
      await handleDisconnect();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('connections.healthConnectSyncFailed'));
    } finally {
      setPendingConfirmation(null);
    }
  }

  return (
    <Screen noPadding>
      <ScrollView
        contentContainerStyle={styles.content}
        style={{ backgroundColor: colors.background }}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <Text style={[styles.title, { color: colors.textPrimary }]}>
            {t('connections.title')}
          </Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
            {t('connections.healthConnectSubtitle')}
          </Text>
        </View>

        <View
          style={[styles.panel, { backgroundColor: colors.surface, borderColor: colors.border }]}
        >
          <View style={styles.panelHeader}>
            <View style={styles.providerMark}>
              <Text style={styles.providerMarkText}>HC</Text>
            </View>
            <View style={styles.providerCopy}>
              <Text style={[styles.providerTitle, { color: colors.textPrimary }]}>
                {t('connections.healthConnectTitle')}
              </Text>
              <Text
                style={[
                  styles.providerStatus,
                  { color: isConnected ? colors.success : colors.textSecondary },
                ]}
              >
                {isChecking
                  ? t('common.loading')
                  : isConnected
                    ? t('connections.connected')
                    : t('connections.notConnected')}
              </Text>
            </View>
          </View>

          <View style={styles.metricsGrid}>
            <MetricCard
              label={t('connections.steps')}
              value={sample.steps > 0 ? formatNumber(sample.steps) : '--'}
              detail={t('connections.today')}
            />
            <MetricCard
              label={t('connections.activeCalories')}
              value={sample.activeKcal > 0 ? `${formatNumber(sample.activeKcal)} kcal` : '--'}
              detail={t('connections.today')}
            />
            <MetricCard
              label={t('connections.sleep')}
              value={sample.sleepMinutes > 0 ? formatSleep(sample.sleepMinutes) : '--'}
              detail={t('connections.today')}
            />
            <MetricCard
              label={t('connections.weight')}
              value={sample.weightKg === null ? '--' : `${sample.weightKg.toFixed(1)} kg`}
              detail={t('connections.whenAvailable')}
            />
          </View>

          {error ? (
            <Text style={[styles.error, { color: colors.error }]}>{error}</Text>
          ) : (
            <Text style={[styles.privacy, { color: colors.textSecondary }]}>
              {t('connections.healthConnectPrivacy')}
            </Text>
          )}

          <View style={styles.actions}>
            {!isConnected ? (
              <PrimaryButton
                label={t('connections.connectHealthConnect')}
                isLoading={isSyncing}
                onPress={handleConnect}
              />
            ) : null}
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={t('connections.syncToday')}
              disabled={isSyncing || isChecking}
              onPress={handleSync}
              style={[
                styles.secondaryButton,
                { borderColor: colors.border, opacity: isSyncing || isChecking ? 0.6 : 1 },
              ]}
            >
              {isSyncing ? (
                <ActivityIndicator color={colors.textPrimary} />
              ) : (
                <Text style={[styles.secondaryButtonText, { color: colors.textPrimary }]}>
                  {t('connections.syncToday')}
                </Text>
              )}
            </TouchableOpacity>
            {isConnected ? (
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={t('connections.disconnect')}
                onPress={() => setPendingConfirmation('disconnect')}
                style={styles.textButton}
              >
                <Text style={[styles.textButtonText, { color: colors.error }]}>
                  {t('connections.disconnect')}
                </Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>
      </ScrollView>
      <AppConfirmDialog
        body={t('connections.disconnectBody')}
        cancelLabel={t('common.cancel')}
        onClose={() => setPendingConfirmation(null)}
        primaryAction={{
          label: t('connections.disconnect'),
          role: 'destructive',
          onPress: confirmDisconnect,
        }}
        title={t('connections.disconnect')}
        visible={pendingConfirmation === 'disconnect'}
      />
    </Screen>
  );
}

function statusToMessage(
  status: HealthConnectPermissionStatus,
  t: (key: string) => string,
): string | null {
  if (status === 'unavailable') {
    return t('connections.healthConnectUnavailable');
  }
  if (status === 'updateRequired') {
    return t('connections.healthConnectUpdateRequired');
  }
  if (status === 'permissionDenied') {
    return t('connections.healthConnectPermissionDenied');
  }

  return null;
}

function MetricCard({ label, value, detail }: { label: string; value: string; detail: string }) {
  const { colors } = useTheme();

  return (
    <View
      style={[
        styles.metricCard,
        { backgroundColor: colors.background, borderColor: colors.border },
      ]}
    >
      <Text style={[styles.metricLabel, { color: colors.textSecondary }]}>{label}</Text>
      <Text
        adjustsFontSizeToFit
        numberOfLines={1}
        style={[styles.metricValue, { color: colors.textPrimary }]}
      >
        {value}
      </Text>
      <Text numberOfLines={1} style={[styles.metricDetail, { color: colors.textSecondary }]}>
        {detail}
      </Text>
    </View>
  );
}

function formatNumber(value: number): string {
  return value.toLocaleString('en-US');
}

function formatSleep(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;

  if (hours === 0) {
    return `${remainingMinutes}m`;
  }

  return remainingMinutes === 0 ? `${hours}h` : `${hours}h ${remainingMinutes}m`;
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.xl,
    gap: spacing.md,
  },
  header: {
    gap: spacing.xs,
    paddingTop: spacing.sm,
  },
  title: {
    ...typography.title1,
  },
  subtitle: {
    ...typography.subhead,
  },
  panel: {
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.md,
  },
  panelHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  providerMark: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EAF5F0',
  },
  providerMarkText: {
    color: '#0F7B55',
    fontSize: 15,
    fontWeight: '800',
  },
  providerCopy: {
    flex: 1,
    minWidth: 0,
  },
  providerTitle: {
    ...typography.headline,
  },
  providerStatus: {
    ...typography.footnote,
    marginTop: 2,
  },
  metricsGrid: {
    gap: spacing.sm,
  },
  metricCard: {
    borderWidth: 1,
    borderRadius: radius.sm,
    padding: spacing.md,
    gap: spacing.xs,
  },
  metricLabel: {
    ...typography.label,
    letterSpacing: 0,
  },
  metricValue: {
    fontSize: 28,
    fontWeight: '700',
    letterSpacing: 0,
  },
  metricDetail: {
    ...typography.footnote,
  },
  privacy: {
    ...typography.footnote,
  },
  error: {
    ...typography.footnote,
    fontWeight: '600',
  },
  actions: {
    gap: spacing.sm,
  },
  secondaryButton: {
    height: 50,
    borderRadius: radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
  },
  secondaryButtonText: {
    fontSize: 16,
    fontWeight: '600',
  },
  textButton: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textButtonText: {
    fontSize: 16,
    fontWeight: '600',
  },
});
