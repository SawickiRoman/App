import type { NativeStackNavigationOptions } from '@react-navigation/native-stack';

export const smoothTransitionDurationMs = 180;

export const smoothStackTransitionOptions = {
  animation: 'slide_from_right',
  animationDuration: smoothTransitionDurationMs,
} satisfies NativeStackNavigationOptions;
