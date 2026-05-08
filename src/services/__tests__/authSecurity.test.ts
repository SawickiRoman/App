const mockCallable = jest.fn();
const mockHttpsCallable = jest.fn<unknown, [unknown, string]>(() => mockCallable);
const mockGetFunctions = jest.fn<unknown, [unknown, string]>(() => ({ app: 'functions' }));

jest.mock('firebase/functions', () => ({
  getFunctions: (app: unknown, region: string) => mockGetFunctions(app, region),
  httpsCallable: (functions: unknown, name: string) => mockHttpsCallable(functions, name),
}));

jest.mock('expo-constants', () => ({
  sessionId: 'session-123',
  installationId: 'installation-123',
}));

jest.mock('../firebase', () => ({
  default: { name: '[DEFAULT]' },
  firestoreRegion: 'europe-west3',
}));

const { checkLoginAllowed, recordLoginFailure, recordLoginSuccess } =
  require('../authSecurity') as typeof import('../authSecurity');

describe('auth security login attempt telemetry', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('allows login precheck when the callable is not deployed', async () => {
    mockCallable.mockRejectedValueOnce(
      Object.assign(new Error('not-found'), {
        code: 'functions/not-found',
      }),
    );

    await expect(checkLoginAllowed('test@example.com')).resolves.toEqual({
      allowed: true,
      failCount15m: 0,
      failCount1h: 0,
    });
  });

  it('does not block login after success when the callable is unavailable', async () => {
    mockCallable.mockRejectedValueOnce(
      Object.assign(new Error('unavailable'), {
        code: 'functions/unavailable',
      }),
    );

    await expect(recordLoginSuccess('test@example.com')).resolves.toEqual({
      allowed: true,
      failCount15m: 0,
      failCount1h: 0,
    });
  });

  it('preserves rate-limit decisions from the callable', async () => {
    mockCallable.mockResolvedValueOnce({
      data: {
        allowed: false,
        failCount15m: 5,
        failCount1h: 5,
        verifyRequired: true,
      },
    });

    await expect(recordLoginFailure('test@example.com')).resolves.toEqual({
      allowed: false,
      failCount15m: 5,
      failCount1h: 5,
      verifyRequired: true,
    });
  });
});
