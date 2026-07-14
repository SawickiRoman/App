import { BlurView } from 'expo-blur';
import React from 'react';
import { I18nManager, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useTranslation } from '../i18n';
import { pi } from '../theme/logical';
import { radius, spacing, typography } from '../theme/tokens';
import { useTheme } from '../theme';
import {
  ANNUAL_MONTHLY_EQUIVALENT_ILS,
  ANNUAL_SAVINGS_ILS,
  getRenewalDisclosureKey,
} from './subscriptionConfig';
import { useSubscription } from './SubscriptionProvider';
import type { SubscriptionPlanId } from './subscriptionGateway';

type LegalMode = 'terms' | 'privacy' | null;

const ERROR_COPY_KEYS = {
  'subscription.errorUnavailable': 'subscription.errorUnavailable',
  'subscription.errorPurchaseUnconfirmed': 'subscription.errorPurchaseUnconfirmed',
  'subscription.errorRestoreNotFound': 'subscription.errorRestoreNotFound',
  'subscription.errorGeneric': 'subscription.errorGeneric',
} as const;

export function SubscriptionPaywallModal() {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const subscription = useSubscription();
  const [selectedPlan, setSelectedPlan] = React.useState<SubscriptionPlanId>('annual');
  const [legalMode, setLegalMode] = React.useState<LegalMode>(null);
  const direction = i18n.dir(i18n.resolvedLanguage ?? i18n.language);
  const isRtl = direction === 'rtl' || I18nManager.isRTL;
  const selected = subscription.plans[selectedPlan];
  const isBusy = subscription.busyAction !== null;
  const purchaseDisabled =
    isBusy || subscription.status === 'checking' || !selected.availableForPurchase;
  const errorCopyKey =
    subscription.errorKey && subscription.errorKey in ERROR_COPY_KEYS
      ? ERROR_COPY_KEYS[subscription.errorKey as keyof typeof ERROR_COPY_KEYS]
      : null;

  const styles = React.useMemo(() => createStyles(theme.colors, isRtl), [isRtl, theme.colors]);

  const renderLegal = () => {
    const isTerms = legalMode === 'terms';
    const heading = isTerms ? t('subscription.terms') : t('subscription.privacy');
    const sections = isTerms
      ? [
          ['terms.intro'],
          ['terms.nutritionTitle', 'terms.nutritionBody'],
          ['terms.remindersTitle', 'terms.remindersBody'],
        ]
      : [['terms.privacyTitle', 'terms.privacyBody']];

    return (
      <View>
        <Text accessibilityRole="header" style={styles.title}>
          {heading}
        </Text>
        {sections.map(([titleKey, bodyKey]) => (
          <View key={titleKey} style={styles.legalSection}>
            {bodyKey ? <Text style={styles.legalTitle}>{t(titleKey)}</Text> : null}
            <Text style={styles.body}>{t(bodyKey ?? titleKey)}</Text>
          </View>
        ))}
        <TouchableOpacity
          accessibilityRole="button"
          onPress={() => setLegalMode(null)}
          style={[styles.primaryButton, styles.secondaryButton]}
        >
          <Text style={[styles.primaryButtonText, styles.secondaryButtonText]}>
            {t('subscription.legalBack')}
          </Text>
        </TouchableOpacity>
      </View>
    );
  };

  const renderPlan = (planId: SubscriptionPlanId) => {
    const plan = subscription.plans[planId];
    const checked = selectedPlan === planId;

    return (
      <TouchableOpacity
        key={planId}
        accessibilityRole="radio"
        accessibilityState={{ checked }}
        accessibilityLabel={`${t(`subscription.${planId}`)} ${plan.localizedPrice}`}
        onPress={() => setSelectedPlan(planId)}
        style={[styles.planOption, checked && styles.planOptionSelected]}
      >
        <View style={styles.radioOuter}>{checked ? <View style={styles.radioInner} /> : null}</View>
        <View style={styles.planText}>
          <View style={styles.planTitleRow}>
            <Text style={styles.planTitle}>{t(`subscription.${planId}`)}</Text>
            {planId === 'annual' ? (
              <Text style={styles.badge}>{t('subscription.bestValue')}</Text>
            ) : null}
          </View>
          <Text style={styles.planPrice}>{plan.localizedPrice}</Text>
          {planId === 'annual' ? (
            <Text style={styles.planMeta}>
              {t('subscription.annualEquivalent', {
                monthly: ANNUAL_MONTHLY_EQUIVALENT_ILS,
                savings: ANNUAL_SAVINGS_ILS,
              })}
            </Text>
          ) : null}
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View
      accessibilityLabel={t('subscription.modalAccessibilityLabel')}
      accessibilityViewIsModal
      style={styles.overlay}
    >
      <BlurView
        intensity={42}
        tint={theme.scheme === 'dark' ? 'dark' : 'light'}
        style={StyleSheet.absoluteFill}
      />
      <View style={styles.dimLayer} />
      <SafeAreaView style={styles.safeArea}>
        <ScrollView
          alwaysBounceVertical={false}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.card}>
            {legalMode ? (
              renderLegal()
            ) : (
              <>
                <Text style={styles.eyebrow}>{t('subscription.eyebrow')}</Text>
                <Text accessibilityRole="header" style={styles.title}>
                  {t('subscription.title')}
                </Text>
                <Text style={styles.body}>{t('subscription.subtitle')}</Text>

                <View accessibilityRole="radiogroup" style={styles.planGroup}>
                  {renderPlan('annual')}
                  {renderPlan('monthly')}
                </View>

                <Text style={styles.disclosure}>{t(getRenewalDisclosureKey(selectedPlan))}</Text>

                {subscription.status === 'unavailable' ? (
                  <Text style={styles.unavailable}>{t('subscription.unavailable')}</Text>
                ) : null}

                {errorCopyKey ? (
                  <Text accessibilityRole="alert" style={styles.errorText}>
                    {t(errorCopyKey)}
                  </Text>
                ) : null}

                {isBusy ? <Text style={styles.busyText}>{t('subscription.busy')}</Text> : null}

                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityState={{ disabled: purchaseDisabled }}
                  disabled={purchaseDisabled}
                  onPress={() => subscription.purchase(selectedPlan)}
                  style={[styles.primaryButton, purchaseDisabled && styles.buttonDisabled]}
                >
                  <Text style={styles.primaryButtonText}>{t('subscription.trialCta')}</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityState={{ disabled: isBusy }}
                  disabled={isBusy}
                  onPress={subscription.restore}
                  style={[styles.secondaryButton, isBusy && styles.buttonDisabled]}
                >
                  <Text style={styles.secondaryButtonText}>{t('subscription.restore')}</Text>
                </TouchableOpacity>

                {subscription.status === 'unavailable' || errorCopyKey ? (
                  <TouchableOpacity
                    accessibilityRole="button"
                    disabled={isBusy}
                    onPress={subscription.retry}
                    style={styles.textButton}
                  >
                    <Text style={styles.textButtonLabel}>{t('subscription.retry')}</Text>
                  </TouchableOpacity>
                ) : null}

                <View style={styles.legalRow}>
                  <TouchableOpacity
                    accessibilityRole="button"
                    onPress={() => setLegalMode('terms')}
                  >
                    <Text style={styles.legalLink}>{t('subscription.terms')}</Text>
                  </TouchableOpacity>
                  <Text style={styles.legalDivider}>/</Text>
                  <TouchableOpacity
                    accessibilityRole="button"
                    onPress={() => setLegalMode('privacy')}
                  >
                    <Text style={styles.legalLink}>{t('subscription.privacy')}</Text>
                  </TouchableOpacity>
                </View>

                {subscription.canUseDevelopmentBypass ? (
                  <TouchableOpacity
                    accessibilityRole="button"
                    onPress={subscription.bypassForDevelopment}
                    style={styles.developmentButton}
                  >
                    <Text style={styles.developmentText}>
                      {t('subscription.developmentBypass')}
                    </Text>
                  </TouchableOpacity>
                ) : null}
              </>
            )}
          </View>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

function createStyles(colors: ReturnType<typeof useTheme>['colors'], isRtl: boolean) {
  return StyleSheet.create({
    overlay: {
      ...StyleSheet.absoluteFillObject,
      zIndex: 100,
    },
    dimLayer: {
      ...StyleSheet.absoluteFillObject,
      backgroundColor: colors.background,
      opacity: 0.72,
    },
    safeArea: {
      flex: 1,
    },
    scrollContent: {
      flexGrow: 1,
      justifyContent: 'center',
      ...pi(spacing.md),
      paddingTop: spacing.lg,
      paddingBottom: spacing.lg,
    },
    card: {
      alignSelf: 'center',
      width: '100%',
      maxWidth: 460,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surfaceElevated,
      padding: spacing.lg,
      shadowColor: colors.background,
      shadowOpacity: 0.25,
      shadowRadius: 24,
      shadowOffset: { width: 0, height: 14 },
      elevation: 8,
    },
    eyebrow: {
      ...typography.label,
      color: colors.primary,
      textAlign: isRtl ? 'right' : 'left',
      marginBottom: spacing.sm,
    },
    title: {
      ...typography.title1,
      color: colors.textPrimary,
      textAlign: isRtl ? 'right' : 'left',
      marginBottom: spacing.sm,
    },
    body: {
      ...typography.body,
      color: colors.textSecondary,
      textAlign: isRtl ? 'right' : 'left',
      marginBottom: spacing.md,
    },
    planGroup: {
      gap: spacing.sm,
      marginTop: spacing.sm,
      marginBottom: spacing.md,
    },
    planOption: {
      minHeight: 78,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.md,
      padding: spacing.md,
      flexDirection: isRtl ? 'row-reverse' : 'row',
      alignItems: 'center',
      backgroundColor: colors.surface,
    },
    planOptionSelected: {
      borderColor: colors.primary,
    },
    radioOuter: {
      width: 22,
      height: 22,
      borderRadius: 11,
      borderWidth: 2,
      borderColor: colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    radioInner: {
      width: 10,
      height: 10,
      borderRadius: 5,
      backgroundColor: colors.primary,
    },
    planText: {
      flex: 1,
      marginStart: isRtl ? 0 : spacing.md,
      marginEnd: isRtl ? spacing.md : 0,
    },
    planTitleRow: {
      flexDirection: isRtl ? 'row-reverse' : 'row',
      alignItems: 'center',
      gap: spacing.sm,
      flexWrap: 'wrap',
    },
    planTitle: {
      ...typography.headline,
      color: colors.textPrimary,
      textAlign: isRtl ? 'right' : 'left',
    },
    badge: {
      ...typography.caption,
      color: colors.surfaceElevated,
      backgroundColor: colors.success,
      borderRadius: radius.xs,
      overflow: 'hidden',
      paddingHorizontal: spacing.sm,
      paddingVertical: 3,
    },
    planPrice: {
      ...typography.subhead,
      color: colors.textPrimary,
      marginTop: spacing.xs,
      textAlign: isRtl ? 'right' : 'left',
    },
    planMeta: {
      ...typography.footnote,
      color: colors.textSecondary,
      marginTop: 2,
      textAlign: isRtl ? 'right' : 'left',
    },
    disclosure: {
      ...typography.footnote,
      color: colors.textSecondary,
      textAlign: isRtl ? 'right' : 'left',
      marginBottom: spacing.md,
    },
    unavailable: {
      ...typography.footnote,
      color: colors.textSecondary,
      textAlign: isRtl ? 'right' : 'left',
      marginBottom: spacing.sm,
    },
    errorText: {
      ...typography.subhead,
      color: colors.error,
      textAlign: isRtl ? 'right' : 'left',
      marginBottom: spacing.sm,
    },
    busyText: {
      ...typography.footnote,
      color: colors.textSecondary,
      textAlign: 'center',
      marginBottom: spacing.sm,
    },
    primaryButton: {
      minHeight: 52,
      borderRadius: radius.md,
      backgroundColor: colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: spacing.md,
      marginTop: spacing.sm,
    },
    primaryButtonText: {
      ...typography.headline,
      color: '#FFFFFF',
      textAlign: 'center',
    },
    secondaryButton: {
      minHeight: 48,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: spacing.md,
      marginTop: spacing.sm,
      backgroundColor: colors.surface,
    },
    secondaryButtonText: {
      ...typography.headline,
      color: colors.textPrimary,
      textAlign: 'center',
    },
    buttonDisabled: {
      opacity: 0.45,
    },
    textButton: {
      alignSelf: 'center',
      padding: spacing.sm,
      marginTop: spacing.xs,
    },
    textButtonLabel: {
      ...typography.subhead,
      color: colors.primary,
    },
    legalRow: {
      flexDirection: isRtl ? 'row-reverse' : 'row',
      justifyContent: 'center',
      alignItems: 'center',
      gap: spacing.sm,
      marginTop: spacing.md,
    },
    legalLink: {
      ...typography.subhead,
      color: colors.primary,
    },
    legalDivider: {
      ...typography.subhead,
      color: colors.textSecondary,
    },
    developmentButton: {
      alignItems: 'center',
      padding: spacing.sm,
      marginTop: spacing.sm,
    },
    developmentText: {
      ...typography.footnote,
      color: colors.textSecondary,
      textAlign: 'center',
    },
    legalSection: {
      marginBottom: spacing.md,
    },
    legalTitle: {
      ...typography.headline,
      color: colors.textPrimary,
      textAlign: isRtl ? 'right' : 'left',
      marginBottom: spacing.xs,
    },
  });
}
