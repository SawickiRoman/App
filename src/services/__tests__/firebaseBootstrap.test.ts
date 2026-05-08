describe('firebase bootstrap', () => {
  beforeEach(() => {
    jest.resetModules();
  });

  afterEach(() => {
    jest.dontMock('expo-constants');
    jest.dontMock('firebase/app');
    jest.dontMock('firebase/auth');
    jest.dontMock('firebase/firestore');
    jest.dontMock('../firebaseAppCheck');
  });

  it('initializes App Check before Firestore so protected requests get tokens', () => {
    const order: string[] = [];
    const app = { name: '[DEFAULT]' };
    const initializeFirebaseAppCheck = jest.fn(() => {
      order.push('app-check');
      return {};
    });
    const initializeFirestore = jest.fn(() => {
      order.push('firestore');
      return {};
    });

    jest.doMock('expo-constants', () => ({
      expoConfig: {
        extra: {
          firebaseApiKey: 'api-key',
          firebaseAuthDomain: 'auth.example.test',
          firebaseProjectId: 'project-id',
          firebaseStorageBucket: 'bucket',
          firebaseMessagingSenderId: 'sender',
          firebaseAppId: 'app-id',
        },
      },
    }));
    jest.doMock('firebase/app', () => ({
      initializeApp: jest.fn(() => app),
      getApps: jest.fn(() => []),
    }));
    jest.doMock('firebase/auth', () => ({
      getAuth: jest.fn(() => ({})),
    }));
    jest.doMock('firebase/firestore', () => ({
      initializeFirestore,
      getFirestore: jest.fn(() => ({})),
    }));
    jest.doMock('../firebaseAppCheck', () => ({
      initializeFirebaseAppCheck,
    }));

    require('../firebase');

    expect(order).toEqual(['app-check', 'firestore']);
    expect(initializeFirebaseAppCheck).toHaveBeenCalledWith(app);
  });

  it('initializes React Native auth through the public Firebase Auth entrypoint', () => {
    const app = { name: '[DEFAULT]' };
    const initializeAuth = jest.fn(() => ({ auth: true }));
    const getReactNativePersistence = jest.fn(() => 'rn-persistence');

    jest.doMock('expo-constants', () => ({
      expoConfig: {
        extra: {
          firebaseApiKey: 'api-key',
          firebaseAuthDomain: 'auth.example.test',
          firebaseProjectId: 'project-id',
          firebaseStorageBucket: 'bucket',
          firebaseMessagingSenderId: 'sender',
          firebaseAppId: 'app-id',
        },
      },
    }));
    jest.doMock('firebase/app', () => ({
      initializeApp: jest.fn(() => app),
      getApps: jest.fn(() => []),
    }));
    jest.doMock('firebase/auth', () => ({
      getAuth: jest.fn(() => ({})),
      initializeAuth,
      getReactNativePersistence,
    }));
    jest.doMock('firebase/firestore', () => ({
      initializeFirestore: jest.fn(() => ({})),
      getFirestore: jest.fn(() => ({})),
    }));
    jest.doMock('../firebaseAppCheck', () => ({
      initializeFirebaseAppCheck: jest.fn(),
    }));
    jest.doMock(
      '@firebase/auth/dist/rn/index.js',
      () => {
        throw new Error('private @firebase/auth React Native subpath should not be imported');
      },
      { virtual: true },
    );

    require('../firebase');

    expect(getReactNativePersistence).toHaveBeenCalled();
    expect(initializeAuth).toHaveBeenCalledWith(app, { persistence: 'rn-persistence' });
  });
});
