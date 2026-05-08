import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import { StyleSheet, View } from 'react-native';
import { ThemeProvider } from '../../../theme';
import { LineChart } from '../LineChart';

const mockBuilderAddCircle = jest.fn();
const mockDetach = jest.fn(() => ({}));
const mockCartesianProps = jest.fn();

jest.mock('victory-native', () => {
  const React = require('react');
  const { View } = require('react-native');

  return {
    CartesianChart: ({
      children,
      ...props
    }: {
      children: (args: unknown) => React.ReactNode;
      onChartBoundsChange?: (bounds: unknown) => void;
      onScaleChange?: (
        xScale: (value: number) => number,
        yScale: (value: number) => number,
      ) => void;
      [key: string]: unknown;
    }) => {
      mockCartesianProps(props);

      React.useEffect(() => {
        props.onChartBoundsChange?.({ left: 0, right: 100, top: 0, bottom: 100 });
        props.onScaleChange?.(
          (value: number) => value * 100,
          (value: number) => 100 - value,
        );
      }, []);

      return React.createElement(
        View,
        null,
        children({
          points: {
            value: [{ x: 50, y: 50, xValue: 0, yValue: 82.3 }],
          },
          chartBounds: { left: 0, right: 100, top: 0, bottom: 100 },
        }),
      );
    },
    Area: ({ children }: { children?: React.ReactNode }) =>
      React.createElement(View, { testID: 'line-chart-area' }, children),
    Line: () => React.createElement(View, { testID: 'line-chart-line' }),
    Scatter: () => {
      throw new Error('Victory Scatter uses deprecated SkPath.addCircle');
    },
  };
});

jest.mock('@shopify/react-native-skia', () => {
  const React = require('react');
  const { View } = require('react-native');

  return {
    LinearGradient: () => React.createElement(View, { testID: 'line-chart-gradient' }),
    Path: ({ children }: { children: React.ReactNode }) =>
      React.createElement(View, { testID: 'line-chart-point' }, children),
    Skia: {
      PathBuilder: {
        Make: () => ({
          addCircle: mockBuilderAddCircle,
          detach: mockDetach,
        }),
      },
    },
    vec: (x: number, y: number) => ({ x, y }),
  };
});

describe('LineChart', () => {
  beforeEach(() => {
    mockBuilderAddCircle.mockClear();
    mockDetach.mockClear();
    mockCartesianProps.mockClear();
  });

  it('renders a visible point when the series has one value', () => {
    const screen = render(
      <ThemeProvider>
        <LineChart data={[{ date: '2026-04-23', value: 82.3 }]} />
      </ThemeProvider>,
    );

    expect(screen.getByTestId('line-chart-line')).toBeTruthy();
    expect(screen.getByTestId('line-chart-point')).toBeTruthy();
    expect(mockBuilderAddCircle).toHaveBeenCalledWith(50, 50, 5);
    expect(mockDetach).toHaveBeenCalledTimes(1);
  });

  it('shows a y axis and selected point details', () => {
    const screen = render(
      <ThemeProvider>
        <LineChart data={[{ date: '2026-04-23', value: 82.3 }]} unit="kg" interactive />
      </ThemeProvider>,
    );

    expect(screen.getByText('82.8')).toBeTruthy();

    fireEvent(screen.getByTestId('line-chart-touch-target'), 'responderGrant', {
      nativeEvent: { locationX: 0 },
    });

    expect(screen.getByText('82.3 kg')).toBeTruthy();
    expect(screen.getByText('2026-04-23')).toBeTruthy();
  });

  it('formats x axis labels as dd-mm dates', () => {
    render(
      <ThemeProvider>
        <LineChart data={[{ date: '2026-04-23', value: 82.3 }]} />
      </ThemeProvider>,
    );

    const axisOptions = mockCartesianProps.mock.calls.at(-1)?.[0].axisOptions;

    expect(axisOptions.formatXLabel(0)).toBe('23-04');
  });

  it('renders value labels only when requested', () => {
    const screen = render(
      <ThemeProvider>
        <LineChart data={[{ date: '2026-04-23', value: 82.3 }]} showValueLabels />
      </ThemeProvider>,
    );

    expect(screen.getByTestId('chart-value-label')).toBeTruthy();

    const hiddenScreen = render(
      <ThemeProvider>
        <LineChart data={[{ date: '2026-04-23', value: 82.3 }]} />
      </ThemeProvider>,
    );

    expect(hiddenScreen.queryByTestId('chart-value-label')).toBeNull();
  });

  it('lets parent pressables handle taps when interaction is disabled', () => {
    const screen = render(
      <ThemeProvider>
        <LineChart data={[{ date: '2026-04-23', value: 82.3 }]} interactive={false} />
      </ThemeProvider>,
    );

    expect(screen.getByTestId('line-chart-touch-target').props.pointerEvents).toBe('none');
  });

  it('keeps the y axis close to the plot grid', () => {
    const screen = render(
      <ThemeProvider>
        <LineChart data={[{ date: '2026-04-23', value: 82.3 }]} />
      </ThemeProvider>,
    );

    expect(StyleSheet.flatten(screen.getByTestId('line-chart-shell').props.style)).toMatchObject({
      gap: 2,
    });
    expect(StyleSheet.flatten(screen.getByTestId('line-chart-y-axis').props.style)).toMatchObject({
      width: 32,
    });
    expect(mockCartesianProps).toHaveBeenLastCalledWith(
      expect.objectContaining({
        padding: expect.objectContaining({ left: 2 }),
      }),
    );
  });
});
