import { Platform } from 'react-native';
import * as Crypto from 'expo-crypto';
import {
  fetchProducts,
  finishTransaction,
  getAvailablePurchases,
  initConnection,
  purchaseErrorListener,
  purchaseUpdatedListener,
  requestPurchase,
  type ProductSubscription,
  type Purchase,
} from 'expo-iap';
import { getFunctions, httpsCallable } from 'firebase/functions';
import app, { firestoreRegion } from './firebase';
import type { SubscriptionEntitlement, SubscriptionProductId } from '../types/firestore';

export const SUBSCRIPTION_PRODUCT_IDS: readonly SubscriptionProductId[] = [
  'premium_monthly',
  'premium_yearly',
];

const ANDROID_PACKAGE_NAME = 'com.gofit.app';
const UNAVAILABLE = {
  available: false,
  reason: 'unsupported_platform',
  message: 'Google Play subscriptions are only available on Android.',
} as const;

interface VerifyGooglePlaySubscriptionRequest {
  packageName: string;
  productId: SubscriptionProductId;
  purchaseToken: string;
}

interface SubscriptionOfferInput {
  sku: SubscriptionProductId;
  offerToken: string;
}

export interface SubscriptionServiceUnavailable {
  available: false;
  reason: 'unsupported_platform';
  message: string;
}

export interface SubscriptionServiceAvailable {
  available: true;
}

export type SubscriptionInitResult = SubscriptionServiceAvailable | SubscriptionServiceUnavailable;

export type SubscriptionProductsResult =
  | (SubscriptionServiceAvailable & { products: ProductSubscription[] })
  | SubscriptionServiceUnavailable;

export type SubscriptionPurchaseStartResult =
  | SubscriptionServiceAvailable
  | SubscriptionServiceUnavailable;

export type SubscriptionRestoreResult =
  | (SubscriptionServiceAvailable & {
      entitlement: SubscriptionEntitlement;
      restoredCount: number;
      pendingCount?: number;
    })
  | SubscriptionServiceUnavailable;

export type SubscriptionListenerResult =
  | (SubscriptionServiceAvailable & { remove: () => void })
  | SubscriptionServiceUnavailable;

export interface SubscriptionProductForPurchase {
  id: string;
  subscriptionOffers?:
    | {
        offerTokenAndroid?: string | null;
      }[]
    | null;
  subscriptionOfferDetailsAndroid?:
    | {
        offerToken?: string | null;
      }[]
    | null;
}

export interface StartSubscriptionPurchaseInput {
  uid: string;
  productId: SubscriptionProductId;
  product?: SubscriptionProductForPurchase | null;
}

export interface ListenForSubscriptionPurchasesInput {
  onVerified?: (entitlement: SubscriptionEntitlement) => void;
  onPending?: (purchase: Purchase) => void;
  onError?: (error: unknown) => void;
}

let connectionPromise: Promise<void> | null = null;
const inFlightPurchaseTokens = new Set<string>();
const processedPurchaseTokens = new Set<string>();

function isAndroid(): boolean {
  return Platform.OS === 'android';
}

function getVerifyGooglePlaySubscriptionCallable() {
  return httpsCallable<VerifyGooglePlaySubscriptionRequest, SubscriptionEntitlement>(
    getFunctions(app, firestoreRegion),
    'verifyGooglePlaySubscription',
  );
}

function getSyncUserEntitlementCallable() {
  return httpsCallable<void, SubscriptionEntitlement>(
    getFunctions(app, firestoreRegion),
    'syncUserEntitlement',
  );
}

function isSubscriptionProductId(
  productId: string | null | undefined,
): productId is SubscriptionProductId {
  return SUBSCRIPTION_PRODUCT_IDS.includes(productId as SubscriptionProductId);
}

function purchaseTokenFrom(purchase: Purchase): string {
  const token = typeof purchase.purchaseToken === 'string' ? purchase.purchaseToken.trim() : '';

  if (!token) {
    throw new Error('Google Play purchase is missing a purchase token.');
  }

  return token;
}

function productIdFrom(purchase: Purchase): SubscriptionProductId {
  if (!isSubscriptionProductId(purchase.productId)) {
    throw new Error('Google Play purchase is not a GoFit premium subscription.');
  }

  return purchase.productId;
}

function getAndroidSubscriptionOffers(
  productId: SubscriptionProductId,
  product?: SubscriptionProductForPurchase | null,
): SubscriptionOfferInput[] {
  if (!product) {
    return [];
  }

  if (product.id !== productId) {
    throw new Error('Subscription product details do not match the selected product.');
  }

  const standardOfferToken = (product.subscriptionOffers ?? [])
    .map((offer) => offer.offerTokenAndroid)
    .find((token): token is string => typeof token === 'string' && token.length > 0);
  const legacyOfferToken = (product.subscriptionOfferDetailsAndroid ?? [])
    .map((offer) => offer.offerToken)
    .find((token): token is string => typeof token === 'string' && token.length > 0);
  const offerToken = standardOfferToken ?? legacyOfferToken;

  return offerToken
    ? [
        {
          sku: productId,
          offerToken,
        },
      ]
    : [];
}

