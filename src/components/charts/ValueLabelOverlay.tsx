import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { ChartBounds, Scale } from 'victory-native';
import type { ChartDatum } from './chartData';
import { formatValueLabel } from './chartData';

interface ValueLabelOverlayProps {
  data: ChartDatum[];
  height: number;
  chartBounds?: ChartBounds;
  xScale?: Scale;
  yScale?: Scale;
  color: string;
}

const LABEL_WIDTH = 44;
const LABEL_HEIGHT = 18;
const LABEL_GAP = 6;

export function ValueLabelOverlay({
  data,
  height,
  chartBounds,
  xScale,
  yScale,
  color,
}: ValueLabelOverlayProps) {
  if (!chartBounds || !xScale || !yScale || data.length === 0) {
    return null;
  }

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {data.map((point) => {
        const x = xScale(point.index);
        const y = yScale(point.value);

        return (
          <Text
            key={`${point.date}-${point.value}`}
            testID="chart-value-label"
            style={[
              styles.label,
              {
                color,
                left: clamp(x - LABEL_WIDTH / 2, chartBounds.left, chartBounds.right - LABEL_WIDTH),
                top: clamp(y - LABEL_HEIGHT - LABEL_GAP, 0, height - LABEL_HEIGHT),
              },
            ]}
          >
            {formatValueLabel(point.value)}
          </Text>
        );
      })}
    </View>
  );
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(value, max));
}

const styles = StyleSheet.create({
  label: {
    position: 'absolute',
    width: LABEL_WIDTH,
    height: LABEL_HEIGHT,
    textAlign: 'center',
    fontSize: 10,
    lineHeight: LABEL_HEIGHT,
    fontWeight: '800',
  },
});
