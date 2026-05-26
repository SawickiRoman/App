/**
 * Auth service tests — Firebase is mocked so these run without network.
 */

// Mock Firebase modules before any imports
import * as FirebaseAuth from 'firebase/auth';
import * as Firestore from 'firebase/firestore';

const mockAsyncStorageState = new Map<string, string>();
const mockAsyncStorage = {
  getItem: jest.fn(async (key: string) => mockAsyncStorageState.get(key) ?? null),
  setItem: jest.fn(async (key: string, value: string) => {
    mockAsyncStorageState.set(key, value);
  }),
  removeItem: jest.fn(async (key: string) => {
    mockAsyncStorageState.delete(key);
  }),
  clear: jest.fn(async () => {
    mockAsyncStorageState.clear();
  }),
};

jest.mock('firebase/auth', () => ({
  createUserWithEmailAndPassword: jest.fn(),
  signInWithEmailAndPassword: jest.fn(),
  sendEmailVerification: jest.fn(),
  signInWithCredential: jest.fn(),
  GoogleAuthProvider: {
    credential: jest.fn(),
  },
  OAuthProvider: jest.fn().mockImplementation(() => ({
    credential: jest.fn(),
  })),
  signOut: jest.fn(),
  onAuthStateChanged: jest.fn(),
}));

jest.mock('firebase/firestore', () => ({
  doc: jest.fn(),
  setDoc: jest.fn(),
  getDoc: jest.fn(),
  serverTimestamp: jest.fn(() => 'TIMESTAMP'),
}));

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  ...mockAsyncStorage,
  default: mockAsyncStorage,
}));

jest.mock('expo-constants', () => ({
  expoConfig: {
    extra: {
      firebaseAuthDomain: 'gofit-app.firebaseapp.com',
    },
  },
}));

// Mock our firebase init module
jest.mock('../firebase', () => ({
  auth: { currentUser: null },
  db: {},
}));

const authModule = require('../auth') as typeof import('../auth');
const {
  refreshCurrentUser,
  rememberVerifiedPasswordUserOnDevice,
  requiresEmailVerification,
  resolveSessionUserForAccess,
  signUpEmail,
  signInEmail,
  sendVerification,
  signInWithGoogleCredential,
  signOutUser,
  createUserProfile,
} = authModule;

const mockSignUp = FirebaseAuth.createUserWithEmailAndPassword as jest.Mock;
const mockSignIn = FirebaseAuth.signInWithEmailAndPassword as jest.Mock;
const mockSendVerification = FirebaseAuth.sendEmailVerification as jest.Mock;
const mockSignInWithCredential = FirebaseAuth.signInWithCredential as jest.Mock;
const mockSignOut = FirebaseAuth.signOut as jest.Mock;
const mockSetDoc = Firestore.setDoc as jest.Mock;

const fakeUser = {
  uid: 'uid-123',
  email: 'test@example.com',
  emailVerified: false,
  providerData: [{ providerId: 'password' }],
  reload: jest.fn(),
};

beforeEach(() => {
  jest.clearAllMocks();
  void mockAsyncStorage.clear();
});

describe('signUpEmail', () => {
  it('calls createUserWithEmailAndPassword with email and password', async () => {
    mockSignUp.mockResolvedValueOnce({ user: fakeUser });
    await signUpEmail('test@example.com', 'password123');
    expect(mockSignUp).toHaveBeenCalledWith(expect.anything(), 'test@example.com', 'password123');
  });

  it('returns the created user', async () => {
    mockSignUp.mockResolvedValueOnce({ user: fakeUser });
    const user = await signUpEmail('test@example.com', 'password123');
    expect(user).toEqual(fakeUser);
  });

  it('throws when Firebase throws', async () => {
    mockSignUp.mockRejectedValueOnce(new Error('email-already-in-use'));
    await expect(signUpEmail('test@example.com', 'password123')).rejects.toThrow(
      'email-already-in-use',
    );
  });
});

describe('signInEmail', () => {
  it('calls signInWithEmailAndPassword with correct args', async () => {
    mockSignIn.mockResolvedValueOnce({ user: fakeUser });
    await signInEmail('test@example.com', 'password123');
    expect(mockSignIn).toHaveBeenCalledWith(expect.anything(), 'test@example.com', 'password123');
  });

  it('returns the signed-in user', async () => {
    mockSignIn.mockResolvedValueOnce({ user: fakeUser });
    const user = await signInEmail('test@example.com', 'password123');
    expect(user).toEqual(fakeUser);
  });
});

