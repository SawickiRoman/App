import React from 'react';
import { Platform, Text, TouchableOpacity } from 'react-native';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import {
  GOOGLE_SIGN_IN_CONFIGURATION_ERROR_CODE,
  getGoogleSignInConfig,
  isGoogleSignInConfiguredForPlatform,
  normalizeGoogleSignInError,
  useGoogleSignIn,
} from '../useGoogleSignIn';

const mockUseIdTokenAuthRequest = jest.fn();
const mockSignInGoogle = jest.fn();
const mockNativeGoogleConfigure = jest.fn();
const mockNativeGoogleHasPlayServices = jest.fn();
const mockNativeGoogleSignIn = jest.fn();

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

jest.mock('@react-native-google-signin/google-signin', () => ({
  GoogleSignin: {
    configure: (...args: unknown[]) => mockNativeGoogleConfigure(...args),
    hasPlayServices: (...args: unknown[]) => mockNativeGoogleHasPlayServices(...args),
    signIn: (...args: unknown[]) => mockNativeGoogleSignIn(...args),
  },
  statusCodes: {
    IN_PROGRESS: 'IN_PROGRESS',
    PLAY_SERVICES_NOT_AVAILABLE: 'PLAY_SERVICES_NOT_AVAILABLE',
    SIGN_IN_CANCELLED: 'SIGN_IN_CANCELLED',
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
  const { isLoading, promptAsync } = useGoogleSignIn(onSuccess, onError);

  return (
    <>
      <Text>{isLoading ? 'loading' : 'idle'}</Text>
      <TouchableOpacity
        accessibilityRole="button"
        onPress={() => void promptAsync().catch((err: Error) => onError?.(err))}
      >
        <Text>Start Google</Text>
      </TouchableOpacity>
    </>
  );
}

describe('Google sign-in config', () => {
  const originalPlatform = Platform.OS;

  function setPlatform(os: typeof Platform.OS) {
    Object.defineProperty(Platform, 'OS', {
      configurable: true,
      get: () => os,
    });
  }

  beforeEach(() => {
    setPlatform(originalPlatform);
    mockUseIdTokenAuthRequest.mockReset();
    mockSignInGoogle.mockReset();
    mockNativeGoogleConfigure.mockReset();
    mockNativeGoogleHasPlayServices.mockReset();
    mockNativeGoogleSignIn.mockReset();
  });

  afterAll(() => {
    setPlatform(originalPlatform);
  });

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

  it('keeps a prepared Google auth request idle before the user starts sign-in', () => {
    const promptAsync = jest.fn();
    mockUseIdTokenAuthRequest.mockReturnValueOnce([{ url: 'request' }, null, promptAsync]);

    const { getByText } = render(<GoogleSignInProbe />);

    expect(getByText('idle')).toBeTruthy();
  });

  it('shows loading only after the Google prompt is started', async () => {
    const promptAsync = jest.fn(() => new Promise(() => undefined));
    mockUseIdTokenAuthRequest.mockReturnValue([{ url: 'request' }, null, promptAsync]);

    const { getByRole, getByText } = render(<GoogleSignInProbe />);

    fireEvent.press(getByRole('button'));

    await waitFor(() => {
      expect(getByText('loading')).toBeTruthy();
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

  it('uses native Google Sign-In on Android and exchanges the returned ID token', async () => {
    setPlatform('android');
    const authSessionPromptAsync = jest.fn();
    const onSuccess = jest.fn();
    mockUseIdTokenAuthRequest.mockReturnValue([{ url: 'request' }, null, authSessionPromptAsync]);
    mockNativeGoogleHasPlayServices.mockResolvedValueOnce(true);
    mockNativeGoogleSignIn.mockResolvedValueOnce({
      type: 'success',
      data: {
        idToken: 'native-google-id-token',
      },
    });
    mockSignInGoogle.mockResolvedValueOnce({ uid: 'user-1' });

    const { getByRole } = render(<GoogleSignInProbe onSuccess={onSuccess} />);

    fireEvent.press(getByRole('button'));

    await waitFor(() => {
      expect(mockSignInGoogle).toHaveBeenCalledWith('native-google-id-token');
    });
    expect(onSuccess).toHaveBeenCalledWith({ uid: 'user-1' });
    expect(authSessionPromptAsync).not.toHaveBeenCalled();
  });

  it('configures native Google Sign-In with the web client ID only', async () => {
    setPlatform('android');
    mockUseIdTokenAuthRequest.mockReturnValue([{ url: 'request' }, null, jest.fn()]);
    mockNativeGoogleHasPlayServices.mockResolvedValueOnce(true);
    mockNativeGoogleSignIn.mockResolvedValueOnce({
      type: 'success',
      data: {
        idToken: 'native-google-id-token',
      },
    });
    mockSignInGoogle.mockResolvedValueOnce({ uid: 'user-1' });

    const { getByRole } = render(<GoogleSignInProbe />);

    fireEvent.press(getByRole('button'));

    await waitFor(() => {
      expect(mockNativeGoogleConfigure).toHaveBeenCalledWith({
        scopes: ['profile', 'email'],
        webClientId: 'web-client-id',
      });
    });
    expect(mockNativeGoogleConfigure).not.toHaveBeenCalledWith(
      expect.objectContaining({ androidClientId: expect.any(String) }),
    );
  });

  it('normalizes Android DEVELOPER_ERROR into a stable configuration error', () => {
    const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => undefined);

    const error = normalizeGoogleSignInError({
      code: 10,
      message: 'DEVELOPER_ERROR: Developer console is not set up correctly',
    });

    expect(error.name).toBe(GOOGLE_SIGN_IN_CONFIGURATION_ERROR_CODE);
    expect(error.message).toBe(GOOGLE_SIGN_IN_CONFIGURATION_ERROR_CODE);

    warnSpy.mockRestore();
  });

  it('passes normalized native configuration errors to the error callback', async () => {
    setPlatform('android');
    const onError = jest.fn();
    const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    mockUseIdTokenAuthRequest.mockReturnValue([{ url: 'request' }, null, jest.fn()]);
    mockNativeGoogleHasPlayServices.mockResolvedValueOnce(true);
    mockNativeGoogleSignIn.mockRejectedValueOnce({
      code: 'DEVELOPER_ERROR',
      message: 'DEVELOPER_ERROR',
    });

    const { getByRole } = render(<GoogleSignInProbe onError={onError} />);

    fireEvent.press(getByRole('button'));

    await waitFor(() => {
      expect(onError).toHaveBeenCalledWith(
        expect.objectContaining({
          message: GOOGLE_SIGN_IN_CONFIGURATION_ERROR_CODE,
          name: GOOGLE_SIGN_IN_CONFIGURATION_ERROR_CODE,
        }),
      );
    });

    warnSpy.mockRestore();
  });
});
