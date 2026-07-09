import { useCallback, useEffect, useState } from 'react';
import * as Google from 'expo-auth-session/providers/google';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { GoogleSignin } from '@react-native-google-signin/google-signin';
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

export const GOOGLE_SIGN_IN_CONFIGURATION_ERROR_CODE = 'GOOGLE_SIGN_IN_CONFIGURATION_ERROR';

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

function shouldUseNativeGoogleSignIn(): boolean {
  return Platform.OS === 'android';
}

function configureNativeGoogleSignIn(config: GoogleSignInConfig): void {
  logNativeGoogleSignInConfiguration(config);
  GoogleSignin.configure({
    scopes: ['profile', 'email'],
    webClientId: config.webClientId,
  });
}

function logNativeGoogleSignInConfiguration(config: GoogleSignInConfig): void {
  if (!__DEV__) {
    return;
  }

  console.info('Google Sign-In Android config', {
    packageName: Constants.expoConfig?.android?.package,
    hasWebClientId: Boolean(config.webClientId),
    hasAndroidClientId: Boolean(config.androidClientId),
    webClientIdHasGoogleSuffix: config.webClientId?.endsWith('.apps.googleusercontent.com'),
  });
}

function getGoogleSignInNativeErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }

  if (typeof error === 'object' && error !== null && 'message' in error) {
    const message = (error as { message?: unknown }).message;
    return typeof message === 'string' ? message : '';
  }

  return typeof error === 'string' ? error : '';
}

function getGoogleSignInNativeErrorCode(error: unknown): string | number | undefined {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const code = (error as { code?: unknown }).code;
    return typeof code === 'string' || typeof code === 'number' ? code : undefined;
  }

  return undefined;
}

export function isGoogleSignInConfigurationError(error: unknown): boolean {
  const code = getGoogleSignInNativeErrorCode(error);
  const message = getGoogleSignInNativeErrorMessage(error);

  return (
    code === 10 ||
    code === '10' ||
    code === 'DEVELOPER_ERROR' ||
    message.includes('DEVELOPER_ERROR') ||
    message.includes('Developer console is not set up correctly')
  );
}

export function normalizeGoogleSignInError(error: unknown): Error {
  if (!isGoogleSignInConfigurationError(error)) {
    return error instanceof Error ? error : new Error('Google sign-in failed');
  }

  const normalizedError = new Error(GOOGLE_SIGN_IN_CONFIGURATION_ERROR_CODE);
  normalizedError.name = GOOGLE_SIGN_IN_CONFIGURATION_ERROR_CODE;

  if (__DEV__) {
    console.warn(
      'Google Sign-In DEVELOPER_ERROR usually means the installed Android build package/SHA does not match Firebase or Google Cloud OAuth configuration.',
    );
  }

  return normalizedError;
}

/**
 * Hook that provides a Google Sign-In prompt and handles the Firebase credential exchange.
 * Returns { promptAsync, isLoading } — call promptAsync() from a button handler.
 */
export function useGoogleSignIn(onSuccess?: (user: User) => void, onError?: (err: Error) => void) {
  const [request, response, authSessionPromptAsync] =
    Google.useIdTokenAuthRequest(googleSignInConfig);
  const [isPrompting, setIsPrompting] = useState(false);
  const useNativeGoogleSignIn = shouldUseNativeGoogleSignIn();

  const wrappedPromptAsync = useCallback(
    async (...args: Parameters<typeof authSessionPromptAsync>) => {
      setIsPrompting(true);
      try {
        if (useNativeGoogleSignIn) {
          configureNativeGoogleSignIn(googleSignInConfig);
          await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
          const result = await GoogleSignin.signIn();

          if (result.type !== 'success') {
            return result;
          }

          const idToken = result.data.idToken;

          if (!idToken) {
            throw new Error('Google sign-in did not return an id_token');
          }

          const user = await signInGoogle(idToken);
          onSuccess?.(user);

          return {
            type: 'success',
            params: { id_token: idToken },
          };
        }

        const result = await authSessionPromptAsync(...args);

        if (result.type !== 'success') {
          setIsPrompting(false);
        }

        return result;
      } catch (err) {
        const normalizedError = normalizeGoogleSignInError(err);
        setIsPrompting(false);
        throw normalizedError;
      } finally {
        if (useNativeGoogleSignIn) {
          setIsPrompting(false);
        }
      }
    },
    [authSessionPromptAsync, onSuccess, useNativeGoogleSignIn],
  );

  useEffect(() => {
    if (response?.type === 'success') {
      const idToken = response.params.id_token ?? response.authentication?.idToken;
      if (!idToken) {
        setIsPrompting(false);
        onError?.(new Error('Google sign-in did not return an id_token'));
        return;
      }
      signInGoogle(idToken)
        .then((user) => onSuccess?.(user))
        .catch((err: Error) => onError?.(err))
        .finally(() => setIsPrompting(false));
    } else if (response?.type === 'error') {
      setIsPrompting(false);
      onError?.(new Error(response.error?.message ?? 'Google sign-in cancelled'));
    }
  }, [response]); // eslint-disable-line react-hooks/exhaustive-deps

  return {
    promptAsync: wrappedPromptAsync,
    isLoading: isPrompting,
    isReady: useNativeGoogleSignIn ? isGoogleSignInConfigured() : !!request,
  };
}
