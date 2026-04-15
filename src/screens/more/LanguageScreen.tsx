import React from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Screen } from '../../components/Screen';
import { useTranslation } from '../../i18n';
import { updateUserSettings } from '../../services/settings';
import { useAuthStore } from '../../store/authStore';
import { useTheme } from '../../theme';
import { radius, spacing } from '../../theme/tokens';

export function LanguageScreen() {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const user = useAuthStore((state) => state.user);
  const settings = useAuthStore((state) => state.settings);
  const setSettings = useAuthStore((state) => state.setSettings);
  const [isSaving, setIsSaving] = React.useState(false);

  const saveLanguage = async () => {
    if (!user?.uid) {
      return;
    }

    try {
      setIsSaving(true);
      const nextSettings = await updateUserSettings(user.uid, { language: 'en' });
      setSettings(nextSettings);
    } catch {
      Alert.alert(t('errors.generic'));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.hero}>
          <Text style={[styles.title, { color: colors.textPrimary }]}>{t('more.language')}</Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
            {t('settings.languagePickerBody')}
          </Text>
        </View>

        <Pressable
          accessibilityRole="button"
          onPress={() => {
            void saveLanguage();
          }}
          style={[
            styles.option,
            {
              backgroundColor: colors.surface,
              borderColor: settings?.language === 'en' ? colors.primary : colors.border,
            },
          ]}
        >
          <View style={styles.optionCopy}>
            <Text style={[styles.optionTitle, { color: colors.textPrimary }]}>
              {t('settings.english')}
            </Text>
            <Text style={[styles.optionBody, { color: colors.textSecondary }]}>
              {t('settings.englishBody')}
            </Text>
          </View>
          <Text style={[styles.optionMeta, { color: colors.primary }]}>
            {settings?.language === 'en' ? t('settings.active') : t('common.done')}
          </Text>
        </Pressable>

        <View
          style={[
            styles.option,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              opacity: 0.6,
            },
          ]}
        >
          <View style={styles.optionCopy}>
            <Text style={[styles.optionTitle, { color: colors.textPrimary }]}>
              {t('settings.hebrew')}
            </Text>
            <Text style={[styles.optionBody, { color: colors.textSecondary }]}>
              {t('settings.hebrewBody')}
            </Text>
          </View>
          <Text style={[styles.optionMeta, { color: colors.textSecondary }]}>
            {t('settings.comingSoon')}
          </Text>
        </View>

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
  option: {
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  optionCopy: {
    flex: 1,
    gap: spacing.xs,
  },
  optionTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  optionBody: {
    fontSize: 14,
    lineHeight: 20,
  },
  optionMeta: {
    fontSize: 13,
    fontWeight: '800',
  },
  savingText: {
    fontSize: 14,
    fontWeight: '600',
  },
});
