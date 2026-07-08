import { useAuthStore } from '../authStore';

describe('auth store entitlement state', () => {
  afterEach(() => {
    useAuthStore.getState().reset();
  });

  it('stores entitlement as app-wide auth state', () => {
    useAuthStore.getState().setEntitlement({
      status: 'tester',
      source: 'manual_tester',
      productId: null,
      purchaseTokenHash: null,
      expiresAtMillis: null,
      expiresAt: null,
    });

    expect(useAuthStore.getState().entitlement).toEqual({
      status: 'tester',
      source: 'manual_tester',
      productId: null,
      purchaseTokenHash: null,
      expiresAtMillis: null,
      expiresAt: null,
    });
  });

  it('clears entitlement during reset', () => {
    useAuthStore.setState({
      entitlement: {
        status: 'premium',
        source: 'google_play',
        productId: 'premium_monthly',
        purchaseTokenHash: 'token-hash',
        expiresAtMillis: 4102444800000,
        expiresAt: '2099-01-01T00:00:00.000Z',
      },
    });

    useAuthStore.getState().reset();

    expect(useAuthStore.getState().entitlement).toBeNull();
  });
});
