describe('initializeFirebaseAppCheck', () => {
  beforeEach(() => {
    jest.resetModules();
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.dontMock('react-native');
    jest.dontMock('expo-constants');
    jest.dontMock('firebase/app-check');
    jest.dontMock('@react-native-firebase/app');
    jest.dontMock('@react-native-firebase/app-check');
  });

  it('bridges native App Check tokens into the Firebase JS SDK custom provider', async () => {
    const warnSpy = jest.spyOn(console, 'warn').mockImplementation((message?: unknown) => {
      const text = typeof message === 'string' ? message : '';
      if (text.includes('React Native Firebase') || text.includes('getToken')) {
        throw new Error(text);
      }
    });
    const nativeApp = { name: '[DEFAULT]' };
    const webApp = { name: '[DEFAULT]' };
    const expiresAtSeconds = 1893456000;
    const nativeToken = `header.${btoa(JSON.stringify({ exp: expiresAtSeconds }))}.signature`;
    const nativeProvider = {
      configure: jest.fn(),
      getToken: jest.fn(async () => {
        throw new Error('provider placeholder should not be used for tokens');
      }),
    };
    const nativeAppCheck = { native: true };
    const getNativeAppCheckToken = jest.fn(async () => ({
      token: nativeToken,
    }));
    const getApp = jest.fn(() => nativeApp);
    const initializeNativeAppCheck = jest.fn(async () => nativeAppCheck);
    const initializeWebAppCheck = jest.fn((_app, options) => ({ web: true, options }));

    class MockCustomProvider {
      constructor(private readonly options: { getToken: () => Promise<unknown> }) {}

      getToken() {
        return this.options.getToken();
      }
    }

    jest.doMock('react-native', () => ({ Platform: { OS: 'android' } }));
    jest.doMock('expo-constants', () => ({
      expoConfig: {
        extra: {
          firebaseAppCheckDebugToken: 'debug-token',
        },
      },
    }));
    jest.doMock('firebase/app-check', () => ({
      CustomProvider: MockCustomProvider,
      initializeAppCheck: initializeWebAppCheck,
    }));
    jest.doMock('@react-native-firebase/app', () => ({ getApp }));
    jest.doMock('@react-native-firebase/app-check', () => ({
      ReactNativeFirebaseAppCheckProvider: jest.fn(() => nativeProvider),
      initializeAppCheck: initializeNativeAppCheck,
      getToken: getNativeAppCheckToken,
    }));

    const { initializeFirebaseAppCheck } =
      require('../firebaseAppCheck') as typeof import('../firebaseAppCheck');

    initializeFirebaseAppCheck(webApp as never);

    expect(nativeProvider.configure).toHaveBeenCalledWith({
      android: {
        provider: 'debug',
        debugToken: 'debug-token',
      },
      apple: {
        provider: 'debug',
        debugToken: 'debug-token',
      },
    });
    expect(initializeNativeAppCheck).toHaveBeenCalledWith(nativeApp, {
      provider: nativeProvider,
      isTokenAutoRefreshEnabled: true,
    });
    expect(initializeWebAppCheck).toHaveBeenCalledWith(webApp, {
      provider: expect.any(MockCustomProvider),
      isTokenAutoRefreshEnabled: true,
    });

    const provider = initializeWebAppCheck.mock.calls[0][1].provider as MockCustomProvider;
    await expect(provider.getToken()).resolves.toEqual({
      token: nativeToken,
      expireTimeMillis: 1893456000000,
    });
    expect(getNativeAppCheckToken).toHaveBeenCalledWith(nativeAppCheck, false);
    expect(nativeProvider.getToken).not.toHaveBeenCalled();
    expect(warnSpy).not.toHaveBeenCalled();
  });

  it('does not initialize native App Check on web', () => {
    const initializeWebAppCheck = jest.fn();

    jest.doMock('react-native', () => ({ Platform: { OS: 'web' } }));
    jest.doMock('expo-constants', () => ({ expoConfig: { extra: {} } }));
    jest.doMock('firebase/app-check', () => ({
      CustomProvider: jest.fn(),
      initializeAppCheck: initializeWebAppCheck,
    }));

    const { initializeFirebaseAppCheck } =
      require('../firebaseAppCheck') as typeof import('../firebaseAppCheck');

    expect(initializeFirebaseAppCheck({ name: '[DEFAULT]' } as never)).toBeNull();
    expect(initializeWebAppCheck).not.toHaveBeenCalled();
  });
});
