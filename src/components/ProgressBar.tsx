import React from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { radius } from '../theme';
import { useTheme } from '../theme';

interface ProgressBarProps {
  progress: number;
}

export function ProgressBar({ progress }: ProgressBarProps) {
  const { colors } = useTheme();
  const animated = React.useRef(new Animated.Value(progress)).current;

  React.useEffect(() => {
    Animated.timing(animated, {
      toValue: progress,
      duration: 220,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [animated, progress]);

  const width = animated.interpolate({
    inputRange: [0, 1],
    outputRange: ['0%', '100%'],
  });

  return (
    <View style={[styles.track, { backgroundColor: colors.border }]}>
      <Animated.View style={[styles.fill, { backgroundColor: colors.primary, width }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    width: '100%',
    height: 8,
    borderRadius: radius.lg,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: radius.lg,
  },
});
