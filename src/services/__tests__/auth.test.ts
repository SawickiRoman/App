/**
 * Auth service tests — Firebase is mocked so these run without network.
 */

// Mock Firebase modules before any imports
import * as FirebaseAuth from 'firebase/auth';
import * as Firestore from 'firebase/firestore';
import {
  signUpEmail,
  signInEmail,
  sendVerification,
  signInWithGoogleCredential,
  signOutUser,
  createUserProfile,
} from '../auth';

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

// Mock our firebase init module
jest.mock('../firebase', () => ({
  auth: { currentUser: null },
  db: {},
}));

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
  reload: jest.fn(),
};

beforeEach(() => {
  jest.clearAllMocks();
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
  it('calls sendEmailVerification with the user', async () => {
    mockSendVerification.mockResolvedValueOnce(undefined);
    await sendVerification(fakeUser as never);
    expect(mockSendVerification).toHaveBeenCalledWith(fakeUser);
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
