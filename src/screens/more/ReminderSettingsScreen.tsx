import React from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { AppNotice } from '../../components/AppNotice';
import { Screen } from '../../components/Screen';
import { TextField } from '../../components/TextField';
import { useTranslation } from '../../i18n';
import {
  cancelWaterRemindersAsync,
  requestReminderPermissionAsync,
  syncWaterReminderScheduleAsync,
  type WaterReminderScheduleResult,
} from '../../services/notifications';
import {
  openBatterySettingsAsync,
  openExactAlarmSettingsAsync,
  ReminderSchedulingBlockedError,
} from '../../services/reminderReliability';
import {
  buildDefaultLocalReminderSettings,
  getLocalReminderSettings,
  updateLocalWaterReminderSettings,
  updateLocalWeightReminderSettings,
  type LocalWaterReminderSettings,
} from '../../services/localReminderSettings';
import {
  cancelWeightReminderAsync,
  getWeightReminderWeekday,
  scheduleWeeklyWeightReminderAsync,
} from '../../services/weightReminders';
import { useAuthStore } from '../../store/authStore';
import { useTheme } from '../../theme';
import { radius, spacing } from '../../theme/tokens';
import { isValidReminderTime } from '../../utils/reminders';

const INTERVAL_OPTIONS = [30, 60, 120, 180] as const;
type NoticeState = {
  title?: string;
  message: string;
  tone?: 'info' | 'success' | 'error';
  actionLabel?: string;
  onAction?: () => void;
};

