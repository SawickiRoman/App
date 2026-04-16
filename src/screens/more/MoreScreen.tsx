import React from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Screen } from '../../components/Screen';
import { useTranslation } from '../../i18n';
import type { MoreStackParamList } from '../../navigation/MoreStack';
import { signOutSession } from '../../services/auth';
import { useAuthStore } from '../../store/authStore';
import { useTheme } from '../../theme';
import { radius, spacing } from '../../theme/tokens';

type Props = NativeStackScreenProps<MoreStackParamList, 'MoreHome'>;

interface MoreRowProps {
  title: string;
  body: string;
  meta?: string;
  destructive?: boolean;
  onPress: () => void;
}

function MoreRow({ title, body, meta, destructive = false, onPress }: MoreRowProps) {
  const { colors } = useTheme();

  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={[styles.row, { backgroundColor: colors.surface, borderColor: colors.border }]}
    >
      <View style={styles.rowCopy}>
        <Text style={[styles.rowTitle, { color: destructive ? colors.error : colors.textPrimary }]}>
          {title}
        </Text>
        <Text style={[styles.rowBody, { color: colors.textSecondary }]}>{body}</Text>
      </View>
      <Text style={[styles.rowMeta, { color: destructive ? colors.error : colors.primary }]}>
        {meta ?? '>'}
      </Text>
    </Pressable>
  );
}

export function MoreScreen({ navigation }: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const profile = useAuthStore((state) => state.profile);
  const currentProfile = useAuthStore((state) => state.currentProfile);
  const settings = useAuthStore((state) => state.settings);
  const reminders = settings?.reminders;

  const handleLogout = () => {
    Alert.alert(t('more.logout'), t('more.logoutConfirm'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('more.logout'),
        style: 'destructive',
        onPress: () => {
          void signOutSession().catch(() => {
            Alert.alert(t('errors.generic'));
          });
        },
      },
    ]);
  };

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.hero}>
          <Text style={[styles.title, { color: colors.textPrimary }]}>{t('more.title')}</Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
            {t('more.subtitle')}
          </Text>
        </View>

        <View
          style={[
            styles.profileCard,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.profileLabel, { color: colors.textSecondary }]}>
            {t('more.account')}
          </Text>
          <Text style={[styles.profileTitle, { color: colors.textPrimary }]}>
            {profile?.nickname ?? t('app.name')}
          </Text>
          <Text style={[styles.profileBody, { color: colors.textSecondary }]}>
            {profile?.email ?? t('common.loading')}
          </Text>
        </View>

        <MoreRow
          title={t('more.goals')}
          body={t('more.goalsSummary', {
            calories: currentProfile?.goals.calories ?? 0,
            weightKg: currentProfile?.weightKg ?? 0,
          })}
          meta={`${currentProfile?.goals.waterMl ?? 0}${t('common.ml')}`}
          onPress={() => navigation.navigate('Goals')}
        />
        <MoreRow
          title={t('more.settings')}
          body={t('more.settingsSummary', {
            theme: t(`settings.theme${capitalize(settings?.theme ?? 'system')}`),
            weekStart: t(`settings.${settings?.weekStart ?? 'sunday'}`),
          })}
          onPress={() => navigation.navigate('Settings')}
        />
        <MoreRow
          title={t('more.reminders')}
          body={reminders?.enabled ? t('reminders.enabledBody') : t('reminders.disabledBody')}
          meta={
            reminders?.enabled
              ? t('reminders.reminderSummary', { minutes: reminders.intervalMinutes })
              : t('reminders.offSummary')
          }
          onPress={() => navigation.navigate('ReminderSettings')}
        />
        <MoreRow
          title={t('more.premadeDishes')}
          body={t('more.premadeSummary')}
          onPress={() => navigation.navigate('PremadeManage')}
        />
        <MoreRow
          title={t('more.terms')}
          body={t('more.termsSummary')}
          onPress={() => navigation.navigate('Terms')}
        />
        <MoreRow
          title={t('more.logout')}
          body={t('more.logoutBody')}
          destructive
          onPress={handleLogout}
        />
      </ScrollView>
    </Screen>
  );
}

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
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
  profileCard: {
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.xs,
  },
  profileLabel: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  profileTitle: {
    fontSize: 22,
    fontWeight: '800',
  },
  profileBody: {
    fontSize: 14,
    lineHeight: 20,
  },
  row: {
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  rowCopy: {
    flex: 1,
    gap: spacing.xs,
  },
  rowTitle: {
    fontSize: 20,
    fontWeight: '700',
  },
  rowBody: {
    fontSize: 14,
    lineHeight: 20,
  },
  rowMeta: {
    fontSize: 13,
    fontWeight: '800',
    textAlign: 'center',
  },
});
