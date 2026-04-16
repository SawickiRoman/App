import React from 'react';
import { I18nManager, StyleSheet, View, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../theme';

interface ScreenProps {
  children: React.ReactNode;
  style?: ViewStyle;
  edges?: ('top' | 'bottom' | 'left' | 'right')[];
  noPadding?: boolean;
}

export function Screen({
  children,
  style,
  edges = ['top', 'bottom'],
  noPadding = false,
}: ScreenProps) {
  const { colors } = useTheme();
  const direction = I18nManager.isRTL ? 'rtl' : 'ltr';

  return (
    <SafeAreaView
      edges={edges}
      style={[styles.safe, { backgroundColor: colors.background, direction }]}
    >
      <View style={[styles.inner, !noPadding && styles.padding, { direction }, style]}>
        {children}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  inner: {
    flex: 1,
  },
  padding: {
    paddingHorizontal: 16,
  },
});