describe('sendVerification', () => {
  it('calls sendEmailVerification with the user and action code settings', async () => {
    mockSendVerification.mockResolvedValueOnce(undefined);
    await sendVerification(fakeUser as never);
    expect(mockSendVerification).toHaveBeenCalledWith(
      fakeUser,
      expect.objectContaining({
        handleCodeInApp: false,
      }),
    );
  });
});

describe('refreshCurrentUser', () => {
  it('reloads the user, refreshes the token, and returns a fresh object', async () => {
    const firebaseModule = jest.requireMock('../firebase') as {
      auth: { currentUser: typeof fakeUser | null };
    };
    const currentUser = {
      ...fakeUser,
      getIdToken: jest.fn().mockResolvedValueOnce('token'),
      reload: jest.fn().mockResolvedValueOnce(undefined),
    };

    firebaseModule.auth.currentUser = currentUser as never;

    const nextUser = await refreshCurrentUser();

    expect(currentUser.reload).toHaveBeenCalled();
    expect(currentUser.getIdToken).toHaveBeenCalledWith(true);
    expect(nextUser).toEqual(currentUser);
    expect(nextUser).not.toBe(currentUser);
  });
});

describe('resolveSessionUserForAccess', () => {
  it('allows a previously verified password user on this device when refresh is unavailable', async () => {
    const firebaseModule = jest.requireMock('../firebase') as {
      auth: { currentUser: typeof fakeUser | null };
    };
    const trustedUser = {
      ...fakeUser,
      uid: 'trusted-user',
      emailVerified: true,
    };
    const offlineUser = {
      ...fakeUser,
      uid: 'trusted-user',
      emailVerified: false,
      getIdToken: jest.fn().mockRejectedValueOnce(new Error('offline')),
      reload: jest.fn().mockRejectedValueOnce(new Error('offline')),
    };

    await rememberVerifiedPasswordUserOnDevice(trustedUser as never);
    firebaseModule.auth.currentUser = offlineUser as never;

    const nextUser = await resolveSessionUserForAccess(offlineUser as never);

    expect(nextUser.emailVerified).toBe(true);
    expect(nextUser).not.toBe(offlineUser);
  });

  it('keeps an unverified password user blocked when this device never saw verification', async () => {
    const firebaseModule = jest.requireMock('../firebase') as {
      auth: { currentUser: typeof fakeUser | null };
    };
    const offlineUser = {
      ...fakeUser,
      uid: 'new-user',
      emailVerified: false,
      getIdToken: jest.fn().mockRejectedValueOnce(new Error('offline')),
      reload: jest.fn().mockRejectedValueOnce(new Error('offline')),
    };

    firebaseModule.auth.currentUser = offlineUser as never;

    const nextUser = await resolveSessionUserForAccess(offlineUser as never);

    expect(nextUser.emailVerified).toBe(false);
    expect(nextUser).toBe(offlineUser);
  });
});

describe('requiresEmailVerification', () => {
  it('does not require email verification for Google provider users', () => {
    expect(
      requiresEmailVerification({
        ...fakeUser,
        emailVerified: false,
        providerData: [{ providerId: 'google.com' }],
      } as never),
    ).toBe(false);
  });
});

describe('signInWithGoogleCredential', () => {
  it('creates a GoogleAuthProvider credential and signs in', async () => {
    const fakeCredential = { providerId: 'google.com' };
    (FirebaseAuth.GoogleAuthProvider.credential as jest.Mock).mockReturnValueOnce(fakeCredential);
    mockSignInWithCredential.mockResolvedValueOnce({ user: fakeUser });

    await signInWithGoogleCredential('fake-id-token');

    expect(FirebaseAuth.GoogleAuthProvider.credential).toHaveBeenCalledWith('fake-id-token');
    expect(mockSignInWithCredential).toHaveBeenCalledWith(expect.anything(), fakeCredential);
  });
});

describe('signOutUser', () => {
  it('calls Firebase signOut', async () => {
    mockSignOut.mockResolvedValueOnce(undefined);
    await signOutUser();
    expect(mockSignOut).toHaveBeenCalled();
  });
});

describe('createUserProfile', () => {
  it('writes a Firestore doc with correct shape', async () => {
    mockSetDoc.mockResolvedValueOnce(undefined);
    (Firestore.doc as jest.Mock).mockReturnValueOnce({ path: 'users/uid-123' });

    await createUserProfile('uid-123', 'test@example.com', 'testuser');

    expect(mockSetDoc).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        nickname: 'testuser',
        email: 'test@example.com',
        onboardingComplete: false,
      }),
    );
  });
});
