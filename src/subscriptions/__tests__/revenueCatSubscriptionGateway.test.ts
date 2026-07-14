import Purchases, { PURCHASES_ERROR_CODE } from 'react-native-purchases';
import { waitFor } from '@testing-library/react-native';

import { FALLBACK_PLANS } from '../subscriptionConfig';
import { createRevenueCatSubscriptionGateway } from '../revenueCatSubscriptionGateway';

interface TestPackage {
  identifier: string;
  packageType: string;
  product: {
    identifier: string;
    priceString?: string;
  };
}

const annualPackage: TestPackage = {
  identifier: '$rc_annual',
  packageType: 'ANNUAL',
  product: { identifier: 'gofit_premium_annual', priceString: '₪150.00' },
};
const monthlyPackage: TestPackage = {
  identifier: '$rc_monthly',
  packageType: 'MONTHLY',
  product: { identifier: 'gofit_premium_monthly', priceString: '₪15.00' },
};
const activeCustomer = { entitlements: { active: { premium: { identifier: 'premium' } } } };
const inactiveCustomer = { entitlements: { active: {} } };

const mockedPurchases = Purchases as jest.Mocked<typeof Purchases>;

class Deferred<T> {
  promise: Promise<T>;
  resolve!: (value: T) => void;

  constructor() {
    this.promise = new Promise<T>((resolve) => {
      this.resolve = resolve;
    });
  }
}

function mockOfferings(packages: TestPackage[] = [annualPackage, monthlyPackage]) {
  mockedPurchases.getOfferings.mockResolvedValue({
    current: {
      availablePackages: packages,
    },
  } as never);
}

