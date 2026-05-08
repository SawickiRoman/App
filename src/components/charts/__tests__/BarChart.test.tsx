import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import { StyleSheet, View } from 'react-native';
import { ThemeProvider } from '../../../theme';
import { BarChart } from '../BarChart';

const mockBuilderAddRRect = jest.fn();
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
            value: [{ x: 50, y: 40, xValue: 0, yValue: 60 }],
          },
          chartBounds: { left: 0, right: 100, top: 0, bottom: 100 },
          yScale: () => 100,
        }),
      );
    },
    Bar: () => {
      throw new Error('Victory Bar uses deprecated SkPath.addRRect');
    },
  };
});

jest.mock('@shopify/react-native-skia', () => {
  const React = require('react');
  const { View } = require('react-native');

  return {
    LinearGradient: () => React.createElement(View, { testID: 'bar-chart-gradient' }),
    Path: ({ children }: { children: React.ReactNode }) =>
      React.createElement(View, { testID: 'bar-chart-path' }, children),
    Skia: {
      PathBuilder: {
        Make: () => ({
          addRRect: mockBuilderAddRRect,
          detach: mockDetach,
        }),
      },
    },
    vec: (x: number, y: number) => ({ x, y }),
  };
});

describe('BarChart', () => {
  beforeEach(() => {
    mockBuilderAddRRect.mockClear();
    mockDetach.mockClear();
    mockCartesianProps.mockClear();
  });

  it('renders rounded bars without using victory-native Bar', () => {
    const screen = render(
      <ThemeProvider>
        <BarChart data={[{ date: '2026-04-23', value: 60 }]} />
      </ThemeProvider>,
    );

    expect(screen.getByTestId('bar-chart-path')).toBeTruthy();
    expect(screen.getByTestId('bar-chart-gradient')).toBeTruthy();
    expect(mockBuilderAddRRect).toHaveBeenCalledTimes(1);
    expect(mockDetach).toHaveBeenCalledTimes(1);
  });

  it('shows a y axis and selected bar details', () => {
    const screen = render(
      <ThemeProvider>
        <BarChart data={[{ date: '2026-04-23', value: 60 }]} unit="kcal" interactive />
      </ThemeProvider>,
    );

    expect(screen.getByText('30')).toBeTruthy();

    fireEvent(screen.getByTestId('bar-chart-touch-target'), 'responderGrant', {
      nativeEvent: { locationX: 0 },
    });

    expect(screen.getByText('60 kcal')).toBeTruthy();
    expect(screen.getByText('2026-04-23')).toBeTruthy();
  });

  it('formats x axis labels as dd-mm dates', () => {
    render(
      <ThemeProvider>
        <BarChart data={[{ date: '2026-04-23', value: 60 }]} />
      </ThemeProvider>,
    );

    const axisOptions = mockCartesianProps.mock.calls.at(-1)?.[0].axisOptions;

    expect(axisOptions.formatXLabel(0)).toBe('23-04');
  });

  it('renders value labels only when requested', () => {
    const screen = render(
      <ThemeProvider>
        <BarChart data={[{ date: '2026-04-23', value: 60 }]} showValueLabels />
      </ThemeProvider>,
    );

    expect(screen.getByTestId('chart-value-label')).toBeTruthy();

    const hiddenScreen = render(
      <ThemeProvider>
        <BarChart data={[{ date: '2026-04-23', value: 60 }]} />
      </ThemeProvider>,
    );

    expect(hiddenScreen.queryByTestId('chart-value-label')).toBeNull();
  });

  it('lets parent pressables handle taps when interaction is disabled', () => {
    const screen = render(
      <ThemeProvider>
        <BarChart data={[{ date: '2026-04-23', value: 60 }]} interactive={false} />
      </ThemeProvider>,
    );

    expect(screen.getByTestId('bar-chart-touch-target').props.pointerEvents).toBe('none');
  });

  it('keeps the y axis close to the plot grid', () => {
    const screen = render(
      <ThemeProvider>
        <BarChart data={[{ date: '2026-04-23', value: 60 }]} />
      </ThemeProvider>,
    );

    expect(StyleSheet.flatten(screen.getByTestId('bar-chart-shell').props.style)).toMatchObject({
      gap: 2,
    });
    expect(StyleSheet.flatten(screen.getByTestId('bar-chart-y-axis').props.style)).toMatchObject({
      width: 32,
    });
    expect(mockCartesianProps).toHaveBeenLastCalledWith(
      expect.objectContaining({
        padding: expect.objectContaining({ left: 2 }),
      }),
    );
  });
});
