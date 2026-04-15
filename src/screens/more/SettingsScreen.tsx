import React from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Screen } from '../../components/Screen';
import { SegmentedToggle } from '../../components/SegmentedToggle';
import { useTranslation } from '../../i18n';
import type { MoreStackParamList } from '../../navigation/MoreStack';
import { updateUserSettings } from '../../services/settings';
import { useAuthStore } from '../../store/authStore';
import { useTheme } from '../../theme';
import { radius, spacing } from '../../theme/tokens';
import type { UserSettingsDoc } from '../../types/firestore';

type Props = NativeStackScreenProps<MoreStackParamList, 'Settings'>;

type ThemePreference = UserSettingsDoc['theme'];
type WeekStart = UserSettingsDoc['weekStart'];

function SettingsLinkRow({
  title,
  body,
  onPress,
}: {
  title: string;
  body: string;
  onPress: () => void;
}) {
  const { colors } = useTheme();

  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={[styles.linkRow, { backgroundColor: colors.surface, borderColor: colors.border }]}
    >
      <View style={styles.linkCopy}>
        <Text style={[styles.linkTitle, { color: colors.textPrimary }]}>{title}</Text>
        <Text style={[styles.linkBody, { color: colors.textSecondary }]}>{body}</Text>
      </View>
      <Text style={[styles.linkMeta, { color: colors.primary }]}>{'>'}</Text>
    </Pressable>
  );
}

export function SettingsScreen({ navigation }: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const user = useAuthStore((state) => state.user);
  const settings = useAuthStore((state) => state.settings);
  const setSettings = useAuthStore((state) => state.setSettings);
  const [isSaving, setIsSaving] = React.useState(false);

  const persist = async (update: Partial<Pick<UserSettingsDoc, 'theme' | 'weekStart'>>) => {
    if (!user?.uid) {
      return;
    }

    try {
      setIsSaving(true);
      const nextSettings = await updateUserSettings(user.uid, update);
      setSettings(nextSettings);
    } catch {
      Alert.alert(t('errors.generic'));
    } finally {
      setIsSaving(false);
    }
  };

  const themeValue = settings?.theme ?? 'system';
  const weekStartValue = settings?.weekStart ?? 'sunday';

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.hero}>
          <Text style={[styles.title, { color: colors.textPrimary }]}>{t('more.settings')}</Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
            {t('settings.subtitle')}
          </Text>
        </View>

        <View
          style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
        >
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
            {t('more.theme')}
          </Text>
          <Text style={[styles.sectionBody, { color: colors.textSecondary }]}>
            {t('settings.themeBody')}
          </Text>
          <SegmentedToggle<ThemePreference>
            options={[
              { label: t('settings.themeSystem'), value: 'system' },
              { label: t('settings.themeLight'), value: 'light' },
              { label: t('settings.themeDark'), value: 'dark' },
            ]}
            value={themeValue}
            onChange={(value) => {
              void persist({ theme: value });
            }}
          />
        </View>

        <View
          style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
        >
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
            {t('more.weekStart')}
          </Text>
          <Text style={[styles.sectionBody, { color: colors.textSecondary }]}>
            {t('settings.weekStartBody')}
          </Text>
          <SegmentedToggle<WeekStart>
            options={[
              { label: t('settings.sunday'), value: 'sunday' },
              { label: t('settings.monday'), value: 'monday' },
            ]}
            value={weekStartValue}
            onChange={(value) => {
              void persist({ weekStart: value });
            }}
          />
        </View>

        <SettingsLinkRow
          title={t('more.language')}
          body={t('settings.languageBody')}
          onPress={() => navigation.navigate('Language')}
        />
        <SettingsLinkRow
          title={t('more.reminders')}
          body={t('settings.remindersBody')}
          onPress={() => navigation.navigate('ReminderSettings')}
        />

        {isSaving ? (
          <Text style={[styles.savingText, { color: colors.textSecondary }]}>
            {t('settings.saving')}
          </Text>
        ) : null}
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
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  sectionBody: {
    fontSize: 14,
    lineHeight: 20,
  },
  linkRow: {
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  linkCopy: {
    flex: 1,
    gap: spacing.xs,
  },
  linkTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  linkBody: {
    fontSize: 14,
    lineHeight: 20,
  },
  linkMeta: {
    fontSize: 13,
    fontWeight: '800',
  },
  savingText: {
    fontSize: 14,
    fontWeight: '600',
  },
});