describe('createRevenueCatSubscriptionGateway', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockOfferings();
    mockedPurchases.getCustomerInfo.mockResolvedValue(inactiveCustomer as never);
    mockedPurchases.logIn.mockResolvedValue({ customerInfo: inactiveCustomer } as never);
    mockedPurchases.logOut.mockResolvedValue(inactiveCustomer as never);
    mockedPurchases.purchasePackage.mockResolvedValue({ customerInfo: activeCustomer } as never);
    mockedPurchases.restorePurchases.mockResolvedValue(activeCustomer as never);
  });

  it('returns unavailable without a platform SDK key', async () => {
    const gateway = createRevenueCatSubscriptionGateway({
      apiKey: '   ',
      purchases: mockedPurchases,
    });

    const snapshot = await gateway.getSnapshot();

    expect(snapshot).toEqual({
      availability: 'unavailable',
      plans: FALLBACK_PLANS,
    });
    expect(mockedPurchases.configure).not.toHaveBeenCalled();
    expect(mockedPurchases.getOfferings).not.toHaveBeenCalled();
  });

  it('configures once and identifies the Firebase UID', async () => {
    const gateway = createRevenueCatSubscriptionGateway({
      apiKey: 'goog_key',
      purchases: mockedPurchases,
    });

    await gateway.identify('uid-1');
    await gateway.identify('uid-1');
    await gateway.identify('uid-2');

    expect(mockedPurchases.configure).toHaveBeenCalledTimes(1);
    expect(mockedPurchases.configure).toHaveBeenCalledWith({ apiKey: 'goog_key' });
    expect(mockedPurchases.logIn).toHaveBeenCalledTimes(2);
    expect(mockedPurchases.logIn).toHaveBeenNthCalledWith(1, 'uid-1');
    expect(mockedPurchases.logIn).toHaveBeenNthCalledWith(2, 'uid-2');
  });

  it('maps annual and monthly offering packages by product ID', async () => {
    const gateway = createRevenueCatSubscriptionGateway({
      apiKey: 'goog_key',
      purchases: mockedPurchases,
    });

    const snapshot = await gateway.getSnapshot();

    expect(snapshot.availability).toBe('inactive');
    expect(snapshot.plans.annual).toMatchObject({
      id: 'annual',
      productId: 'gofit_premium_annual',
      localizedPrice: '₪150.00',
      availableForPurchase: true,
    });
    expect(snapshot.plans.monthly).toMatchObject({
      id: 'monthly',
      productId: 'gofit_premium_monthly',
      localizedPrice: '₪15.00',
      availableForPurchase: true,
    });
  });

  it('fetches offerings and customer info together for snapshots', async () => {
    const offerings = new Deferred<{
      current: { availablePackages: (typeof annualPackage | typeof monthlyPackage)[] };
    }>();
    mockedPurchases.getOfferings.mockReturnValue(offerings.promise as never);
    const gateway = createRevenueCatSubscriptionGateway({
      apiKey: 'goog_key',
      purchases: mockedPurchases,
    });

    const snapshotPromise = gateway.getSnapshot();
    await Promise.resolve();

    expect(mockedPurchases.getCustomerInfo).toHaveBeenCalledTimes(1);

    offerings.resolve({
      current: {
        availablePackages: [annualPackage, monthlyPackage],
      },
    });
    const snapshot = await snapshotPromise;

    expect(snapshot.plans.annual.availableForPurchase).toBe(true);
    expect(snapshot.plans.annual.localizedPrice).toBe('₪150.00');
  });

  it('marks premium customer info active', async () => {
    mockedPurchases.getCustomerInfo.mockResolvedValue(activeCustomer as never);
    const gateway = createRevenueCatSubscriptionGateway({
      apiKey: 'goog_key',
      purchases: mockedPurchases,
    });

    const snapshot = await gateway.getSnapshot();

    expect(snapshot.availability).toBe('active');
  });

  it('keeps active entitlement when offerings are unavailable', async () => {
    mockedPurchases.getOfferings.mockRejectedValue(new Error('offerings unavailable'));
    mockedPurchases.getCustomerInfo.mockResolvedValue(activeCustomer as never);
    const gateway = createRevenueCatSubscriptionGateway({
      apiKey: 'goog_key',
      purchases: mockedPurchases,
    });

    const snapshot = await gateway.getSnapshot();

    expect(snapshot.availability).toBe('active');
    expect(snapshot.plans.annual.availableForPurchase).toBe(false);
    expect(snapshot.plans.monthly.availableForPurchase).toBe(false);
  });

  it('falls back to approved ILS display when store price strings are absent', async () => {
    mockOfferings([
      { ...annualPackage, product: { identifier: 'gofit_premium_annual' } },
      { ...monthlyPackage, product: { identifier: 'gofit_premium_monthly' } },
    ]);
    const gateway = createRevenueCatSubscriptionGateway({
      apiKey: 'goog_key',
      purchases: mockedPurchases,
    });

    const snapshot = await gateway.getSnapshot();

    expect(snapshot.plans.annual.localizedPrice).toBe(FALLBACK_PLANS.annual.localizedPrice);
    expect(snapshot.plans.monthly.localizedPrice).toBe(FALLBACK_PLANS.monthly.localizedPrice);
  });

  it('does not purchase a missing package', async () => {
    mockOfferings([annualPackage]);
    const gateway = createRevenueCatSubscriptionGateway({
      apiKey: 'goog_key',
      purchases: mockedPurchases,
    });
    await gateway.getSnapshot();

    await expect(gateway.purchase('monthly')).rejects.toThrow('subscription.errorUnavailable');

    expect(mockedPurchases.purchasePackage).not.toHaveBeenCalled();
  });

  it('passes the cached matching package to purchasePackage', async () => {
    const gateway = createRevenueCatSubscriptionGateway({
      apiKey: 'goog_key',
      purchases: mockedPurchases,
    });
    await gateway.getSnapshot();

    await gateway.purchase('monthly');

    expect(mockedPurchases.purchasePackage).toHaveBeenCalledWith(monthlyPackage);
  });

  it('maps store-sheet cancellation to cancelled without throwing', async () => {
    const gateway = createRevenueCatSubscriptionGateway({
      apiKey: 'goog_key',
      purchases: mockedPurchases,
    });
    await gateway.getSnapshot();
    mockedPurchases.purchasePackage.mockRejectedValue({
      code: PURCHASES_ERROR_CODE.PURCHASE_CANCELLED_ERROR,
      receipt: 'secret-receipt',
    });

    await expect(gateway.purchase('annual')).resolves.toEqual({ status: 'cancelled' });
  });

  it('sanitizes non-cancellation purchase errors', async () => {
    const gateway = createRevenueCatSubscriptionGateway({
      apiKey: 'goog_key',
      purchases: mockedPurchases,
    });
    await gateway.getSnapshot();
    mockedPurchases.purchasePackage.mockRejectedValue({
      code: 'network',
      message: 'receipt-token-customer-payload',
    });

    await expect(gateway.purchase('annual')).rejects.toThrow('subscription.errorGeneric');
    await expect(gateway.purchase('annual')).rejects.not.toThrow('receipt-token-customer-payload');
  });

  it('requires active premium after purchase', async () => {
    const gateway = createRevenueCatSubscriptionGateway({
      apiKey: 'goog_key',
      purchases: mockedPurchases,
    });
    await gateway.getSnapshot();
    mockedPurchases.purchasePackage.mockResolvedValue({ customerInfo: inactiveCustomer } as never);

    const result = await gateway.purchase('annual');

    expect(result.status).toBe('inactive');
    expect(result).toMatchObject({
      snapshot: {
        availability: 'inactive',
      },
    });
  });

  it('restores and returns the refreshed entitlement', async () => {
    const gateway = createRevenueCatSubscriptionGateway({
      apiKey: 'goog_key',
      purchases: mockedPurchases,
    });

    const result = await gateway.restore();

    expect(result.status).toBe('active');
    expect(result).toMatchObject({
      snapshot: {
        availability: 'active',
      },
    });
  });

  it('resets identity and logs out only after configuration', async () => {
    const unconfigured = createRevenueCatSubscriptionGateway({
      apiKey: '',
      purchases: mockedPurchases,
    });
    await unconfigured.reset();
    expect(mockedPurchases.logOut).not.toHaveBeenCalled();

    const configured = createRevenueCatSubscriptionGateway({
      apiKey: 'goog_key',
      purchases: mockedPurchases,
    });
    await configured.identify('uid-1');
    await configured.reset();

    expect(mockedPurchases.logOut).toHaveBeenCalledTimes(1);
  });

  it('removes the exact customer-info listener on unsubscribe', async () => {
    let sdkListener: ((customerInfo: typeof activeCustomer) => void) | undefined;
    mockedPurchases.addCustomerInfoUpdateListener.mockImplementation((listener) => {
      sdkListener = listener as unknown as typeof sdkListener;
    });
    const gateway = createRevenueCatSubscriptionGateway({
      apiKey: 'goog_key',
      purchases: mockedPurchases,
    });
    const domainListener = jest.fn();

    const unsubscribe = gateway.subscribe(domainListener);
    sdkListener?.(activeCustomer);
    await waitFor(() => {
      expect(domainListener).toHaveBeenCalledWith(
        expect.objectContaining({
          availability: 'active',
          plans: expect.objectContaining({
            annual: expect.objectContaining({
              availableForPurchase: true,
              localizedPrice: '₪150.00',
            }),
          }),
        }),
      );
    });
    unsubscribe();

    expect(mockedPurchases.removeCustomerInfoUpdateListener).toHaveBeenCalledWith(sdkListener);
  });
});
