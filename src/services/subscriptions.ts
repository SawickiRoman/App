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
  onError?: (error: unknown) => void;
}

let connectionInitialized = false;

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
  const offerTokens = [
    ...(product?.subscriptionOffers ?? [])
      .map((offer) => offer.offerTokenAndroid)
      .filter((token): token is string => typeof token === 'string' && token.length > 0),
    ...(product?.subscriptionOfferDetailsAndroid ?? [])
      .map((offer) => offer.offerToken)
      .filter((token): token is string => typeof token === 'string' && token.length > 0),
  ];

  return Array.from(new Set(offerTokens)).map((offerToken) => ({
    sku: productId,
    offerToken,
  }));
}

async function ensureConnection(): Promise<void> {
  if (connectionInitialized) {
    return;
  }

  await initConnection();
  connectionInitialized = true;
}

async function verifyGooglePlaySubscriptionPurchase(
  purchase: Purchase,
): Promise<SubscriptionEntitlement> {
  const productId = productIdFrom(purchase);
  const purchaseToken = purchaseTokenFrom(purchase);
  const response = await getVerifyGooglePlaySubscriptionCallable()({
    packageName: ANDROID_PACKAGE_NAME,
    productId,
    purchaseToken,
  });

  await finishTransaction({ purchase, isConsumable: false });

  return response.data;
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
  onError,
}: ListenForSubscriptionPurchasesInput = {}): SubscriptionListenerResult {
  if (!isAndroid()) {
    return UNAVAILABLE;
  }

  const purchaseUpdatedSubscription = purchaseUpdatedListener(async (purchase: Purchase) => {
    try {
      const entitlement = await verifyGooglePlaySubscriptionPurchase(purchase);
      onVerified?.(entitlement);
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

  if (!subscriptionPurchases.length) {
    return {
      available: true,
      entitlement: await syncUserEntitlement(),
      restoredCount: 0,
    };
  }

  let entitlement: SubscriptionEntitlement | null = null;
  for (const purchase of subscriptionPurchases) {
    entitlement = await verifyGooglePlaySubscriptionPurchase(purchase);
  }

  if (!entitlement) {
    entitlement = await syncUserEntitlement();
  }

  return {
    available: true,
    entitlement,
    restoredCount: subscriptionPurchases.length,
  };
}
