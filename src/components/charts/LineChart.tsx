import React from 'react';
import {
  type GestureResponderEvent,
  type LayoutChangeEvent,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  Area,
  CartesianChart,
  Line,
  type ChartBounds,
  type PointsArray,
  type Scale,
} from 'victory-native';
import { LinearGradient, Path, Skia, vec, type SkPath } from '@shopify/react-native-skia';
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

interface LineChartProps {
  data: StatPoint[];
  height?: number;
  color?: string;
  interactive?: boolean;
  unit?: string;
  meanValue?: number | null;
  showValueLabels?: boolean;
}

export function LineChart({
  data,
  height = 150,
  color,
  interactive = true,
  unit,
  meanValue,
  showValueLabels = false,
}: LineChartProps) {
  const { colors } = useTheme();
  const chartColor = color ?? colors.primary;
  const chartData = React.useMemo(() => toChartData(data), [data]);
  const yTicks = React.useMemo(() => getYTicks(chartData, false), [chartData]);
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
    <View testID="line-chart-shell" style={[styles.chart, { height }]}>
      <View testID="line-chart-y-axis" style={styles.yAxis} pointerEvents="none">
        {yTicks.map((tick) => (
          <Text key={tick} style={[styles.yAxisLabel, { color: colors.textSecondary }]}>
            {formatAxisValue(tick)}
          </Text>
        ))}
      </View>
      <View
        testID="line-chart-touch-target"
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
          domainPadding={{ left: 12, right: 12, top: 12, bottom: 12 }}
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
              <Area
                points={points.value}
                y0={chartBounds.bottom}
                animate={{ type: 'spring', stiffness: 300, damping: 20 }}
                curveType="monotoneX"
              >
                <LinearGradient
                  start={vec(0, chartBounds.top)}
                  end={vec(0, chartBounds.bottom)}
                  colors={[`${chartColor}80`, `${chartColor}00`]}
                />
              </Area>
              <Line
                points={points.value}
                color={chartColor}
                strokeWidth={4}
                animate={{ type: 'spring', stiffness: 300, damping: 20 }}
                curveType="monotoneX"
                connectMissingData
              />
              <MeanLine
                value={meanValue}
                chartBounds={chartBounds}
                yScale={yScale}
                color={`${chartColor}99`}
              />
              <CirclePointPath points={points.value} color={chartColor} radius={5} />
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

interface CirclePointPathProps {
  points: PointsArray;
  color: string;
  radius: number;
}

function CirclePointPath({ points, color, radius }: CirclePointPathProps) {
  const path = React.useMemo(() => buildCirclePointPath(points, radius), [points, radius]);

  return <Path path={path} color={color} style="fill" />;
}

function buildCirclePointPath(points: PointsArray, radius: number): SkPath {
  const builder = Skia.PathBuilder.Make();

  points.forEach(({ x, y }) => {
    if (typeof y !== 'number') return;

    builder.addCircle(x, y, radius);
  });

  return builder.detach();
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
