import React from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from '../../i18n';
import { PrimaryButton } from '../../components/PrimaryButton';
import { Screen } from '../../components/Screen';
import {
  SUBSCRIPTION_PRODUCT_IDS,
  fetchSubscriptionProducts,
  listenForSubscriptionPurchases,
  restoreSubscriptions,
  startSubscriptionPurchase,
  type SubscriptionProductForPurchase,
} from '../../services/subscriptions';
import { useAuthStore } from '../../store/authStore';
import { useTheme } from '../../theme';
import { radius, spacing, typography } from '../../theme/tokens';
import type {
  SubscriptionEntitlement,
  SubscriptionEntitlementSource,
  SubscriptionEntitlementStatus,
  SubscriptionProductId,
} from '../../types/firestore';

type OfferProduct = Omit<SubscriptionProductForPurchase, 'subscriptionOffers'> & {
  displayName?: string | null;
  displayPrice?: string | null;
  title?: string | null;
  description?: string | null;
  subscriptionOffers?:
    | {
        offerTokenAndroid?: string | null;
        displayPrice?: string | null;
      }[]
    | null;
};

type ActionState = { tone: 'neutral' | 'success' | 'error'; message: string } | null;

const EMPTY_ENTITLEMENT: SubscriptionEntitlement = {
  status: 'free',
  source: 'none',
  productId: null,
  purchaseTokenHash: null,
  expiresAtMillis: null,
  expiresAt: null,
};

