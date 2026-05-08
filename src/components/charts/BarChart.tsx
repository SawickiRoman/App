import React from 'react';
import {
  type GestureResponderEvent,
  type LayoutChangeEvent,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  CartesianChart,
  Line,
  type ChartBounds,
  type PointsArray,
  type Scale,
} from 'victory-native';
import {
  LinearGradient,
  Path,
  Skia,
  vec,
  type NonUniformRRect,
  type SkPath,
} from '@shopify/react-native-skia';
import { useTheme } from '../../theme';
import type { StatPoint } from '../../services/stats';
import {
  formatAxisValue,
  formatDetailValue,
  getYTicks,
  toChartData,
  type ChartDatum,
} from './chartData';
import {
  CHART_AXIS_GAP,
  CHART_GRID_LEFT_PADDING,
  CHART_GRID_RIGHT_PADDING,
  CHART_GRID_VERTICAL_PADDING,
  CHART_Y_AXIS_WIDTH,
} from './chartLayout';
import { ValueLabelOverlay } from './ValueLabelOverlay';

interface BarChartProps {
  data: StatPoint[];
  height?: number;
  color?: string;
  interactive?: boolean;
  unit?: string;
  meanValue?: number | null;
  showValueLabels?: boolean;
}

export function BarChart({
  data,
  height = 150,
  color,
  interactive = true,
  unit,
  meanValue,
  showValueLabels = false,
}: BarChartProps) {
  const { colors } = useTheme();
  const chartColor = color ?? colors.secondary;
  const chartData = React.useMemo(() => toChartData(data), [data]);
  const yTicks = React.useMemo(() => getYTicks(chartData, true), [chartData]);
  const [selectedIndex, setSelectedIndex] = React.useState<number | null>(null);
  const [chartWidth, setChartWidth] = React.useState(0);
  const [scaleState, setScaleState] = React.useState<ChartScaleState>({});
  const selectedPoint = selectedIndex === null ? null : (chartData[selectedIndex] ?? null);

  const handleLayout = React.useCallback((event: LayoutChangeEvent) => {
    setChartWidth(event.nativeEvent.layout.width);
  }, []);

  const handleChartBoundsChange = React.useCallback((chartBounds: ChartBounds) => {
    setScaleState((current) => ({ ...current, chartBounds }));
  }, []);

  const handleScaleChange = React.useCallback((xScale: Scale, yScale: Scale) => {
    setScaleState((current) => ({ ...current, xScale, yScale }));
  }, []);

  const selectNearestPoint = React.useCallback(
    (event: GestureResponderEvent) => {
      if (!interactive || chartData.length === 0) {
        return;
      }

      const width = Math.max(chartWidth, 1);
      const relativeX = Math.max(0, Math.min(event.nativeEvent.locationX, width));
      const index = Math.round((relativeX / width) * (chartData.length - 1));
      setSelectedIndex(index);
    },
    [chartData.length, chartWidth, interactive],
  );

  if (chartData.length === 0) {
    return <View style={[styles.chart, { height }]} />;
  }

  return (
    <View testID="bar-chart-shell" style={[styles.chart, { height }]}>
      <View testID="bar-chart-y-axis" style={styles.yAxis} pointerEvents="none">
        {yTicks.map((tick) => (
          <Text key={tick} style={[styles.yAxisLabel, { color: colors.textSecondary }]}>
            {formatAxisValue(tick)}
          </Text>
        ))}
      </View>
      <View
        testID="bar-chart-touch-target"
        pointerEvents={interactive ? 'auto' : 'none'}
        style={[styles.plotArea, { borderLeftColor: colors.border }]}
        onLayout={handleLayout}
        onStartShouldSetResponder={() => interactive}
        onMoveShouldSetResponder={() => interactive}
        onResponderGrant={selectNearestPoint}
        onResponderMove={selectNearestPoint}
        onResponderRelease={selectNearestPoint}
        onResponderTerminate={() => setSelectedIndex(null)}
      >
        <CartesianChart<ChartDatum, 'index', 'value'>
          data={chartData}
          xKey="index"
          yKeys={['value']}
          padding={{
            left: CHART_GRID_LEFT_PADDING,
            right: CHART_GRID_RIGHT_PADDING,
            top: CHART_GRID_VERTICAL_PADDING,
            bottom: CHART_GRID_VERTICAL_PADDING,
          }}
          domainPadding={{ left: 14, right: 14, top: 12, bottom: 8 }}
          axisOptions={{
            font: null,
            lineColor: `${colors.border}55`,
            labelColor: colors.textSecondary,
            tickCount: { x: Math.min(chartData.length, 4), y: 3 },
            formatXLabel: (index) => chartData[Number(index)]?.label ?? '',
            formatYLabel: (value) => `${Math.round(Number(value))}`,
          }}
          onChartBoundsChange={showValueLabels ? handleChartBoundsChange : undefined}
          onScaleChange={showValueLabels ? handleScaleChange : undefined}
        >
          {({ points, chartBounds, yScale }) => (
            <>
              <RoundedBarPath points={points.value} chartBounds={chartBounds} yScale={yScale}>
                <LinearGradient
                  start={vec(0, chartBounds.bottom)}
                  end={vec(0, chartBounds.top)}
                  colors={[`${chartColor}30`, chartColor]}
                />
              </RoundedBarPath>
              <MeanLine
                value={meanValue}
                chartBounds={chartBounds}
                yScale={yScale}
                color={`${chartColor}99`}
              />
            </>
          )}
        </CartesianChart>
        {showValueLabels ? (
          <ValueLabelOverlay
            data={chartData}
            height={height}
            chartBounds={scaleState.chartBounds}
            xScale={scaleState.xScale}
            yScale={scaleState.yScale}
            color={colors.textPrimary}
          />
        ) : null}
        {selectedPoint ? (
          <View
            pointerEvents="none"
            style={[
              styles.detailBubble,
              { backgroundColor: colors.surfaceElevated, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.detailValue, { color: colors.textPrimary }]}>
              {formatDetailValue(selectedPoint.value, unit)}
            </Text>
            <Text style={[styles.detailDate, { color: colors.textSecondary }]}>
              {selectedPoint.date}
            </Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

interface MeanLineProps {
  value?: number | null;
  chartBounds: ChartBounds;
  yScale?: Scale;
  color: string;
}

interface ChartScaleState {
  chartBounds?: ChartBounds;
  xScale?: Scale;
  yScale?: Scale;
}

function MeanLine({ value, chartBounds, yScale, color }: MeanLineProps) {
  if (typeof value !== 'number' || !Number.isFinite(value) || !yScale) {
    return null;
  }

  const y = yScale(value);
  const points = [
    { x: chartBounds.left, y, xValue: 0, yValue: value },
    { x: chartBounds.right, y, xValue: 1, yValue: value },
  ];

  return <Line points={points} color={color} strokeWidth={1} curveType="linear" />;
}

interface RoundedBarPathProps {
  points: PointsArray;
  chartBounds: ChartBounds;
  yScale?: Scale;
  children: React.ReactNode;
}

function RoundedBarPath({ points, chartBounds, yScale, children }: RoundedBarPathProps) {
  const path = React.useMemo(
    () => buildRoundedBarPath(points, chartBounds, yScale),
    [chartBounds, points, yScale],
  );

  return (
    <Path path={path} style="fill">
      {children}
    </Path>
  );
}

function buildRoundedBarPath(
  points: PointsArray,
  chartBounds: ChartBounds,
  yScale?: Scale,
): SkPath {
  const builder = Skia.PathBuilder.Make();
  const barWidth = getBarWidth(points, chartBounds);
  const baseline = yScale ? yScale(0) : chartBounds.bottom;

  points.forEach(({ x, y, yValue }) => {
    if (typeof y !== 'number') return;

    const top = Math.min(y, baseline);
    const height = Math.abs(baseline - y);
    if (height <= 0 || barWidth <= 0) return;

    builder.addRRect(createBarRRect(x - barWidth / 2, top, barWidth, height, Number(yValue)));
  });

  return builder.detach();
}

function getBarWidth(points: PointsArray, chartBounds: ChartBounds): number {
  if (points.length === 0) return 0;

  const domainWidth = chartBounds.right - chartBounds.left;
  const denominator = points.length - 1 <= 0 ? points.length : points.length - 1;

  return ((1 - 0.25) * domainWidth) / denominator;
}

function createBarRRect(
  x: number,
  y: number,
  width: number,
  height: number,
  yValue: number,
): NonUniformRRect {
  const corners =
    yValue < 0
      ? { topLeft: 2, topRight: 2, bottomLeft: 6, bottomRight: 6 }
      : { topLeft: 6, topRight: 6, bottomLeft: 2, bottomRight: 2 };

  return {
    rect: { x, y, width, height },
    topLeft: radius(corners.topLeft, width, height),
    topRight: radius(corners.topRight, width, height),
    bottomRight: radius(corners.bottomRight, width, height),
    bottomLeft: radius(corners.bottomLeft, width, height),
  };
}

function radius(value: number, width: number, height: number) {
  const radius = Math.max(0, Math.min(value, width / 2, height / 2));
  return { x: radius, y: radius };
}

const styles = StyleSheet.create({
  chart: {
    width: '100%',
    flexDirection: 'row',
    gap: CHART_AXIS_GAP,
  },
  yAxis: {
    width: CHART_Y_AXIS_WIDTH,
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    paddingVertical: 8,
  },
  yAxisLabel: {
    fontSize: 11,
    fontWeight: '700',
  },
  plotArea: {
    flex: 1,
    borderLeftWidth: StyleSheet.hairlineWidth,
    position: 'relative',
  },
  detailBubble: {
    position: 'absolute',
    top: 6,
    right: 6,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  detailValue: {
    fontSize: 13,
    fontWeight: '800',
  },
  detailDate: {
    fontSize: 11,
    fontWeight: '700',
  },
});
