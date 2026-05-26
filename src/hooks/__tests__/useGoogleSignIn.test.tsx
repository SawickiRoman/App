import React from 'react';
import { Text } from 'react-native';
import { render, waitFor } from '@testing-library/react-native';
import {
  getGoogleSignInConfig,
  isGoogleSignInConfiguredForPlatform,
  useGoogleSignIn,
} from '../useGoogleSignIn';

const mockUseIdTokenAuthRequest = jest.fn();
const mockSignInGoogle = jest.fn();

jest.mock('expo-auth-session/providers/google', () => ({
  useIdTokenAuthRequest: (...args: unknown[]) => mockUseIdTokenAuthRequest(...args),
}));

jest.mock('expo-web-browser', () => ({
  maybeCompleteAuthSession: jest.fn(),
}));

jest.mock('expo-constants', () => ({
  expoConfig: {
    extra: {
      googleWebClientId: 'web-client-id',
      googleAndroidClientId: 'android-client-id',
      googleIosClientId: 'ios-client-id',
    },
  },
}));

jest.mock('../../services/auth', () => ({
  signInGoogle: (...args: unknown[]) => mockSignInGoogle(...args),
}));

function GoogleSignInProbe({
  onSuccess,
  onError,
}: {
  onSuccess?: () => void;
  onError?: (err: Error) => void;
}) {
  const { isLoading } = useGoogleSignIn(onSuccess, onError);

  return <Text>{isLoading ? 'loading' : 'idle'}</Text>;
}

describe('Google sign-in config', () => {
  it('requires web plus android client IDs on Android', () => {
    const config = getGoogleSignInConfig({
      googleWebClientId: 'web-client-id',
      googleAndroidClientId: 'android-client-id',
    });

    expect(isGoogleSignInConfiguredForPlatform(config, 'android')).toBe(true);
    expect(
      isGoogleSignInConfiguredForPlatform({ ...config, androidClientId: undefined }, 'android'),
    ).toBe(false);
  });

  it('requires web plus iOS client IDs on iOS', () => {
    const config = getGoogleSignInConfig({
      googleWebClientId: 'web-client-id',
      googleIosClientId: 'ios-client-id',
    });

    expect(isGoogleSignInConfiguredForPlatform(config, 'ios')).toBe(true);
    expect(isGoogleSignInConfiguredForPlatform({ ...config, iosClientId: undefined }, 'ios')).toBe(
      false,
    );
  });

  it('loads an ID-token Google auth request for Firebase sign-in', () => {
    const promptAsync = jest.fn();
    mockUseIdTokenAuthRequest.mockReturnValueOnce([{ url: 'request' }, null, promptAsync]);

    render(<GoogleSignInProbe />);

    expect(mockUseIdTokenAuthRequest).toHaveBeenCalledWith({
      webClientId: 'web-client-id',
      androidClientId: 'android-client-id',
      iosClientId: 'ios-client-id',
    });
  });

  it('exchanges a successful Google ID token for a Firebase session', async () => {
    const onSuccess = jest.fn();
    mockUseIdTokenAuthRequest.mockReturnValueOnce([
      { url: 'request' },
      { type: 'success', params: { id_token: 'google-id-token' } },
      jest.fn(),
    ]);
    mockSignInGoogle.mockResolvedValueOnce({ uid: 'user-1' });

    render(<GoogleSignInProbe onSuccess={onSuccess} />);

    await waitFor(() => {
      expect(mockSignInGoogle).toHaveBeenCalledWith('google-id-token');
    });
    expect(onSuccess).toHaveBeenCalledWith({ uid: 'user-1' });
  });
});
