import React from 'react';
import { render } from '@testing-library/react-native';
import { ThemeProvider } from '../../theme';
import { CaloriesDonut } from '../CaloriesDonut';

describe('CaloriesDonut', () => {
  it('shows remaining calories in the donut center', () => {
    const screen = render(
      <ThemeProvider>
        <CaloriesDonut eaten={600} target={2000} />
      </ThemeProvider>,
    );

    expect(screen.getByText('1400')).toBeTruthy();
    expect(screen.queryByText(/^600$/)).toBeNull();
    expect(screen.getByText('600 / 2000 kcal')).toBeTruthy();
  });

  it('shows consumed calories in the donut center after the target is exceeded', () => {
    const screen = render(
      <ThemeProvider>
        <CaloriesDonut eaten={2200} target={2000} />
      </ThemeProvider>,
    );

    expect(screen.getByText('2200')).toBeTruthy();
    expect(screen.queryByText(/^0$/)).toBeNull();
    expect(screen.queryByText('-200')).toBeNull();
  });
});
