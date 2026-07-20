import React from 'react';
import { KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import { act, cleanup, render } from '@testing-library/react-native';
import { ThemeProvider } from '../../../theme';
import { NicknamePromptScreen } from '../NicknamePromptScreen';
import { useAuthStore } from '../../../store/authStore';

const originalPlatformOsDescriptor = Object.getOwnPropertyDescriptor(Platform, 'OS');

jest.mock('../../../services/auth', () => ({
  createUserProfile: jest.fn(),
}));

describe('NicknamePromptScreen keyboard layout', () => {
  beforeEach(() => {
    act(() => {
      useAuthStore.setState({
        user: { uid: 'user-1', email: 'alex@example.com' } as never,
        profile: null,
        currentProfile: null,
        settings: null,
        isHydrating: false,
      });
    });
  });

  afterEach(() => {
    cleanup();
    act(() => {
      useAuthStore.getState().reset();
    });
    if (originalPlatformOsDescriptor) {
      Object.defineProperty(Platform, 'OS', originalPlatformOsDescriptor);
    }
    jest.restoreAllMocks();
  });

  it('uses an Android keyboard-avoiding container with scrollable, tappable content', () => {
    Object.defineProperty(Platform, 'OS', { configurable: true, value: 'android' });
    const screen = render(
      <ThemeProvider>
        <NicknamePromptScreen navigation={{} as never} route={{} as never} />
      </ThemeProvider>,
    );
    const keyboardAvoidingView = screen.UNSAFE_getByType(KeyboardAvoidingView);
    const scrollView = screen.UNSAFE_getByType(ScrollView);

    expect(keyboardAvoidingView.props.behavior).toBe('height');
    expect(keyboardAvoidingView.props.style).toMatchObject({ flex: 1 });
    expect(scrollView.props.keyboardShouldPersistTaps).toBe('handled');
    expect(scrollView.props.contentContainerStyle).toMatchObject({ flexGrow: 1 });
  });
});
