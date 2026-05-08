import React from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Screen } from '../../components/Screen';
import { useTranslation } from '../../i18n';
import { updateUserSettings } from '../../services/settings';
import { useAuthStore } from '../../store/authStore';
import { useTheme } from '../../theme';
import { radius, spacing } from '../../theme/tokens';
import type { UserSettingsDoc } from '../../types/firestore';

export function LanguageScreen() {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const user = useAuthStore((state) => state.user);
  const settings = useAuthStore((state) => state.settings);
  const setSettings = useAuthStore((state) => state.setSettings);
  const [isSaving, setIsSaving] = React.useState(false);
  const languageOptions: {
    value: UserSettingsDoc['language'];
    titleKey: 'settings.english' | 'settings.hebrew' | 'settings.russian';
  }[] = [
    { value: 'en', titleKey: 'settings.english' },
    { value: 'he', titleKey: 'settings.hebrew' },
    { value: 'ru', titleKey: 'settings.russian' },
  ];

  const saveLanguage = async (language: UserSettingsDoc['language']) => {
    if (!user?.uid) {
      return;
    }

    try {
      setIsSaving(true);
      const nextSettings = await updateUserSettings(user.uid, { language });
      setSettings(nextSettings);
    } catch {
      Alert.alert(t('errors.generic'));
    } finally {
      setIsSaving(false);
    }
  };

  const activeLanguage = settings?.language ?? 'en';
  const sortedLanguageOptions = [
    ...languageOptions.filter((language) => language.value === activeLanguage),
    ...languageOptions.filter((language) => language.value !== activeLanguage),
  ];

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.hero}>
          <Text style={[styles.title, { color: colors.textPrimary }]}>{t('more.language')}</Text>
        </View>

        {sortedLanguageOptions.map((language) => {
          const isActive = settings?.language === language.value;

          return (
            <Pressable
              key={language.value}
              accessibilityRole="button"
              disabled={isSaving}
              onPress={() => {
                void saveLanguage(language.value);
              }}
              style={[
                styles.option,
                {
                  backgroundColor: colors.surface,
                  borderColor: isActive ? colors.primary : colors.border,
                },
              ]}
            >
              <View style={styles.optionCopy}>
                <Text
                  ellipsizeMode="tail"
                  numberOfLines={1}
                  style={[styles.optionTitle, { color: colors.textPrimary }]}
                >
                  {t(language.titleKey)}
                </Text>
              </View>
            </Pressable>
          );
        })}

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
  savingText: {
    fontSize: 14,
    fontWeight: '600',
  },
});
