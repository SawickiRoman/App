import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithCredential,
  GoogleAuthProvider,
  OAuthProvider,
  signOut,
  onAuthStateChanged,
  type User,
  type Unsubscribe,
} from 'firebase/auth';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { Platform } from 'react-native';
import { auth, db } from './firebase';

const USER_PROFILE_CACHE_PREFIX = 'gofit:user:';

/** Create account with email/password; returns the new Firebase User. */
export async function signUpEmail(email: string, password: string): Promise<User> {
  const { user } = await createUserWithEmailAndPassword(auth, email, password);
  return user;
}

/** Sign in with email/password; returns the Firebase User. */
export async function signInEmail(email: string, password: string): Promise<User> {
  const { user } = await signInWithEmailAndPassword(auth, email, password);
  return user;
}

/** Send an email-verification link to the given user. */
export async function sendVerification(user: User): Promise<void> {
  await sendEmailVerification(user);
}

/** Send a password-reset email to an existing account. */
export async function sendPasswordReset(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email);
}

/**
 * Sign in to Firebase using an ID token obtained from Google OAuth.
 * Call this after a successful expo-auth-session Google flow.
 */
export async function signInGoogle(idToken: string): Promise<User> {
  const credential = GoogleAuthProvider.credential(idToken);
  const { user } = await signInWithCredential(auth, credential);
  return user;
}

/**
 * Sign in to Firebase using Apple credentials (iOS only).
 * The nonce must match the sha256 of the nonce sent to Apple.
 *
 * On Android this is a no-op stub — the button is hidden at the UI level.
 */
export async function signInApple(identityToken: string, rawNonce: string): Promise<User> {
  if (Platform.OS === 'android') {
    throw new Error('Apple Sign-In is not available on Android');
  }
  const provider = new OAuthProvider('apple.com');
  const credential = provider.credential({ idToken: identityToken, rawNonce });
  const { user } = await signInWithCredential(auth, credential);
  return user;
}

/** Sign the current user out. */
export async function signOutSession(): Promise<void> {
  await signOut(auth);
}

/**
 * Subscribe to Firebase auth state changes.
 * Returns an unsubscribe function.
 */
export function onAuthChange(callback: (user: User | null) => void): Unsubscribe {
  return onAuthStateChanged(auth, callback);
}

/** Shape stored in Firestore users/{uid} */
export interface UserProfile {
  uid: string;
  nickname: string;
  email: string;
  createdAt: unknown; // Firestore server timestamp
  onboardingComplete: boolean;
}

async function writeUserProfileCache(uid: string, profile: UserProfile): Promise<void> {
  await AsyncStorage.setItem(`${USER_PROFILE_CACHE_PREFIX}${uid}`, JSON.stringify(profile));
}

/** Write the initial users/{uid} document after nickname selection. */
export async function createUserProfile(
  uid: string,
  email: string,
  nickname: string,
): Promise<void> {
  const ref = doc(db, 'users', uid);
  await setDoc(ref, {
    uid,
    nickname,
    email,
    createdAt: serverTimestamp(),
    onboardingComplete: false,
  } satisfies Omit<UserProfile, 'createdAt'> & { createdAt: unknown });

  await writeUserProfileCache(uid, {
    uid,
    nickname,
    email,
    createdAt: new Date().toISOString(),
    onboardingComplete: false,
  });
}

/** Read the top-level users/{uid} account document. */
export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  const ref = doc(db, 'users', uid);
  const snapshot = await getDoc(ref);

  if (!snapshot.exists()) {
    return null;
  }

  const profile = snapshot.data() as UserProfile;
  await writeUserProfileCache(uid, profile);
  return profile;
}

export async function getUserProfileWithCache(uid: string): Promise<UserProfile | null> {
  const cached = await AsyncStorage.getItem(`${USER_PROFILE_CACHE_PREFIX}${uid}`);

  if (cached) {
    void refreshUserProfileCache(uid).catch(() => undefined);
    return JSON.parse(cached) as UserProfile;
  }

  return refreshUserProfileCache(uid);
}

export async function refreshUserProfileCache(uid: string): Promise<UserProfile | null> {
  const profile = await getUserProfile(uid);

  if (!profile) {
    return null;
  }

  await writeUserProfileCache(uid, profile);
  return profile;
}

export async function patchUserProfileCache(
  uid: string,
  patch: Partial<UserProfile>,
): Promise<void> {
  const cached = await AsyncStorage.getItem(`${USER_PROFILE_CACHE_PREFIX}${uid}`);
  if (!cached) {
    return;
  }

  const current = JSON.parse(cached) as UserProfile;
  await writeUserProfileCache(uid, {
    ...current,
    ...patch,
  });
}

export async function refreshCurrentUser(): Promise<User | null> {
  if (!auth.currentUser) {
    return null;
  }

  await auth.currentUser.reload();
  return auth.currentUser;
}

export function requiresEmailVerification(user: User): boolean {
  const usesPasswordProvider = user.providerData.some(
    (provider) => provider.providerId === 'password',
  );

  return usesPasswordProvider && !user.emailVerified;
}

export const signInWithGoogleCredential = signInGoogle;
export const signOutUser = signOutSession;