export function ReminderSettingsScreen() {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const user = useAuthStore((state) => state.user);
  const settings = useAuthStore((state) => state.settings);
  const defaults = React.useMemo(() => buildDefaultLocalReminderSettings(), []);
  const [enabled, setEnabled] = React.useState(defaults.water.enabled);
  const [intervalMinutes, setIntervalMinutes] = React.useState(defaults.water.intervalMinutes);
  const [quietStart, setQuietStart] = React.useState(defaults.water.quietHours.start);
  const [quietEnd, setQuietEnd] = React.useState(defaults.water.quietHours.end);
  const [isSavingWaterReminder, setIsSavingWaterReminder] = React.useState(false);
  const [isWeightReminderEnabled, setIsWeightReminderEnabled] = React.useState(
    defaults.weight.enabled,
  );
  const [isSavingWeightReminder, setIsSavingWeightReminder] = React.useState(false);
  const [startError, setStartError] = React.useState<string | undefined>();
  const [endError, setEndError] = React.useState<string | undefined>();
  const [notice, setNotice] = React.useState<NoticeState | null>(null);
  const waterDraftRef = React.useRef({
    quietStart: defaults.water.quietHours.start,
    quietEnd: defaults.water.quietHours.end,
  });
  const weekStart = settings?.weekStart ?? 'monday';
  const weekStartLabel = t(`settings.${weekStart}`);
  const uid = user?.uid;
  const visibleStartError =
    startError ?? (isValidReminderTime(quietStart) ? undefined : t('reminders.invalidTime'));
  const visibleEndError =
    endError ?? (isValidReminderTime(quietEnd) ? undefined : t('reminders.invalidTime'));

  React.useEffect(() => {
    if (!uid) {
      return;
    }

    let isActive = true;

    void getLocalReminderSettings(uid).then((localSettings) => {
      if (!isActive) {
        return;
      }

      setEnabled(localSettings.water.enabled);
      setIntervalMinutes(localSettings.water.intervalMinutes);
      setQuietStart(localSettings.water.quietHours.start);
      setQuietEnd(localSettings.water.quietHours.end);
      waterDraftRef.current = {
        quietStart: localSettings.water.quietHours.start,
        quietEnd: localSettings.water.quietHours.end,
      };
      setIsWeightReminderEnabled(localSettings.weight.enabled);
    });

    return () => {
      isActive = false;
    };
  }, [uid]);

  const validateWaterTimes = React.useCallback(
    (nextQuietStart: string, nextQuietEnd: string) => {
      const nextStartError = isValidReminderTime(nextQuietStart)
        ? undefined
        : t('reminders.invalidTime');
      const nextEndError = isValidReminderTime(nextQuietEnd)
        ? undefined
        : t('reminders.invalidTime');

      setStartError(nextStartError);
      setEndError(nextEndError);

      return !nextStartError && !nextEndError;
    },
    [t],
  );

  const handleQuietStartChange = React.useCallback(
    (value: string) => {
      waterDraftRef.current = { ...waterDraftRef.current, quietStart: value };
      setQuietStart(value);
      setStartError(isValidReminderTime(value) ? undefined : t('reminders.invalidTime'));
    },
    [t],
  );

  const handleQuietEndChange = React.useCallback(
    (value: string) => {
      waterDraftRef.current = { ...waterDraftRef.current, quietEnd: value };
      setQuietEnd(value);
      setEndError(isValidReminderTime(value) ? undefined : t('reminders.invalidTime'));
    },
    [t],
  );

  const showWaterScheduledNotice = React.useCallback(
    (result: WaterReminderScheduleResult) => {
      setNotice({
        title: t('more.reminders'),
        message: t('reminders.savedEnabled', { count: result.scheduledCount }),
        tone: 'success',
      });

      if (result.reliabilityStatus?.warningReason === 'batteryOptimizationEnabled') {
        setNotice({
          title: t('more.reminders'),
          message: t('reminders.batteryOptimizationWarning'),
          tone: 'info',
          actionLabel: t('reminders.openBatterySettings'),
          onAction: () => {
            void openBatterySettingsAsync();
          },
        });
      }
    },
    [t],
  );

  const syncWaterIfEnabled = React.useCallback(
    async (water: LocalWaterReminderSettings) => {
      if (!water.enabled) {
        return;
      }

      const scheduledCount = await syncWaterReminderScheduleAsync(water);
      showWaterScheduledNotice(scheduledCount);
    },
    [showWaterScheduledNotice],
  );

  const showWaterSchedulingError = React.useCallback(
    (error: unknown) => {
      if (
        error instanceof ReminderSchedulingBlockedError &&
        error.code === 'missingExactAlarmPermission'
      ) {
        setNotice({
          title: t('more.reminders'),
          message: t('reminders.exactAlarmPermissionRequired'),
          tone: 'error',
          actionLabel: t('reminders.openAlarmSettings'),
          onAction: () => {
            void openExactAlarmSettingsAsync();
          },
        });
        return true;
      }

      if (
        error instanceof ReminderSchedulingBlockedError &&
        error.code === 'missingNotificationPermission'
      ) {
        setNotice({
          title: t('more.reminders'),
          message: t('reminders.permissionDenied'),
          tone: 'error',
        });
        return true;
      }

      return false;
    },
    [t],
  );

  const handleToggleWaterReminder = async (nextEnabled: boolean) => {
    if (isSavingWaterReminder || !uid) {
      return;
    }

    const draft = waterDraftRef.current;
    if (!validateWaterTimes(draft.quietStart, draft.quietEnd)) {
      return;
    }

    setIsSavingWaterReminder(true);

    try {
      if (!nextEnabled) {
        const nextSettings = await updateLocalWaterReminderSettings(uid, { enabled: false });
        await cancelWaterRemindersAsync();
        setEnabled(nextSettings.water.enabled);
        setNotice({
          title: t('more.reminders'),
          message: t('reminders.savedDisabled'),
          tone: 'success',
        });
        return;
      }

      const granted = await requestReminderPermissionAsync();
      if (!granted) {
        const nextSettings = await updateLocalWaterReminderSettings(uid, {
          enabled: false,
          intervalMinutes,
          quietHours: {
            start: draft.quietStart,
            end: draft.quietEnd,
          },
        });
        setEnabled(nextSettings.water.enabled);
        setNotice({
          title: t('more.reminders'),
          message: t('reminders.permissionDenied'),
          tone: 'error',
        });
        return;
      }

      const nextSettings = await updateLocalWaterReminderSettings(uid, {
        enabled: true,
        intervalMinutes,
        quietHours: {
          start: draft.quietStart,
          end: draft.quietEnd,
        },
      });
      await syncWaterIfEnabled(nextSettings.water);
      setEnabled(nextSettings.water.enabled);
    } catch (error) {
      const handled = showWaterSchedulingError(error);
      if (!handled) {
        setNotice({ message: t('errors.generic'), tone: 'error' });
      }
      const disabledSettings = await updateLocalWaterReminderSettings(uid, { enabled: false });
      setEnabled(disabledSettings.water.enabled);
    } finally {
      setIsSavingWaterReminder(false);
    }
  };

  const handleSelectInterval = async (nextIntervalMinutes: number) => {
    if (isSavingWaterReminder || !uid || intervalMinutes === nextIntervalMinutes) {
      return;
    }

    setIntervalMinutes(nextIntervalMinutes);
    setIsSavingWaterReminder(true);
    try {
      const nextSettings = await updateLocalWaterReminderSettings(uid, {
        intervalMinutes: nextIntervalMinutes,
      });
      await syncWaterIfEnabled(nextSettings.water);
    } catch (error) {
      if (!showWaterSchedulingError(error)) {
        setNotice({ message: t('errors.generic'), tone: 'error' });
      }
    } finally {
      setIsSavingWaterReminder(false);
    }
  };

  const handleCommitWaterTimes = async () => {
    if (isSavingWaterReminder || !uid) {
      return;
    }

    const draft = waterDraftRef.current;
    if (!validateWaterTimes(draft.quietStart, draft.quietEnd)) {
      return;
    }

    setIsSavingWaterReminder(true);
    try {
      const nextSettings = await updateLocalWaterReminderSettings(uid, {
        quietHours: {
          start: draft.quietStart,
          end: draft.quietEnd,
        },
      });
      await syncWaterIfEnabled(nextSettings.water);
    } catch (error) {
      if (!showWaterSchedulingError(error)) {
        setNotice({ message: t('errors.generic'), tone: 'error' });
      }
    } finally {
      setIsSavingWaterReminder(false);
    }
  };

  const handleToggleWeightReminder = async (nextEnabled: boolean) => {
    if (isSavingWeightReminder || !uid) {
      return;
    }

    setIsSavingWeightReminder(true);
    try {
      if (!nextEnabled) {
        await cancelWeightReminderAsync();
        await updateLocalWeightReminderSettings(uid, { enabled: false });
        setIsWeightReminderEnabled(false);
        setNotice({
          title: t('weight.weeklyReminderTitle'),
          message: t('weight.savedWeightReminderDisabled'),
          tone: 'success',
        });
        return;
      }

      const enabledWeightReminder = await scheduleWeeklyWeightReminderAsync(weekStart);
      if (!enabledWeightReminder) {
        await updateLocalWeightReminderSettings(uid, { enabled: false });
        setNotice({
          title: t('weight.weeklyReminderTitle'),
          message: t('weight.reminderPermissionDenied'),
          tone: 'error',
        });
        return;
      }

      await updateLocalWeightReminderSettings(uid, {
        enabled: true,
        weekday: getWeightReminderWeekday(weekStart),
        hour: 9,
        minute: 0,
      });
      setIsWeightReminderEnabled(true);
      setNotice({
        title: t('weight.weeklyReminderTitle'),
        message: t('weight.savedWeightReminderEnabled'),
        tone: 'success',
      });
    } catch {
      setNotice({ message: t('errors.generic'), tone: 'error' });
    } finally {
      setIsSavingWeightReminder(false);
    }
  };

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.hero}>
          <Text style={[styles.title, { color: colors.textPrimary }]}>
            {t('reminders.setupTitle')}
          </Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
            {t('reminders.setupBody')}
          </Text>
        </View>

        {notice ? (
          <AppNotice
            title={notice.title}
            message={notice.message}
            tone={notice.tone}
            actionLabel={notice.actionLabel}
            onAction={notice.onAction}
          />
        ) : null}

        <View
          style={[
            styles.card,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              opacity: isSavingWaterReminder ? 0.5 : 1,
            },
          ]}
        >
          <View style={styles.row}>
            <View style={styles.rowCopy}>
              <Text style={[styles.rowTitle, { color: colors.textPrimary }]}>
                {t('reminders.waterReminderTitle')}
              </Text>
              <Text style={[styles.rowBody, { color: colors.textSecondary }]}>
                {enabled ? t('reminders.enabledBody') : t('reminders.disabledBody')}
              </Text>
            </View>
            <Switch
              accessibilityLabel={t('reminders.waterReminderTitle')}
              disabled={isSavingWaterReminder}
              value={enabled}
              onValueChange={(nextEnabled) => void handleToggleWaterReminder(nextEnabled)}
              trackColor={{ true: colors.primary }}
            />
          </View>
        </View>

        <View
          style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
        >
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
            {t('reminders.frequency')}
          </Text>
          <View style={styles.options}>
            {INTERVAL_OPTIONS.map((option) => {
              const selected = intervalMinutes === option;
              return (
                <Pressable
                  key={option}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  disabled={isSavingWaterReminder}
                  onPress={() => void handleSelectInterval(option)}
                  style={[
                    styles.option,
                    {
                      backgroundColor: selected ? colors.primary : colors.background,
                      borderColor: selected ? colors.primary : colors.border,
                      opacity: isSavingWaterReminder ? 0.6 : 1,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.optionLabel,
                      { color: selected ? '#FFFFFF' : colors.textPrimary },
                    ]}
                  >
                    {t(`reminders.interval${option}`)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View
          style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
        >
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
            {t('reminders.quietHours')}
          </Text>
          <Text style={[styles.sectionBody, { color: colors.textSecondary }]}>
            {t('reminders.quietHoursBody')}
          </Text>
          <TextField
            label={t('reminders.quietStart')}
            value={quietStart}
            onBlur={() => void handleCommitWaterTimes()}
            onChangeText={handleQuietStartChange}
            error={visibleStartError}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="numbers-and-punctuation"
            maxLength={5}
            placeholder="22:00"
          />
          <TextField
            label={t('reminders.quietEnd')}
            value={quietEnd}
            onBlur={() => void handleCommitWaterTimes()}
            onChangeText={handleQuietEndChange}
            error={visibleEndError}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="numbers-and-punctuation"
            maxLength={5}
            placeholder="07:00"
          />
        </View>

        <View
          style={[
            styles.card,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              opacity: isSavingWeightReminder ? 0.5 : 1,
            },
          ]}
        >
          <View style={styles.row}>
            <View style={styles.rowCopy}>
              <Text style={[styles.rowTitle, { color: colors.textPrimary }]}>
                {t('weight.reminderTitle')}
              </Text>
              <Text style={[styles.rowBody, { color: colors.textSecondary }]}>
                {t('weight.weeklyReminderBody', { day: weekStartLabel })}
              </Text>
            </View>
            <Switch
              accessibilityLabel={t('weight.reminderTitle')}
              disabled={isSavingWeightReminder}
              value={isWeightReminderEnabled}
              onValueChange={(nextEnabled) => void handleToggleWeightReminder(nextEnabled)}
              trackColor={{ true: colors.primary }}
            />
          </View>
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingBottom: spacing.xxl,
    gap: spacing.md,
  },
  hero: {
    gap: spacing.xs,
  },
  title: {
    fontSize: 30,
    fontWeight: '800',
  },
  subtitle: {
    fontSize: 15,
    lineHeight: 22,
  },
  card: {
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.md,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  rowCopy: {
    flex: 1,
    gap: spacing.xs,
  },
  rowTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  rowBody: {
    fontSize: 14,
    lineHeight: 20,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  sectionBody: {
    fontSize: 14,
    lineHeight: 20,
  },
  options: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  option: {
    minWidth: 132,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  optionLabel: {
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'center',
  },
});
