import React from 'react';
import { Linking } from 'react-native';
import { act, fireEvent, render } from '@testing-library/react-native';
import { ThemeProvider } from '../../../theme';
import { FeedbackScreen } from '../FeedbackScreen';

jest.mock('react-native-safe-area-context', () => {
  const React = require('react');

  return {
    SafeAreaView: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  };
});

describe('FeedbackScreen', () => {
  beforeEach(() => {
    jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  function renderScreen() {
    return render(
      <ThemeProvider>
        <FeedbackScreen
          navigation={{ goBack: jest.fn() } as never}
          route={{ key: 'Feedback', name: 'Feedback' }}
        />
      </ThemeProvider>,
    );
  }

  it('does not show duplicate Feedback or Feedback message text inside the form card', () => {
    const screen = renderScreen();

    expect(screen.queryByText('Feedback')).toBeNull();
    expect(screen.queryByText('Feedback message')).toBeNull();
    expect(screen.getByLabelText('Feedback message')).toBeTruthy();
  });

  it('limits feedback text to 500 characters', () => {
    const screen = renderScreen();
    const input = screen.getByLabelText('Feedback message');
    const longFeedback = 'a'.repeat(501);

    fireEvent.changeText(input, longFeedback);

    expect(input.props.value).toHaveLength(500);
    expect(screen.getByText('500/500')).toBeTruthy();
  });

  it('keeps Send disabled until feedback has non-whitespace text', () => {
    const screen = renderScreen();
    const sendButton = screen.getByLabelText('Send');

    expect(sendButton.props.accessibilityState.disabled).toBe(true);

    fireEvent.changeText(screen.getByLabelText('Feedback message'), '  Great app  ');

    expect(sendButton.props.accessibilityState.disabled).toBe(false);
  });

  it('sends feedback through the support email address', async () => {
    const screen = renderScreen();

    fireEvent.changeText(screen.getByLabelText('Feedback message'), 'Please add weekly charts.');
    await act(async () => {
      fireEvent.press(screen.getByText('Send'));
    });

    expect(Linking.openURL).toHaveBeenCalledWith(
      'mailto:gofit.supportemail@gmail.com?subject=GoFit%20feedback&body=Please%20add%20weekly%20charts.',
    );
  });
});
