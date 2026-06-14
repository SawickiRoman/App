import React from 'react';
import { useIsFocused } from '@react-navigation/native';
import { View, type LayoutChangeEvent, type ViewProps } from 'react-native';
import {
  useProductWalkthroughStore,
  type ProductWalkthroughStep,
} from './productWalkthroughStore';

interface ProductWalkthroughPreparationBoundaryProps extends ViewProps {
  steps: readonly ProductWalkthroughStep[];
  children: React.ReactNode;
}

export function ProductWalkthroughPreparationBoundary({
  steps,
  children,
  onLayout,
  ...viewProps
}: ProductWalkthroughPreparationBoundaryProps) {
  const isFocused = useIsFocused();
  const hasLaidOut = React.useRef(false);
  const activeStep = useProductWalkthroughStore((state) => state.activeStep);
  const isPreparingStep = useProductWalkthroughStore((state) => state.isPreparingStep);
  const markStepPrepared = useProductWalkthroughStore((state) => state.markStepPrepared);

  const prepareIfReady = React.useCallback(() => {
    if (isFocused && hasLaidOut.current && activeStep && steps.includes(activeStep)) {
      markStepPrepared(activeStep);
    }
  }, [activeStep, isFocused, markStepPrepared, steps]);

  React.useEffect(() => {
    if (!isPreparingStep) return;
    const frame = requestAnimationFrame(prepareIfReady);
    return () => cancelAnimationFrame(frame);
  }, [isPreparingStep, prepareIfReady]);

  const handleLayout = (event: LayoutChangeEvent) => {
    hasLaidOut.current = true;
    onLayout?.(event);
    prepareIfReady();
  };

  return (
    <View {...viewProps} onLayout={handleLayout}>
      {children}
    </View>
  );
}
