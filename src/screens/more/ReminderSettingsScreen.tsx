import React from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { Screen } from '../../components/Screen';
import { PrimaryButton } from '../../components/PrimaryButton';
import { TextField } from '../../components/TextField';
import { useTranslation } from '../../i18n';
import {
  requestReminderPermissionAsync,
  syncWaterReminderScheduleAsync,
} from '../../services/notifications';
import { updateUserSettings } from '../../services/settings';
import { useAuthStore } from '../../store/authStore';
import { useTheme } from '../../theme';
import { radius, spacing } from '../../theme/tokens';
import { isValidReminderTime } from '../../utils/reminders';

const INTERVAL_OPTIONS = [30, 60, 120, 180] as const;

export function ReminderSettingsScreen() {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const user = useAuthStore((state) => state.user);
  const settings = useAuthStore((state) => state.settings);
  const setSettings = useAuthStore((state) => state.setSettings);
  const [enabled, setEnabled] = React.useState(settings?.reminders.enabled ?? false);
  const [intervalMinutes, setIntervalMinutes] = React.useState(
    settings?.reminders.intervalMinutes ?? 120,
  );
  const [quietStart, setQuietStart] = React.useState(
    settings?.reminders.quietHours.start ?? '22:00',
  );
  const [quietEnd, setQuietEnd] = React.useState(settings?.reminders.quietHours.end ?? '07:00');
  const [isSaving, setIsSaving] = React.useState(false);
  const [startError, setStartError] = React.useState<string | undefined>();
  const [endError, setEndError] = React.useState<string | undefined>();

  const handleSave = async () => {
    const nextStartError = isValidReminderTime(quietStart) ? undefined : t('reminders.invalidTime');
    const nextEndError = isValidReminderTime(quietEnd) ? undefined : t('reminders.invalidTime');

    setStartError(nextStartError);
    setEndError(nextEndError);

    if (nextStartError || nextEndError || !user?.uid) {
      return;
    }

    setIsSaving(true);

    try {
      if (enabled) {
        const granted = await requestReminderPermissionAsync();

        if (!granted) {
          Alert.alert(t('more.reminders'), t('reminders.permissionDenied'));
          setIsSaving(false);
          return;
        }
      }

      const nextSettings = await updateUserSettings(user.uid, {
        reminders: {
          enabled,
          intervalMinutes,
          quietHours: {
            start: quietStart,
            end: quietEnd,
          },
        },
      });

      const scheduledCount = await syncWaterReminderScheduleAsync(nextSettings.reminders);
      setSettings(nextSettings);

      Alert.alert(
        t('more.reminders'),
        enabled
          ? t('reminders.savedEnabled', { count: scheduledCount })
          : t('reminders.savedDisabled'),
      );
    } finally {
      setIsSaving(false);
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

        <View
          style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
        >
          <View style={styles.row}>
            <View style={styles.rowCopy}>
              <Text style={[styles.rowTitle, { color: colors.textPrimary }]}>
                {t('reminders.enable')}
              </Text>
              <Text style={[styles.rowBody, { color: colors.textSecondary }]}>
                {t('reminders.enableBody')}
              </Text>
            </View>
            <Switch
              value={enabled}
              onValueChange={setEnabled}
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
                  onPress={() => setIntervalMinutes(option)}
                  style={[
                    styles.option,
                    {
                      backgroundColor: selected ? colors.primary : colors.background,
                      borderColor: selected ? colors.primary : colors.border,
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
            onChangeText={setQuietStart}
            error={startError}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="numbers-and-punctuation"
            maxLength={5}
            placeholder="22:00"
          />
          <TextField
            label={t('reminders.quietEnd')}
            value={quietEnd}
            onChangeText={setQuietEnd}
            error={endError}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="numbers-and-punctuation"
            maxLength={5}
            placeholder="07:00"
          />
        </View>

        <PrimaryButton
          label={t('auth.save')}
          onPress={() => void handleSave()}
          isLoading={isSaving}
        />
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
