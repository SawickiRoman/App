import React from 'react';
import {
  Animated,
  KeyboardAvoidingView,
  Modal,
  PanResponder,
  Platform,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme';
import { radius, spacing } from '../theme/tokens';
import { ModalBackdrop, useModalTransition } from './ModalBackdrop';

export interface AppBottomSheetProps {
  visible: boolean;
  onClose: () => void;
  children: React.ReactNode;
  contentStyle?: StyleProp<ViewStyle>;
  enableSwipeDown?: boolean;
  testID?: string;
}

const SWIPE_CLOSE_DISTANCE = 72;

export function AppBottomSheet({
  visible,
  onClose,
  children,
  contentStyle,
  enableSwipeDown = true,
  testID,
}: AppBottomSheetProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { isMounted, progress } = useModalTransition(visible);
  const swipeOffset = React.useRef(new Animated.Value(0)).current;
  const entranceOffset = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [32, 0],
  });

  const panResponder = React.useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, gesture) =>
          enableSwipeDown &&
          visible &&
          gesture.dy > 8 &&
          Math.abs(gesture.dy) > Math.abs(gesture.dx),
        onPanResponderMove: (_, gesture) => {
          swipeOffset.setValue(Math.max(0, gesture.dy));
        },
        onPanResponderRelease: (_, gesture) => {
          if (gesture.dy > SWIPE_CLOSE_DISTANCE || gesture.vy > 0.75) {
            swipeOffset.setValue(0);
            onClose();
            return;
          }
          Animated.timing(swipeOffset, {
            toValue: 0,
            duration: 140,
            useNativeDriver: true,
          }).start();
        },
        onPanResponderTerminate: () => {
          Animated.timing(swipeOffset, {
            toValue: 0,
            duration: 140,
            useNativeDriver: true,
          }).start();
        },
      }),
    [enableSwipeDown, onClose, swipeOffset, visible],
  );

  return (
    <Modal animationType="none" onRequestClose={onClose} transparent visible={isMounted}>
      <View accessibilityViewIsModal style={styles.container}>
        <ModalBackdrop
          onPress={onClose}
          progress={progress}
          testID={`${testID ?? 'app-bottom-sheet'}-backdrop`}
          visible={visible}
        />
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.sheetWrap}
        >
          <Animated.View
            {...panResponder.panHandlers}
            pointerEvents={visible ? 'auto' : 'none'}
            style={[
              styles.sheet,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                paddingBottom: insets.bottom + spacing.lg,
                opacity: progress,
                transform: [{ translateY: Animated.add(entranceOffset, swipeOffset) }],
              },
              contentStyle,
            ]}
            testID={testID}
          >
            <View style={[styles.handle, { backgroundColor: colors.border }]} />
            {children}
          </Animated.View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'flex-end' },
  sheetWrap: { justifyContent: 'flex-end' },
  sheet: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingTop: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  handle: {
    alignSelf: 'center',
    borderRadius: 2,
    height: 4,
    marginBottom: spacing.md,
    width: 36,
  },
});
