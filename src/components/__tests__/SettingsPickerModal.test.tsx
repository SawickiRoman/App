import React from 'react';
import { render } from '@testing-library/react-native';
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

describe('SettingsPickerModal', () => {
  beforeEach(() => {
    mockModal.mockClear();
  });

  it('uses the native bottom slide transition over a dimmed transparent backdrop', () => {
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
        animationType: 'slide',
        transparent: true,
        visible: true,
      }),
    );
  });
});
