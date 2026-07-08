const mockPlatform = { OS: 'android' };
const mockInitConnection = jest.fn();
const mockFetchProducts = jest.fn();
const mockRequestPurchase = jest.fn();
const mockFinishTransaction = jest.fn();
const mockGetAvailablePurchases = jest.fn();
const mockPurchaseUpdatedListener = jest.fn();
const mockPurchaseErrorListener = jest.fn();
const mockDigestStringAsync = jest.fn();
const mockCallable = jest.fn();
const mockHttpsCallable = jest.fn((_functions: unknown, _name: string) => mockCallable);
const mockGetFunctions = jest.fn((_app: unknown, _region: string) => ({ app: 'functions' }));

jest.mock('react-native', () => ({
  Platform: mockPlatform,
}));

jest.mock('expo-iap', () => ({
  initConnection: (...args: unknown[]) => mockInitConnection(...args),
  fetchProducts: (...args: unknown[]) => mockFetchProducts(...args),
  requestPurchase: (...args: unknown[]) => mockRequestPurchase(...args),
  finishTransaction: (...args: unknown[]) => mockFinishTransaction(...args),
  getAvailablePurchases: (...args: unknown[]) => mockGetAvailablePurchases(...args),
  purchaseUpdatedListener: (...args: unknown[]) => mockPurchaseUpdatedListener(...args),
  purchaseErrorListener: (...args: unknown[]) => mockPurchaseErrorListener(...args),
}));

jest.mock('expo-crypto', () => ({
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
  digestStringAsync: (...args: unknown[]) => mockDigestStringAsync(...args),
}));

jest.mock('firebase/functions', () => ({
  getFunctions: (...args: [unknown, string]) => mockGetFunctions(...args),
  httpsCallable: (functions: unknown, name: string) => mockHttpsCallable(functions, name),
}));

jest.mock('../firebase', () => ({
  __esModule: true,
  default: { name: 'app' },
  firestoreRegion: 'europe-west3',
}));

const premiumEntitlement = {
  status: 'premium',
  source: 'google_play',
  productId: 'premium_monthly',
  purchaseTokenHash: 'token-hash',
  expiresAtMillis: 4102444800000,
  expiresAt: '2099-01-01T00:00:00.000Z',
};

function loadService() {
  return require('../subscriptions') as typeof import('../subscriptions');
}

