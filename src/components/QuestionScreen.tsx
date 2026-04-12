import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Screen } from './Screen';
import { PrimaryButton } from './PrimaryButton';
import { ProgressBar } from './ProgressBar';
import { spacing } from '../theme/tokens';
import { useTheme } from '../theme';
import { useTranslation } from '../i18n';

interface QuestionScreenProps {
  title: string;
  subtitle?: string;
  progress: number;
  canGoBack?: boolean;
  onBack?: () => void;
  onNext: () => void;
  nextLabel?: string;
  nextDisabled?: boolean;
  children: React.ReactNode;
}

export function QuestionScreen({
  title,
  subtitle,
  progress,
  canGoBack = true,
  onBack,
  onNext,
  nextLabel,
  nextDisabled,
  children,
}: QuestionScreenProps) {
  const { colors } = useTheme();
  const { t } = useTranslation();

  return (
    <Screen>
      <View style={styles.container}>
        <View style={styles.header}>
          <View style={styles.headerRow}>
            {canGoBack ? (
              <TouchableOpacity
                accessibilityRole="button"
                onPress={onBack}
                style={styles.backButton}
              >
                <Text style={[styles.backLabel, { color: colors.textPrimary }]}>
                  {t('onboarding.back')}
                </Text>
              </TouchableOpacity>
            ) : (
              <View style={styles.backSpacer} />
            )}
            <Text style={[styles.progressLabel, { color: colors.textSecondary }]}>
              {t('onboarding.progress', { value: Math.round(progress * 100) })}
            </Text>
          </View>
          <ProgressBar progress={progress} />
        </View>

        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Text style={[styles.title, { color: colors.textPrimary }]}>{title}</Text>
          {subtitle ? (
            <Text style={[styles.subtitle, { color: colors.textSecondary }]}>{subtitle}</Text>
          ) : null}
          <View style={styles.body}>{children}</View>
        </ScrollView>

        <PrimaryButton
          label={nextLabel ?? t('onboarding.next')}
          onPress={onNext}
          disabled={nextDisabled}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingTop: spacing.md,
    paddingBottom: spacing.lg,
    gap: spacing.lg,
  },
  header: {
    gap: spacing.sm,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 28,
  },
  backButton: {
    minHeight: 44,
    justifyContent: 'center',
  },
  backSpacer: {
    width: 60,
  },
  backLabel: {
    fontSize: 14,
    fontWeight: '600',
  },
  progressLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  content: {
    flexGrow: 1,
    gap: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
  },
  title: {
    fontSize: 30,
    fontWeight: '700',
    lineHeight: 36,
  },
  subtitle: {
    fontSize: 16,
    lineHeight: 24,
  },
  body: {
    gap: spacing.md,
  },
});
