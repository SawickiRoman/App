import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Screen } from '../../components/Screen';
import { PrimaryButton } from '../../components/PrimaryButton';
import { useTranslation } from '../../i18n';
import type { MoreStackParamList } from '../../navigation/MoreStack';
import { signOutSession } from '../../services/auth';
import { useAuthStore } from '../../store/authStore';
import { useTheme } from '../../theme';
import { radius, spacing } from '../../theme/tokens';

type Props = NativeStackScreenProps<MoreStackParamList, 'MoreHome'>;

export function MoreScreen({ navigation }: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const settings = useAuthStore((state) => state.settings);
  const reminders = settings?.reminders;

  const reminderSummary = reminders?.enabled
    ? t('reminders.reminderSummary', { minutes: reminders.intervalMinutes })
    : t('reminders.offSummary');

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.hero}>
          <Text style={[styles.title, { color: colors.textPrimary }]}>{t('more.title')}</Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
            {t('reminders.moreSubtitle')}
          </Text>
        </View>

        <Pressable
          accessibilityRole="button"
          onPress={() => navigation.navigate('ReminderSettings')}
          style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
        >
          <View style={styles.cardCopy}>
            <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>
              {t('more.reminders')}
            </Text>
            <Text style={[styles.cardBody, { color: colors.textSecondary }]}>
              {reminders?.enabled ? t('reminders.enabledBody') : t('reminders.disabledBody')}
            </Text>
          </View>
          <Text style={[styles.cardMeta, { color: colors.primary }]}>{reminderSummary}</Text>
        </Pressable>

        {!reminders?.enabled ? (
          <View
            style={[
              styles.promptCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.promptTitle, { color: colors.textPrimary }]}>
              {t('reminders.setupTitle')}
            </Text>
            <Text style={[styles.promptBody, { color: colors.textSecondary }]}>
              {t('reminders.setupBody')}
            </Text>
            <PrimaryButton
              label={t('reminders.cta')}
              onPress={() => navigation.navigate('ReminderSettings')}
            />
          </View>
        ) : null}

        <PrimaryButton label={t('auth.logout')} onPress={signOutSession} />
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
  cardCopy: {
    gap: spacing.xs,
  },
  cardTitle: {
    fontSize: 20,
    fontWeight: '700',
  },
  cardBody: {
    fontSize: 14,
    lineHeight: 20,
  },
  cardMeta: {
    fontSize: 15,
    fontWeight: '700',
  },
  promptCard: {
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.md,
  },
  promptTitle: {
    fontSize: 20,
    fontWeight: '700',
  },
  promptBody: {
    fontSize: 14,
    lineHeight: 20,
  },
});
