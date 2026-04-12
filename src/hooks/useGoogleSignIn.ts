import { useEffect } from 'react';
import * as Google from 'expo-auth-session/providers/google';
import * as WebBrowser from 'expo-web-browser';
import Constants from 'expo-constants';
import { signInGoogle } from '../services/auth';

// Required for expo-auth-session on Android
WebBrowser.maybeCompleteAuthSession();

const webClientId = Constants.expoConfig?.extra?.googleWebClientId as string | undefined;

/**
 * Hook that provides a Google Sign-In prompt and handles the Firebase credential exchange.
 * Returns { promptAsync, isLoading } — call promptAsync() from a button handler.
 */
export function useGoogleSignIn(onSuccess?: () => void, onError?: (err: Error) => void) {
  const [request, response, promptAsync] = Google.useAuthRequest({
    webClientId,
  });

  const isLoading = !!request && response === null;

  useEffect(() => {
    if (response?.type === 'success') {
      const idToken = response.params.id_token ?? response.authentication?.idToken;
      if (!idToken) {
        onError?.(new Error('Google sign-in did not return an id_token'));
        return;
      }
      signInGoogle(idToken)
        .then(() => onSuccess?.())
        .catch((err: Error) => onError?.(err));
    } else if (response?.type === 'error') {
      onError?.(new Error(response.error?.message ?? 'Google sign-in cancelled'));
    }
  }, [response]); // eslint-disable-line react-hooks/exhaustive-deps

  return { promptAsync, isLoading: isLoading && !!request };
}
