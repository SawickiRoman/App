import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Screen } from '../../components/Screen';
import { useTranslation } from '../../i18n';
import { useTheme } from '../../theme';
import { radius, spacing } from '../../theme/tokens';

function TermsCard({ title, body }: { title: string; body: string }) {
  const { colors } = useTheme();

  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>{title}</Text>
      <Text style={[styles.cardBody, { color: colors.textSecondary }]}>{body}</Text>
    </View>
  );
}

export function TermsScreen() {
  const { colors } = useTheme();
  const { t } = useTranslation();

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.hero}>
          <Text style={[styles.title, { color: colors.textPrimary }]}>{t('more.terms')}</Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>{t('terms.intro')}</Text>
        </View>

        <TermsCard title={t('terms.dataTitle')} body={t('terms.dataBody')} />
        <TermsCard title={t('terms.nutritionTitle')} body={t('terms.nutritionBody')} />
        <TermsCard title={t('terms.remindersTitle')} body={t('terms.remindersBody')} />
        <TermsCard title={t('terms.privacyTitle')} body={t('terms.privacyBody')} />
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
    gap: spacing.sm,
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  cardBody: {
    fontSize: 14,
    lineHeight: 21,
  },
});
