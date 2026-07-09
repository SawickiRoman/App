import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { ThemeProvider } from '../../../theme';
import { LoginScreen } from '../LoginScreen';
import { SignUpScreen } from '../SignUpScreen';
import { GOOGLE_SIGN_IN_CONFIGURATION_ERROR_CODE } from '../../../hooks/useGoogleSignIn';

const mockPromptAsync = jest.fn();
const mockUseGoogleSignIn = jest.fn();
const mockIsGoogleSignInConfigured = jest.fn();

jest.mock('../../../hooks/useGoogleSignIn', () => ({
  GOOGLE_SIGN_IN_CONFIGURATION_ERROR_CODE: 'GOOGLE_SIGN_IN_CONFIGURATION_ERROR',
  isGoogleSignInConfigured: () => mockIsGoogleSignInConfigured(),
  useGoogleSignIn: (...args: unknown[]) => mockUseGoogleSignIn(...args),
}));

jest.mock('../../../services/auth', () => ({
  getUserProfile: jest.fn(),
  signInEmail: jest.fn(),
  signUpEmail: jest.fn(),
  sendVerification: jest.fn(),
  requiresEmailVerification: jest.fn(() => false),
  resolveSessionUserForAccess: jest.fn((user) => user),
}));

jest.mock('../../../services/authSecurity', () => ({
  checkLoginAllowed: jest.fn(async () => ({ allowed: true })),
  getLoginAttemptMessage: jest.fn(() => undefined),
  recordLoginFailure: jest.fn(async () => ({ allowed: true })),
  recordLoginSuccess: jest.fn(async () => undefined),
}));

jest.mock('../../../utils/passwordPolicy', () => ({
  getPasswordStrengthScore: jest.fn(() => 4),
  validatePasswordPolicy: jest.fn(async () => ({ isValid: true })),
}));

jest.mock('@expo/vector-icons', () => ({
  FontAwesome: () => null,
}));

function renderWithTheme(element: React.ReactElement) {
  return render(<ThemeProvider>{element}</ThemeProvider>);
}

function setupBrokenGoogleSignIn() {
  mockIsGoogleSignInConfigured.mockReturnValue(true);
  mockPromptAsync.mockRejectedValue(
    Object.assign(new Error(GOOGLE_SIGN_IN_CONFIGURATION_ERROR_CODE), {
      name: GOOGLE_SIGN_IN_CONFIGURATION_ERROR_CODE,
    }),
  );
  mockUseGoogleSignIn.mockReturnValue({
    promptAsync: mockPromptAsync,
    isLoading: false,
    isReady: true,
  });
}

describe('Google auth fallback', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    setupBrokenGoogleSignIn();
  });

  it('disables Google login after an Android configuration error', async () => {
    const navigation = {
      navigate: jest.fn(),
      replace: jest.fn(),
    };

    const { getByRole, getByText } = renderWithTheme(
      <LoginScreen navigation={navigation as never} route={{} as never} />,
    );

    fireEvent.press(getByRole('button', { name: 'Continue with Google' }));

    await waitFor(() => {
      expect(
        getByText(
          'Google Sign-In is misconfigured for this Android build. Use email and password for now.',
        ),
      ).toBeTruthy();
    });
    expect(getByRole('button', { name: 'Continue with Google' }).props.accessibilityState).toEqual(
      { disabled: true },
    );
  });

  it('disables Google sign-up after an Android configuration error', async () => {
    const navigation = {
      navigate: jest.fn(),
      replace: jest.fn(),
    };

    const { getByRole, getByText } = renderWithTheme(
      <SignUpScreen
        navigation={navigation as never}
        route={{ params: undefined } as never}
      />,
    );

    fireEvent.press(getByRole('button', { name: 'Continue with Google' }));

    await waitFor(() => {
      expect(
        getByText(
          'Google Sign-In is misconfigured for this Android build. Use email and password for now.',
        ),
      ).toBeTruthy();
    });
    expect(getByRole('button', { name: 'Continue with Google' }).props.accessibilityState).toEqual(
      { disabled: true },
    );
  });
});
