import React from 'react';
import { Linking } from 'react-native';
import { act, fireEvent, render } from '@testing-library/react-native';
import { ThemeProvider } from '../../../theme';
import { FeedbackScreen } from '../FeedbackScreen';
import { submitFeedback } from '../../../services/feedback';

jest.mock('react-native-safe-area-context', () => {
  const React = require('react');

  return {
    SafeAreaView: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  };
});

jest.mock('../../../services/feedback', () => ({
  submitFeedback: jest.fn(async () => undefined),
}));

const mockSubmitFeedback = submitFeedback as jest.Mock;

describe('FeedbackScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    mockSubmitFeedback.mockResolvedValue(undefined);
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

  it('submits feedback in-app and does not open a mail client', async () => {
    const screen = renderScreen();

    fireEvent.changeText(screen.getByLabelText('Feedback message'), 'Please add weekly charts.');
    await act(async () => {
      fireEvent.press(screen.getByText('Send'));
    });

    expect(mockSubmitFeedback).toHaveBeenCalledWith('Please add weekly charts.');
    expect(Linking.openURL).not.toHaveBeenCalled();
    expect(screen.getByText('Thanks. Your feedback was sent.')).toBeTruthy();
    expect(screen.getByLabelText('Feedback message').props.value).toBe('');
  });

  it('shows an in-screen error when feedback submission fails', async () => {
    mockSubmitFeedback.mockRejectedValueOnce(new Error('offline'));
    const screen = renderScreen();

    fireEvent.changeText(screen.getByLabelText('Feedback message'), 'Please add weekly charts.');
    await act(async () => {
      fireEvent.press(screen.getByText('Send'));
    });

    expect(screen.getByText('Something went wrong. Please try again.')).toBeTruthy();
    expect(Linking.openURL).not.toHaveBeenCalled();
  });
});
