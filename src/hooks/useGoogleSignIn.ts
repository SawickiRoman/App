import { useEffect } from 'react';
import * as Google from 'expo-auth-session/providers/google';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { signInGoogle } from '../services/auth';
import type { User } from 'firebase/auth';

// Required for expo-auth-session on Android
WebBrowser.maybeCompleteAuthSession();

export interface GoogleSignInConfig {
  webClientId?: string;
  androidClientId?: string;
  iosClientId?: string;
}

type GoogleSignInExtra = {
  googleWebClientId?: unknown;
  googleAndroidClientId?: unknown;
  googleIosClientId?: unknown;
};

type GoogleSignInPlatform = typeof Platform.OS;

function optionalString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value : undefined;
}

export function getGoogleSignInConfig(extra: GoogleSignInExtra): GoogleSignInConfig {
  return {
    webClientId: optionalString(extra.googleWebClientId),
    androidClientId: optionalString(extra.googleAndroidClientId),
    iosClientId: optionalString(extra.googleIosClientId),
  };
}

export function isGoogleSignInConfiguredForPlatform(
  config: GoogleSignInConfig,
  platform: GoogleSignInPlatform,
): boolean {
  if (!config.webClientId) {
    return false;
  }

  if (platform === 'android') {
    return Boolean(config.androidClientId);
  }

  if (platform === 'ios') {
    return Boolean(config.iosClientId);
  }

  return true;
}

const googleSignInConfig = getGoogleSignInConfig(Constants.expoConfig?.extra ?? {});

export function isGoogleSignInConfigured(): boolean {
  return isGoogleSignInConfiguredForPlatform(googleSignInConfig, Platform.OS);
}

/**
 * Hook that provides a Google Sign-In prompt and handles the Firebase credential exchange.
 * Returns { promptAsync, isLoading } — call promptAsync() from a button handler.
 */
export function useGoogleSignIn(onSuccess?: (user: User) => void, onError?: (err: Error) => void) {
  const [request, response, promptAsync] = Google.useIdTokenAuthRequest(googleSignInConfig);

  const isLoading = !!request && response === null;

  useEffect(() => {
    if (response?.type === 'success') {
      const idToken = response.params.id_token ?? response.authentication?.idToken;
      if (!idToken) {
        onError?.(new Error('Google sign-in did not return an id_token'));
        return;
      }
      signInGoogle(idToken)
        .then((user) => onSuccess?.(user))
        .catch((err: Error) => onError?.(err));
    } else if (response?.type === 'error') {
      onError?.(new Error(response.error?.message ?? 'Google sign-in cancelled'));
    }
  }, [response]); // eslint-disable-line react-hooks/exhaustive-deps

  return { promptAsync, isLoading: isLoading && !!request };
}
