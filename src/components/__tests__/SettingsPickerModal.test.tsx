import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import { PanResponder } from 'react-native';
import { ThemeProvider } from '../../theme';
import { SettingsPickerModal } from '../SettingsPickerModal';

const mockModal = jest.fn(
  ({
    children,
    visible,
  }: {
    children: React.ReactNode;
    visible: boolean;
    animationType?: string;
    transparent?: boolean;
  }) => (visible ? <>{children}</> : null),
);

jest.mock('react-native/Libraries/Modal/Modal', () => ({
  __esModule: true,
  default: (props: {
    children: React.ReactNode;
    visible: boolean;
    animationType?: string;
    transparent?: boolean;
  }) => mockModal(props),
}));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ bottom: 0 }),
}));

describe('SettingsPickerModal', () => {
  beforeEach(() => {
    mockModal.mockClear();
  });

  it('uses the shared bottom-sheet transition over a transparent native modal', () => {
    render(
      <ThemeProvider>
        <SettingsPickerModal
          onClose={jest.fn()}
          onSelect={jest.fn()}
          options={[{ label: 'Light', value: 'light' }]}
          selectedValue="light"
          title="Appearance"
          visible
        />
      </ThemeProvider>,
    );

    expect(mockModal).toHaveBeenCalledWith(
      expect.objectContaining({
        animationType: 'none',
        transparent: true,
        visible: true,
      }),
    );
  });

  it('cancels through the backdrop, Android close request, and swipe-down without selecting', () => {
    const onClose = jest.fn();
    const onSelect = jest.fn();
    let panConfig: Parameters<typeof PanResponder.create>[0] | undefined;
    const panSpy = jest.spyOn(PanResponder, 'create').mockImplementation((config) => {
      panConfig = config;
      return { panHandlers: {} } as never;
    });

    const screen = render(
      <ThemeProvider>
        <SettingsPickerModal
          onClose={onClose}
          onSelect={onSelect}
          options={[{ label: 'Light', value: 'light' }]}
          selectedValue="light"
          title="Appearance"
          visible
        />
      </ThemeProvider>,
    );

    fireEvent.press(screen.getByTestId('app-bottom-sheet-backdrop'));
    const modalProps = mockModal.mock.calls.at(-1)?.[0] as unknown as {
      onRequestClose: () => void;
    };
    modalProps.onRequestClose();
    panConfig?.onPanResponderRelease?.({} as never, { dy: 73, vy: 0 } as never);

    expect(onClose).toHaveBeenCalledTimes(3);
    expect(onSelect).not.toHaveBeenCalled();
    panSpy.mockRestore();
  });
});
