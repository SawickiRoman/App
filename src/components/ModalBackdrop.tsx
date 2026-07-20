import React from 'react';
import { Animated, Pressable, StyleSheet } from 'react-native';

interface ModalBackdropProps {
  visible: boolean;
  onPress: () => void;
  progress: Animated.Value;
  testID?: string;
}

export const MODAL_TRANSITION_DURATION_MS = 180;

/**
 * Keeps the native Modal mounted for the exit animation and exposes the single
 * progress value shared by its backdrop and surface.
 */
export function useModalTransition(visible: boolean) {
  const [isMounted, setIsMounted] = React.useState(visible);
  // Always begin at zero so an initially-visible controlled modal still enters
  // through the same transition as one opened after its first render.
  const progress = React.useRef(new Animated.Value(0)).current;

  React.useEffect(() => {
    if (visible) {
      setIsMounted(true);
    }

    const animation = Animated.timing(progress, {
      toValue: visible ? 1 : 0,
      duration: MODAL_TRANSITION_DURATION_MS,
      useNativeDriver: true,
    });
    animation.start(({ finished }) => {
      if (finished && !visible) {
        setIsMounted(false);
      }
    });

    return () => animation.stop();
  }, [progress, visible]);

  return { isMounted, progress };
}

export function ModalBackdrop({ visible, onPress, progress, testID }: ModalBackdropProps) {
  return (
    <Animated.View
      pointerEvents={visible ? 'box-none' : 'none'}
      style={[styles.backdrop, { opacity: progress }]}
    >
      <Pressable
        accessible={false}
        disabled={!visible}
        onPress={onPress}
        style={StyleSheet.absoluteFill}
        testID={testID}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.42)',
  },
});
