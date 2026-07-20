import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';
import { ThemeProvider } from '../../theme';
import { AppConfirmDialog } from '../AppConfirmDialog';

const mockModal = jest.fn(
  ({ children, visible }: { children: React.ReactNode; visible: boolean }) =>
    visible ? <>{children}</> : null,
);

jest.mock('react-native/Libraries/Modal/Modal', () => ({
  __esModule: true,
  default: (props: { children: React.ReactNode; visible: boolean }) => mockModal(props),
}));

function createDeferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((resolvePromise) => {
    resolve = resolvePromise;
  });
  return { promise, resolve };
}

describe('AppConfirmDialog', () => {
  beforeEach(() => {
    mockModal.mockClear();
  });

  it('treats a backdrop tap and the system close request as cancellation', () => {
    const onClose = jest.fn();
    const onConfirm = jest.fn();
    const screen = render(
      <ThemeProvider>
        <AppConfirmDialog
          body="This action cannot be undone."
          cancelLabel="Cancel"
          onClose={onClose}
          primaryAction={{ label: 'Delete', onPress: onConfirm, role: 'destructive' }}
          title="Delete dish?"
          visible
        />
      </ThemeProvider>,
    );

    fireEvent.press(screen.getByTestId('app-confirm-backdrop'));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();

    const modalProps = mockModal.mock.calls.at(-1)?.[0] as unknown as {
      onRequestClose: () => void;
    };
    modalProps.onRequestClose();
    expect(onClose).toHaveBeenCalledTimes(2);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('does not invoke a destructive action twice while it is pending', async () => {
    const pending = createDeferred();
    const onConfirm = jest.fn(() => pending.promise);
    const screen = render(
      <ThemeProvider>
        <AppConfirmDialog
          cancelLabel="Cancel"
          onClose={jest.fn()}
          primaryAction={{ label: 'Delete', onPress: onConfirm, role: 'destructive' }}
          title="Delete dish?"
          visible
        />
      </ThemeProvider>,
    );

    const confirmButton = screen.getByRole('button', { name: 'Delete' });
    fireEvent.press(confirmButton);
    fireEvent.press(confirmButton);
    expect(onConfirm).toHaveBeenCalledTimes(1);

    await act(async () => {
      pending.resolve();
      await pending.promise;
    });
  });
});
