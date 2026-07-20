import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import { ThemeProvider } from '../../../theme';
import i18n from '../../../i18n';
import en from '../../../i18n/en.json';
import ru from '../../../i18n/ru.json';
import he from '../../../i18n/he.json';
import { LoginScreen } from '../LoginScreen';
import { SignUpScreen } from '../SignUpScreen';

jest.mock('../../../hooks/useGoogleSignIn', () => ({
  isGoogleSignInConfigured: jest.fn(() => false),
  useGoogleSignIn: jest.fn(() => ({
    promptAsync: jest.fn(),
    isLoading: false,
    isReady: false,
  })),
}));

jest.mock('../../../services/auth', () => ({
  getUserProfile: jest.fn(),
  requiresEmailVerification: jest.fn(() => false),
  resolveSessionUserForAccess: jest.fn((user) => user),
  sendVerification: jest.fn(),
  signInEmail: jest.fn(),
  signUpEmail: jest.fn(),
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
  Ionicons: () => null,
}));

function renderWithTheme(element: React.ReactElement) {
  return render(<ThemeProvider>{element}</ThemeProvider>);
}

const screens = [
  {
    name: 'Login',
    render: () => (
      <LoginScreen
        navigation={{ navigate: jest.fn(), replace: jest.fn() } as never}
        route={{} as never}
      />
    ),
  },
  {
    name: 'Sign Up',
    render: () => (
      <SignUpScreen
        navigation={{ navigate: jest.fn(), replace: jest.fn() } as never}
        route={{ params: undefined } as never}
      />
    ),
  },
] as const;

describe('password fields', () => {
  afterEach(async () => {
    await i18n.changeLanguage('en');
  });

  it.each(screens)(
    '$name exposes an accessible control that shows and hides the password',
    ({ render: renderScreen }) => {
      const screen = renderWithTheme(renderScreen());
      const passwordInput = screen.getByLabelText('Password');

      expect(passwordInput.props.secureTextEntry).toBe(true);

      fireEvent.press(screen.getByRole('button', { name: 'Show password' }));

      expect(passwordInput.props.secureTextEntry).toBe(false);
      fireEvent.press(screen.getByRole('button', { name: 'Hide password' }));
      expect(passwordInput.props.secureTextEntry).toBe(true);
    },
  );

  it.each([
    ['en', en],
    ['ru', ru],
    ['he', he],
  ] as const)(
    'keeps the password toggle labels and all password requirements localized in %s',
    async (language, translations) => {
      await i18n.changeLanguage(language);
      const screen = renderWithTheme(
        <SignUpScreen
          navigation={{ navigate: jest.fn(), replace: jest.fn() } as never}
          route={{ params: undefined } as never}
        />,
      );

      expect(screen.getByRole('button', { name: translations.auth.showPassword })).toBeTruthy();
      fireEvent.press(screen.getByRole('button', { name: translations.auth.showPassword }));
      expect(screen.getByRole('button', { name: translations.auth.hidePassword })).toBeTruthy();

      expect(screen.getByText(translations.auth.passwordRequirementsTitle)).toBeTruthy();
      expect(screen.getByText(translations.auth.passwordRequirementLength)).toBeTruthy();
      expect(screen.getByText(translations.auth.passwordRequirementComplexity)).toBeTruthy();
      expect(screen.getByText(translations.auth.passwordRequirementEmail)).toBeTruthy();
      expect(screen.getByText(translations.auth.passwordRequirementBreachCheck)).toBeTruthy();
    },
  );

  it('keeps every password requirement visible after the user enters a password', () => {
    const screen = renderWithTheme(
      <SignUpScreen
        navigation={{ navigate: jest.fn(), replace: jest.fn() } as never}
        route={{ params: undefined } as never}
      />,
    );

    fireEvent.changeText(screen.getByLabelText('Password'), 'MyStrongPassword123!');

    expect(screen.getByText(en.auth.passwordRequirementsTitle)).toBeTruthy();
    expect(screen.getByText(en.auth.passwordRequirementLength)).toBeTruthy();
    expect(screen.getByText(en.auth.passwordRequirementComplexity)).toBeTruthy();
    expect(screen.getByText(en.auth.passwordRequirementEmail)).toBeTruthy();
    expect(screen.getByText(en.auth.passwordRequirementBreachCheck)).toBeTruthy();
  });
});