export function SubscriptionScreen() {
  const { colors } = useTheme();
  const { i18n, t } = useTranslation();
  const user = useAuthStore((state) => state.user);
  const entitlement = useAuthStore((state) => state.entitlement) ?? EMPTY_ENTITLEMENT;
  const setEntitlement = useAuthStore((state) => state.setEntitlement);
  const [products, setProducts] = React.useState<OfferProduct[]>([]);
  const [isLoadingProducts, setIsLoadingProducts] = React.useState(true);
  const [billingUnavailable, setBillingUnavailable] = React.useState(false);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [activeProductId, setActiveProductId] = React.useState<SubscriptionProductId | null>(null);
  const [isRestoring, setIsRestoring] = React.useState(false);
  const [actionState, setActionState] = React.useState<ActionState>(null);
  const language = i18n.resolvedLanguage ?? i18n.language;
  const isBillingBusy = activeProductId !== null || isRestoring;
  const isMountedRef = React.useRef(false);
  const billingBusyRef = React.useRef(false);
  const productRequestIdRef = React.useRef(0);
  const purchaseRequestIdRef = React.useRef(0);
  const restoreRequestIdRef = React.useRef(0);

  React.useEffect(() => {
    isMountedRef.current = true;

    return () => {
      isMountedRef.current = false;
      billingBusyRef.current = false;
      productRequestIdRef.current += 1;
      purchaseRequestIdRef.current += 1;
      restoreRequestIdRef.current += 1;
    };
  }, []);

  React.useEffect(() => {
    billingBusyRef.current = isBillingBusy;
  }, [isBillingBusy]);

  const loadProducts = React.useCallback(async () => {
    const requestId = productRequestIdRef.current + 1;
    productRequestIdRef.current = requestId;
    setIsLoadingProducts(true);
    setLoadError(null);
    setBillingUnavailable(false);

    try {
      const result = await fetchSubscriptionProducts();
      if (!isCurrentRequest(isMountedRef, productRequestIdRef, requestId)) {
        return;
      }

      if (!result.available) {
        setProducts([]);
        setBillingUnavailable(true);
        return;
      }

      setProducts(orderProducts(result.products as OfferProduct[]));
    } catch {
      if (!isCurrentRequest(isMountedRef, productRequestIdRef, requestId)) {
        return;
      }

      setProducts([]);
      setLoadError(t('subscriptionManagement.loadError'));
    } finally {
      if (isCurrentRequest(isMountedRef, productRequestIdRef, requestId)) {
        setIsLoadingProducts(false);
      }
    }
  }, [t]);

  React.useEffect(() => {
    void loadProducts();
  }, [loadProducts]);

  React.useEffect(() => {
    let isActive = true;
    const listener = listenForSubscriptionPurchases({
      onVerified: (nextEntitlement) => {
        if (!isActive || !isMountedRef.current) {
          return;
        }

        setEntitlement(nextEntitlement);
        setActionState({ tone: 'success', message: t('subscriptionManagement.verified') });
        setActiveProductId(null);
        billingBusyRef.current = false;
      },
      onPending: () => {
        if (!isActive || !isMountedRef.current) {
          return;
        }

        setActionState({ tone: 'neutral', message: t('subscriptionManagement.purchasePending') });
        setActiveProductId(null);
        billingBusyRef.current = false;
      },
      onError: () => {
        if (!isActive || !isMountedRef.current) {
          return;
        }

        setActionState({ tone: 'error', message: t('subscriptionManagement.verificationFailed') });
        setActiveProductId(null);
        billingBusyRef.current = false;
      },
    });

    if (!listener.available) {
      setBillingUnavailable(true);
      return () => {
        isActive = false;
      };
    }

    return () => {
      isActive = false;
      listener.remove();
    };
  }, [setEntitlement, t]);

  const handlePurchase = async (productId: SubscriptionProductId, product: OfferProduct) => {
    if (billingBusyRef.current) {
      return;
    }

    if (!user?.uid) {
      setActionState({ tone: 'error', message: t('subscriptionManagement.signInRequired') });
      return;
    }

    const requestId = purchaseRequestIdRef.current + 1;
    purchaseRequestIdRef.current = requestId;
    billingBusyRef.current = true;
    setActiveProductId(productId);
    setActionState(null);
    setBillingUnavailable(false);

    try {
      const result = await startSubscriptionPurchase({
        uid: user.uid,
        productId,
        product,
      });

      if (!isCurrentRequest(isMountedRef, purchaseRequestIdRef, requestId)) {
        return;
      }

      if (!result.available) {
        setBillingUnavailable(true);
        setActiveProductId(null);
        billingBusyRef.current = false;
        return;
      }

      setActionState({
        tone: 'neutral',
        message: t('subscriptionManagement.waitingForConfirmation'),
      });
    } catch {
      if (!isCurrentRequest(isMountedRef, purchaseRequestIdRef, requestId)) {
        return;
      }

      setActionState({ tone: 'error', message: t('subscriptionManagement.purchaseFailed') });
      setActiveProductId(null);
      billingBusyRef.current = false;
    }
  };

  const handleRestore = async () => {
    if (billingBusyRef.current) {
      return;
    }

    const requestId = restoreRequestIdRef.current + 1;
    restoreRequestIdRef.current = requestId;
    billingBusyRef.current = true;
    setIsRestoring(true);
    setActionState(null);
    setBillingUnavailable(false);

    try {
      const result = await restoreSubscriptions();
      if (!isCurrentRequest(isMountedRef, restoreRequestIdRef, requestId)) {
        return;
      }

      if (!result.available) {
        setBillingUnavailable(true);
        return;
      }

      setEntitlement(result.entitlement);

      if (result.pendingCount && result.pendingCount > 0) {
        setActionState({
          tone: 'neutral',
          message: t('subscriptionManagement.restorePending', { count: result.pendingCount }),
        });
        return;
      }

      if (result.restoredCount > 0) {
        setActionState({
          tone: 'success',
          message: t('subscriptionManagement.restoreSuccess', { count: result.restoredCount }),
        });
        return;
      }

      setActionState({ tone: 'neutral', message: t('subscriptionManagement.restoreNone') });
    } catch {
      if (!isCurrentRequest(isMountedRef, restoreRequestIdRef, requestId)) {
        return;
      }

      setActionState({ tone: 'error', message: t('subscriptionManagement.restoreFailed') });
    } finally {
      if (isCurrentRequest(isMountedRef, restoreRequestIdRef, requestId)) {
        setIsRestoring(false);
        billingBusyRef.current = false;
      }
    }
  };

  const isTester = entitlement.status === 'tester' || entitlement.source === 'manual_tester';
  const expiryText = formatExpiry(entitlement, language, t);

  return (
    <Screen noPadding>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        style={{ backgroundColor: colors.background }}
      >
        <View style={styles.header}>
          <Text style={[styles.title, { color: colors.textPrimary }]}>
            {t('subscriptionManagement.title')}
          </Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
            {t('subscriptionManagement.subtitle')}
          </Text>
        </View>

        <View
          style={[
            styles.statusPanel,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <View
            style={[
              styles.statusRail,
              { backgroundColor: statusColor(entitlement.status, colors) },
            ]}
          />
          <View style={styles.statusCopy}>
            <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>
              {t('subscriptionManagement.currentStatus')}
            </Text>
            <View style={styles.statusTitleRow}>
              <Text style={[styles.statusTitle, { color: colors.textPrimary }]}>
                {statusLabel(entitlement.status, t)}
              </Text>
              {isTester ? (
                <View
                  style={[
                    styles.testerBadge,
                    { backgroundColor: `${colors.success}1F`, borderColor: colors.success },
                  ]}
                >
                  <Text style={[styles.testerBadgeText, { color: colors.success }]}>
                    {t('subscriptionManagement.testerBadge')}
                  </Text>
                </View>
              ) : null}
            </View>
            <Text style={[styles.statusBody, { color: colors.textSecondary }]}>
              {sourceLabel(entitlement.source, t)}
            </Text>
            {expiryText ? (
              <Text style={[styles.expiryText, { color: colors.textSecondary }]}>{expiryText}</Text>
            ) : null}
          </View>
        </View>

        <View style={styles.section}>
          <Text style={[styles.sectionHeader, { color: colors.textSecondary }]}>
            {t('subscriptionManagement.googlePlayOffers')}
          </Text>

          {isLoadingProducts ? (
            <View
              style={[
                styles.messagePanel,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <ActivityIndicator color={colors.primary} />
              <Text style={[styles.messageText, { color: colors.textSecondary }]}>
                {t('subscriptionManagement.loadingOffers')}
              </Text>
            </View>
          ) : null}

          {!isLoadingProducts && billingUnavailable ? (
            <MessagePanel
              message={t('subscriptionManagement.billingUnavailable')}
              tone="error"
              onRetry={loadProducts}
            />
          ) : null}

          {!isLoadingProducts && loadError ? (
            <MessagePanel message={loadError} tone="error" onRetry={loadProducts} />
          ) : null}

          {!isLoadingProducts && !billingUnavailable && !loadError ? (
            <View style={styles.offers}>
              {SUBSCRIPTION_PRODUCT_IDS.map((productId) => {
                const product = products.find((candidate) => candidate.id === productId) ?? null;
                const price = displayPrice(product);
                const isOfferAvailable = Boolean(product && price);
                return (
                  <OfferRow
                    key={productId}
                    disabled={!isOfferAvailable || isBillingBusy}
                    isLoading={activeProductId === productId}
                    onPress={
                      isOfferAvailable && product
                        ? () => void handlePurchase(productId, product)
                        : undefined
                    }
                    price={price}
                    productId={productId}
                  />
                );
              })}
            </View>
          ) : null}
        </View>

        <View
          style={[
            styles.restorePanel,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <View style={styles.restoreCopy}>
            <Text style={[styles.restoreTitle, { color: colors.textPrimary }]}>
              {t('subscriptionManagement.restoreTitle')}
            </Text>
            <Text style={[styles.restoreBody, { color: colors.textSecondary }]}>
              {t('subscriptionManagement.restoreBody')}
            </Text>
          </View>
          <PrimaryButton
            accessibilityLabel={t('subscriptionManagement.restore')}
            disabled={isLoadingProducts || isBillingBusy}
            isLoading={isRestoring}
            label={t('subscriptionManagement.restore')}
            onPress={() => void handleRestore()}
            style={styles.restoreButton}
          />
        </View>

        {actionState ? (
          <Text
            accessibilityLiveRegion="polite"
            style={[
              styles.actionMessage,
              {
                color:
                  actionState.tone === 'error'
                    ? colors.error
                    : actionState.tone === 'success'
                      ? colors.success
                      : colors.textSecondary,
              },
            ]}
          >
            {actionState.message}
          </Text>
        ) : null}
      </ScrollView>
    </Screen>
  );
}

function OfferRow({
  disabled,
  isLoading,
  onPress,
  price,
  productId,
}: {
  disabled: boolean;
  isLoading: boolean;
  onPress?: () => void;
  price: string | null;
  productId: SubscriptionProductId;
}) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const title =
    productId === 'premium_monthly'
      ? t('subscriptionManagement.monthly')
      : t('subscriptionManagement.yearly');
  const body =
    productId === 'premium_monthly'
      ? t('subscriptionManagement.monthlyBody')
      : t('subscriptionManagement.yearlyBody');
  const isUnavailable = !price;

  return (
    <View
      style={[
        styles.offerRow,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
          opacity: disabled && !isLoading ? 0.72 : 1,
        },
      ]}
    >
      <View style={styles.offerCopy}>
        <Text style={[styles.offerTitle, { color: colors.textPrimary }]}>{title}</Text>
        <Text style={[styles.offerBody, { color: colors.textSecondary }]}>{body}</Text>
      </View>
      <View style={styles.offerAction}>
        <Text
          adjustsFontSizeToFit
          numberOfLines={1}
          style={[
            styles.price,
            { color: isUnavailable ? colors.textSecondary : colors.textPrimary },
          ]}
        >
          {price ?? t('subscriptionManagement.offerUnavailable')}
        </Text>
        <PrimaryButton
          accessibilityLabel={
            isUnavailable
              ? t('subscriptionManagement.offerUnavailableAccessibility', { title })
              : t('subscriptionManagement.buyButtonAccessibility', { title })
          }
          disabled={disabled}
          isLoading={isLoading}
          label={
            isUnavailable
              ? t('subscriptionManagement.offerUnavailable')
              : t('subscriptionManagement.buy')
          }
          onPress={onPress ?? (() => undefined)}
          style={styles.buyButton}
        />
      </View>
    </View>
  );
}

function MessagePanel({
  message,
  onRetry,
  tone,
}: {
  message: string;
  onRetry: () => void;
  tone: 'error' | 'neutral';
}) {
  const { colors } = useTheme();
  const { t } = useTranslation();

  return (
    <View
      style={[
        styles.messagePanel,
        {
          backgroundColor: colors.surface,
          borderColor: tone === 'error' ? colors.error : colors.border,
        },
      ]}
    >
      <Text
        style={[
          styles.messageText,
          { color: tone === 'error' ? colors.error : colors.textSecondary },
        ]}
      >
        {message}
      </Text>
      <PrimaryButton
        label={t('common.retry')}
        onPress={() => void onRetry()}
        style={styles.retryButton}
      />
    </View>
  );
}

function orderProducts(products: OfferProduct[]): OfferProduct[] {
  return [...products].sort(
    (left, right) =>
      SUBSCRIPTION_PRODUCT_IDS.indexOf(left.id as SubscriptionProductId) -
      SUBSCRIPTION_PRODUCT_IDS.indexOf(right.id as SubscriptionProductId),
  );
}

function displayPrice(product: OfferProduct | null): string | null {
  const offerPrice = product?.subscriptionOffers?.find((offer) => offer.displayPrice)?.displayPrice;
  return offerPrice ?? product?.displayPrice ?? null;
}

function isCurrentRequest(
  mountedRef: React.RefObject<boolean>,
  requestIdRef: React.RefObject<number>,
  requestId: number,
): boolean {
  return mountedRef.current && requestIdRef.current === requestId;
}

function formatExpiry(
  entitlement: SubscriptionEntitlement,
  language: string,
  t: (key: string, options?: Record<string, unknown>) => string,
): string | null {
  const millis = entitlement.expiresAtMillis;
  if (!millis) {
    return null;
  }

  const date = new Intl.DateTimeFormat(language, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(millis));

  return t('subscriptionManagement.expiresAt', { date });
}

function statusLabel(status: SubscriptionEntitlementStatus, t: (key: string) => string): string {
  switch (status) {
    case 'premium':
      return t('subscriptionManagement.statusPremium');
    case 'tester':
      return t('subscriptionManagement.statusTester');
    case 'free':
    default:
      return t('subscriptionManagement.statusFree');
  }
}

function sourceLabel(source: SubscriptionEntitlementSource, t: (key: string) => string): string {
  switch (source) {
    case 'google_play':
      return t('subscriptionManagement.sourceGooglePlay');
    case 'manual_tester':
      return t('subscriptionManagement.sourceManualTester');
    case 'none':
    default:
      return t('subscriptionManagement.sourceNone');
  }
}

function statusColor(
  status: SubscriptionEntitlementStatus,
  colors: ReturnType<typeof useTheme>['colors'],
) {
  if (status === 'premium') {
    return colors.primary;
  }
  if (status === 'tester') {
    return colors.success;
  }

  return colors.textSecondary;
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.xl,
    gap: spacing.md,
  },
  header: {
    gap: spacing.xs,
    paddingTop: spacing.sm,
  },
  title: {
    ...typography.title1,
  },
  subtitle: {
    ...typography.subhead,
  },
  statusPanel: {
    borderWidth: 1,
    borderRadius: radius.md,
    flexDirection: 'row',
    overflow: 'hidden',
  },
  statusRail: {
    width: 6,
  },
  statusCopy: {
    flex: 1,
    padding: spacing.md,
    gap: spacing.xs,
  },
  sectionLabel: {
    ...typography.label,
    letterSpacing: 0,
  },
  statusTitleRow: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  statusTitle: {
    fontSize: 24,
    fontWeight: '700',
  },
  statusBody: {
    ...typography.footnote,
  },
  expiryText: {
    ...typography.footnote,
    fontWeight: '600',
  },
  testerBadge: {
    borderRadius: radius.xs,
    borderWidth: 1,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  testerBadgeText: {
    fontSize: 12,
    fontWeight: '700',
  },
  section: {
    gap: spacing.sm,
  },
  sectionHeader: {
    fontSize: 13,
    fontWeight: '600',
    textTransform: 'uppercase',
    paddingHorizontal: spacing.xs,
  },
  offers: {
    gap: spacing.sm,
  },
  offerRow: {
    borderRadius: radius.md,
    borderWidth: 1,
    flexDirection: 'row',
    gap: spacing.md,
    minHeight: 96,
    padding: spacing.md,
  },
  offerCopy: {
    flex: 1,
    gap: spacing.xs,
    minWidth: 0,
  },
  offerTitle: {
    ...typography.headline,
  },
  offerBody: {
    ...typography.footnote,
  },
  offerAction: {
    alignItems: 'flex-end',
    gap: spacing.sm,
    justifyContent: 'center',
    minWidth: 112,
  },
  price: {
    fontSize: 17,
    fontWeight: '700',
    maxWidth: 128,
  },
  buyButton: {
    height: 40,
    minWidth: 96,
    paddingHorizontal: spacing.md,
  },
  restorePanel: {
    borderRadius: radius.md,
    borderWidth: 1,
    gap: spacing.md,
    padding: spacing.md,
  },
  restoreCopy: {
    gap: spacing.xs,
  },
  restoreTitle: {
    ...typography.headline,
  },
  restoreBody: {
    ...typography.footnote,
  },
  restoreButton: {
    height: 46,
  },
  messagePanel: {
    alignItems: 'center',
    borderRadius: radius.md,
    borderWidth: 1,
    gap: spacing.md,
    padding: spacing.md,
  },
  messageText: {
    ...typography.footnote,
    fontWeight: '600',
    textAlign: 'center',
  },
  retryButton: {
    height: 44,
    minWidth: 120,
  },
  actionMessage: {
    ...typography.footnote,
    fontWeight: '700',
    textAlign: 'center',
  },
});