function isPurchased(purchase: Purchase): boolean {
  return purchase.purchaseState === 'purchased';
}

function claimPurchaseToken(purchaseToken: string): boolean {
  if (processedPurchaseTokens.has(purchaseToken) || inFlightPurchaseTokens.has(purchaseToken)) {
    return false;
  }

  inFlightPurchaseTokens.add(purchaseToken);
  return true;
}

function pendingCountProperty(pendingCount: number): { pendingCount?: number } {
  return pendingCount > 0 ? { pendingCount } : {};
}

async function ensureConnection(): Promise<void> {
  if (!connectionPromise) {
    connectionPromise = initConnection()
      .then(() => undefined)
      .catch((error) => {
        connectionPromise = null;
        throw error;
      });
  }

  await connectionPromise;
}

async function verifyGooglePlaySubscriptionPurchase(
  purchase: Purchase,
): Promise<SubscriptionEntitlement | null> {
  const productId = productIdFrom(purchase);
  const purchaseToken = purchaseTokenFrom(purchase);
  if (!claimPurchaseToken(purchaseToken)) {
    return null;
  }

  try {
    const response = await getVerifyGooglePlaySubscriptionCallable()({
      packageName: ANDROID_PACKAGE_NAME,
      productId,
      purchaseToken,
    });

    await finishTransaction({ purchase, isConsumable: false });
    processedPurchaseTokens.add(purchaseToken);

    return response.data;
  } finally {
    inFlightPurchaseTokens.delete(purchaseToken);
  }
}

export async function initializeSubscriptionService(): Promise<SubscriptionInitResult> {
  if (!isAndroid()) {
    return UNAVAILABLE;
  }

  await ensureConnection();
  return { available: true };
}

export async function fetchSubscriptionProducts(): Promise<SubscriptionProductsResult> {
  if (!isAndroid()) {
    return UNAVAILABLE;
  }

  await ensureConnection();
  const products = await fetchProducts({
    skus: [...SUBSCRIPTION_PRODUCT_IDS],
    type: 'subs',
  });

  return {
    available: true,
    products: (products ?? []) as ProductSubscription[],
  };
}

export async function startSubscriptionPurchase({
  uid,
  productId,
  product,
}: StartSubscriptionPurchaseInput): Promise<SubscriptionPurchaseStartResult> {
  if (!isAndroid()) {
    return UNAVAILABLE;
  }

  await ensureConnection();
  const obfuscatedAccountId = await Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    uid,
  );
  const subscriptionOffers = getAndroidSubscriptionOffers(productId, product);

  await requestPurchase({
    type: 'subs',
    request: {
      google: {
        skus: [productId],
        obfuscatedAccountId,
        ...(subscriptionOffers.length ? { subscriptionOffers } : {}),
      },
    },
  });

  return { available: true };
}

export function listenForSubscriptionPurchases({
  onVerified,
  onPending,
  onError,
}: ListenForSubscriptionPurchasesInput = {}): SubscriptionListenerResult {
  if (!isAndroid()) {
    return UNAVAILABLE;
  }

  const purchaseUpdatedSubscription = purchaseUpdatedListener(async (purchase: Purchase) => {
    try {
      if (!isPurchased(purchase)) {
        onPending?.(purchase);
        return;
      }

      const entitlement = await verifyGooglePlaySubscriptionPurchase(purchase);
      if (entitlement) {
        onVerified?.(entitlement);
      }
    } catch (error) {
      onError?.(error);
    }
  });
  const purchaseErrorSubscription = purchaseErrorListener((error: unknown) => {
    onError?.(error);
  });

  return {
    available: true,
    remove: () => {
      purchaseUpdatedSubscription.remove();
      purchaseErrorSubscription.remove();
    },
  };
}

export async function syncUserEntitlement(): Promise<SubscriptionEntitlement> {
  const response = await getSyncUserEntitlementCallable()();
  return response.data;
}

export async function restoreSubscriptions(): Promise<SubscriptionRestoreResult> {
  if (!isAndroid()) {
    return UNAVAILABLE;
  }

  await ensureConnection();
  const purchases = await getAvailablePurchases();
  const subscriptionPurchases = purchases.filter((purchase) =>
    isSubscriptionProductId(purchase.productId),
  );
  const purchasedSubscriptions = subscriptionPurchases.filter(isPurchased);
  const pendingCount = subscriptionPurchases.length - purchasedSubscriptions.length;

  if (!purchasedSubscriptions.length) {
    return {
      available: true,
      entitlement: await syncUserEntitlement(),
      restoredCount: 0,
      ...pendingCountProperty(pendingCount),
    };
  }

  let entitlement: SubscriptionEntitlement | null = null;
  let restoredCount = 0;
  for (const purchase of purchasedSubscriptions) {
    const verifiedEntitlement = await verifyGooglePlaySubscriptionPurchase(purchase);
    if (verifiedEntitlement) {
      entitlement = verifiedEntitlement;
      restoredCount += 1;
    }
  }

  if (!entitlement) {
    entitlement = await syncUserEntitlement();
  }

  return {
    available: true,
    entitlement,
    restoredCount,
    ...pendingCountProperty(pendingCount),
  };
}