describe('subscriptions service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.resetModules();
    mockPlatform.OS = 'android';
    mockInitConnection.mockResolvedValue(true);
    mockFetchProducts.mockResolvedValue([]);
    mockRequestPurchase.mockResolvedValue(null);
    mockFinishTransaction.mockResolvedValue(undefined);
    mockGetAvailablePurchases.mockResolvedValue([]);
    mockPurchaseUpdatedListener.mockReturnValue({ remove: jest.fn() });
    mockPurchaseErrorListener.mockReturnValue({ remove: jest.fn() });
    mockDigestStringAsync.mockResolvedValue('sha256-user-1');
    mockCallable.mockResolvedValue({ data: premiumEntitlement });
  });

  it('initializes and fetches Android subscription products only on Android', async () => {
    const { initializeSubscriptionService, fetchSubscriptionProducts } = loadService();

    await expect(initializeSubscriptionService()).resolves.toEqual({ available: true });
    await fetchSubscriptionProducts();

    expect(mockInitConnection).toHaveBeenCalledTimes(1);
    expect(mockFetchProducts).toHaveBeenCalledWith({
      skus: ['premium_monthly', 'premium_yearly'],
      type: 'subs',
    });
  });

  it('shares one init connection across simultaneous callers', async () => {
    let resolveInit: ((value: boolean) => void) | undefined;
    mockInitConnection.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveInit = resolve;
      }),
    );

    const { initializeSubscriptionService, fetchSubscriptionProducts } = loadService();
    const init = initializeSubscriptionService();
    const fetch = fetchSubscriptionProducts();

    expect(mockInitConnection).toHaveBeenCalledTimes(1);
    resolveInit?.(true);

    await expect(Promise.all([init, fetch])).resolves.toEqual([
      { available: true },
      { available: true, products: [] },
    ]);
    expect(mockInitConnection).toHaveBeenCalledTimes(1);
  });

  it('clears failed init attempts so a later caller can retry', async () => {
    mockInitConnection
      .mockRejectedValueOnce(new Error('billing unavailable'))
      .mockResolvedValueOnce(true);

    const { initializeSubscriptionService } = loadService();

    await expect(initializeSubscriptionService()).rejects.toThrow('billing unavailable');
    await expect(initializeSubscriptionService()).resolves.toEqual({ available: true });
    expect(mockInitConnection).toHaveBeenCalledTimes(2);
  });

  it('does not call native IAP methods on non-Android platforms', async () => {
    mockPlatform.OS = 'ios';
    const { initializeSubscriptionService, fetchSubscriptionProducts, startSubscriptionPurchase } =
      loadService();

    await expect(initializeSubscriptionService()).resolves.toEqual({
      available: false,
      reason: 'unsupported_platform',
      message: 'Google Play subscriptions are only available on Android.',
    });
    await expect(fetchSubscriptionProducts()).resolves.toMatchObject({
      available: false,
      reason: 'unsupported_platform',
    });
    await expect(
      startSubscriptionPurchase({ uid: 'user-1', productId: 'premium_monthly' }),
    ).resolves.toMatchObject({
      available: false,
      reason: 'unsupported_platform',
    });

    expect(mockInitConnection).not.toHaveBeenCalled();
    expect(mockFetchProducts).not.toHaveBeenCalled();
    expect(mockRequestPurchase).not.toHaveBeenCalled();
  });

  it('does not register listeners or query restores on non-Android platforms', async () => {
    mockPlatform.OS = 'ios';
    const { listenForSubscriptionPurchases, restoreSubscriptions } = loadService();

    expect(listenForSubscriptionPurchases()).toMatchObject({
      available: false,
      reason: 'unsupported_platform',
    });
    await expect(restoreSubscriptions()).resolves.toMatchObject({
      available: false,
      reason: 'unsupported_platform',
    });

    expect(mockPurchaseUpdatedListener).not.toHaveBeenCalled();
    expect(mockPurchaseErrorListener).not.toHaveBeenCalled();
    expect(mockGetAvailablePurchases).not.toHaveBeenCalled();
  });

  it('starts purchases with sha256(uid) as the Android obfuscated account ID and offer tokens', async () => {
    const { startSubscriptionPurchase } = loadService();

    await startSubscriptionPurchase({
      uid: 'user-1',
      productId: 'premium_monthly',
      product: {
        id: 'premium_monthly',
        subscriptionOffers: [
          {
            offerTokenAndroid: 'offer-token-1',
          },
        ],
      },
    });

    expect(mockDigestStringAsync).toHaveBeenCalledWith('SHA-256', 'user-1');
    expect(mockRequestPurchase).toHaveBeenCalledWith({
      type: 'subs',
      request: {
        google: {
          skus: ['premium_monthly'],
          obfuscatedAccountId: 'sha256-user-1',
          subscriptionOffers: [
            {
              sku: 'premium_monthly',
              offerToken: 'offer-token-1',
            },
          ],
        },
      },
    });
  });

  it('starts purchases without subscription offers when no offer token is available', async () => {
    const { startSubscriptionPurchase } = loadService();

    await startSubscriptionPurchase({
      uid: 'user-1',
      productId: 'premium_yearly',
      product: {
        id: 'premium_yearly',
        subscriptionOffers: [],
      },
    });

    expect(mockRequestPurchase).toHaveBeenCalledWith({
      type: 'subs',
      request: {
        google: {
          skus: ['premium_yearly'],
          obfuscatedAccountId: 'sha256-user-1',
        },
      },
    });
  });

  it('uses the first available standardized offer token deterministically', async () => {
    const { startSubscriptionPurchase } = loadService();

    await startSubscriptionPurchase({
      uid: 'user-1',
      productId: 'premium_monthly',
      product: {
        id: 'premium_monthly',
        subscriptionOffers: [
          { offerTokenAndroid: 'first-token' },
          { offerTokenAndroid: 'second-token' },
        ],
        subscriptionOfferDetailsAndroid: [{ offerToken: 'legacy-token' }],
      },
    });

    expect(mockRequestPurchase).toHaveBeenCalledWith({
      type: 'subs',
      request: {
        google: {
          skus: ['premium_monthly'],
          obfuscatedAccountId: 'sha256-user-1',
          subscriptionOffers: [
            {
              sku: 'premium_monthly',
              offerToken: 'first-token',
            },
          ],
        },
      },
    });
  });

  it('falls back to deprecated Android offer details when standardized offers are absent', async () => {
    const { startSubscriptionPurchase } = loadService();

    await startSubscriptionPurchase({
      uid: 'user-1',
      productId: 'premium_monthly',
      product: {
        id: 'premium_monthly',
        subscriptionOfferDetailsAndroid: [{ offerToken: 'legacy-token' }],
      },
    });

    expect(mockRequestPurchase).toHaveBeenCalledWith({
      type: 'subs',
      request: {
        google: {
          skus: ['premium_monthly'],
          obfuscatedAccountId: 'sha256-user-1',
          subscriptionOffers: [
            {
              sku: 'premium_monthly',
              offerToken: 'legacy-token',
            },
          ],
        },
      },
    });
  });

  it('rejects mismatched product details before starting purchase', async () => {
    const { startSubscriptionPurchase } = loadService();

    await expect(
      startSubscriptionPurchase({
        uid: 'user-1',
        productId: 'premium_monthly',
        product: {
          id: 'premium_yearly',
          subscriptionOffers: [{ offerTokenAndroid: 'wrong-token' }],
        },
      }),
    ).rejects.toThrow('Subscription product details do not match the selected product.');

    expect(mockRequestPurchase).not.toHaveBeenCalled();
  });

  it('verifies purchase updates in europe-west3 and finishes only after backend success', async () => {
    let purchaseUpdated: ((purchase: unknown) => void) | undefined;
    mockPurchaseUpdatedListener.mockImplementation((listener: (purchase: unknown) => void) => {
      purchaseUpdated = listener;
      return { remove: jest.fn() };
    });

    const { listenForSubscriptionPurchases } = loadService();
    const onVerified = jest.fn();
    listenForSubscriptionPurchases({ onVerified });
    await purchaseUpdated?.({
      productId: 'premium_monthly',
      purchaseToken: 'purchase-token-1234567890',
      purchaseState: 'purchased',
    });

    expect(mockGetFunctions).toHaveBeenCalledWith({ name: 'app' }, 'europe-west3');
    expect(mockHttpsCallable).toHaveBeenCalledWith(
      { app: 'functions' },
      'verifyGooglePlaySubscription',
    );
    expect(mockCallable).toHaveBeenCalledWith({
      packageName: 'com.gofit.app',
      productId: 'premium_monthly',
      purchaseToken: 'purchase-token-1234567890',
    });
    expect(mockFinishTransaction).toHaveBeenCalledWith({
      purchase: {
        productId: 'premium_monthly',
        purchaseToken: 'purchase-token-1234567890',
        purchaseState: 'purchased',
      },
      isConsumable: false,
    });
    expect(onVerified).toHaveBeenCalledWith(premiumEntitlement);
  });

  it('surfaces pending purchase updates without verifying or finishing them', async () => {
    let purchaseUpdated: ((purchase: unknown) => void) | undefined;
    mockPurchaseUpdatedListener.mockImplementation((listener: (purchase: unknown) => void) => {
      purchaseUpdated = listener;
      return { remove: jest.fn() };
    });

    const { listenForSubscriptionPurchases } = loadService();
    const onPending = jest.fn();
    listenForSubscriptionPurchases({ onPending });
    await purchaseUpdated?.({
      productId: 'premium_monthly',
      purchaseToken: 'pending-token-1234567890',
      purchaseState: 'pending',
    });

    expect(mockCallable).not.toHaveBeenCalled();
    expect(mockFinishTransaction).not.toHaveBeenCalled();
    expect(onPending).toHaveBeenCalledWith({
      productId: 'premium_monthly',
      purchaseToken: 'pending-token-1234567890',
      purchaseState: 'pending',
    });
  });

  it('does not finish a purchase if backend verification fails', async () => {
    let purchaseUpdated: ((purchase: unknown) => void) | undefined;
    mockPurchaseUpdatedListener.mockImplementation((listener: (purchase: unknown) => void) => {
      purchaseUpdated = listener;
      return { remove: jest.fn() };
    });
    mockCallable.mockRejectedValueOnce(new Error('verification failed'));

    const { listenForSubscriptionPurchases } = loadService();
    const onError = jest.fn();
    listenForSubscriptionPurchases({ onError });
    await purchaseUpdated?.({
      productId: 'premium_monthly',
      purchaseToken: 'purchase-token-1234567890',
      purchaseState: 'purchased',
    });

    expect(mockFinishTransaction).not.toHaveBeenCalled();
    expect(onError).toHaveBeenCalledWith(expect.any(Error));
  });

  it('deduplicates duplicate purchase updates across listeners by purchase token', async () => {
    const listeners: ((purchase: unknown) => Promise<void>)[] = [];
    mockPurchaseUpdatedListener.mockImplementation(
      (listener: (purchase: unknown) => Promise<void>) => {
        listeners.push(listener);
        return { remove: jest.fn() };
      },
    );

    const { listenForSubscriptionPurchases } = loadService();
    const firstVerified = jest.fn();
    const secondVerified = jest.fn();
    listenForSubscriptionPurchases({ onVerified: firstVerified });
    listenForSubscriptionPurchases({ onVerified: secondVerified });

    const purchase = {
      productId: 'premium_monthly',
      purchaseToken: 'duplicate-token-1234567890',
      purchaseState: 'purchased',
    };
    await Promise.all(listeners.map((listener) => listener(purchase)));

    expect(mockCallable).toHaveBeenCalledTimes(1);
    expect(mockFinishTransaction).toHaveBeenCalledTimes(1);
    expect(firstVerified).toHaveBeenCalledTimes(1);
    expect(secondVerified).not.toHaveBeenCalled();
  });

  it('removes purchase update and error listeners', () => {
    const removeUpdate = jest.fn();
    const removeError = jest.fn();
    mockPurchaseUpdatedListener.mockReturnValueOnce({ remove: removeUpdate });
    mockPurchaseErrorListener.mockReturnValueOnce({ remove: removeError });

    const { listenForSubscriptionPurchases } = loadService();
    const subscription = listenForSubscriptionPurchases();

    expect(subscription.available).toBe(true);
    if (subscription.available) {
      subscription.remove();
    }

    expect(removeUpdate).toHaveBeenCalledTimes(1);
    expect(removeError).toHaveBeenCalledTimes(1);
  });

  it('restore syncs backend entitlement when no subscription purchases are owned', async () => {
    const freeEntitlement = {
      status: 'free',
      source: 'none',
      productId: null,
      purchaseTokenHash: null,
      expiresAtMillis: null,
      expiresAt: null,
    };
    mockCallable.mockResolvedValueOnce({ data: freeEntitlement });

    const { restoreSubscriptions } = loadService();

    await expect(restoreSubscriptions()).resolves.toEqual({
      available: true,
      entitlement: freeEntitlement,
      restoredCount: 0,
    });

    expect(mockHttpsCallable).toHaveBeenCalledWith({ app: 'functions' }, 'syncUserEntitlement');
    expect(mockFinishTransaction).not.toHaveBeenCalled();
  });

  it('restore verifies and finishes owned premium subscriptions', async () => {
    const ownedPurchase = {
      productId: 'premium_yearly',
      purchaseToken: 'purchase-token-owned-1234567890',
      purchaseState: 'purchased',
    };
    mockGetAvailablePurchases.mockResolvedValueOnce([
      { productId: 'coins_100', purchaseToken: 'ignored-token' },
      ownedPurchase,
    ]);
    mockCallable.mockResolvedValueOnce({
      data: { ...premiumEntitlement, productId: 'premium_yearly' },
    });

    const { restoreSubscriptions } = loadService();

    await expect(restoreSubscriptions()).resolves.toEqual({
      available: true,
      entitlement: { ...premiumEntitlement, productId: 'premium_yearly' },
      restoredCount: 1,
    });

    expect(mockHttpsCallable).toHaveBeenCalledWith(
      { app: 'functions' },
      'verifyGooglePlaySubscription',
    );
    expect(mockCallable).toHaveBeenCalledWith({
      packageName: 'com.gofit.app',
      productId: 'premium_yearly',
      purchaseToken: 'purchase-token-owned-1234567890',
    });
    expect(mockFinishTransaction).toHaveBeenCalledWith({
      purchase: ownedPurchase,
      isConsumable: false,
    });
  });

  it('restore reports pending owned subscriptions without verifying or finishing them', async () => {
    const freeEntitlement = {
      status: 'free',
      source: 'none',
      productId: null,
      purchaseTokenHash: null,
      expiresAtMillis: null,
      expiresAt: null,
    };
    mockGetAvailablePurchases.mockResolvedValueOnce([
      {
        productId: 'premium_monthly',
        purchaseToken: 'pending-token-1234567890',
        purchaseState: 'pending',
      },
    ]);
    mockCallable.mockResolvedValueOnce({ data: freeEntitlement });

    const { restoreSubscriptions } = loadService();

    await expect(restoreSubscriptions()).resolves.toEqual({
      available: true,
      entitlement: freeEntitlement,
      restoredCount: 0,
      pendingCount: 1,
    });

    expect(mockHttpsCallable).toHaveBeenCalledWith({ app: 'functions' }, 'syncUserEntitlement');
    expect(mockCallable).toHaveBeenCalledTimes(1);
    expect(mockFinishTransaction).not.toHaveBeenCalled();
  });
});
