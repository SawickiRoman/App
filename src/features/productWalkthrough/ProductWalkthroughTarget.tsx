import React from 'react';
import { View, type LayoutChangeEvent, type ViewProps } from 'react-native';
import { useProductWalkthroughHostMeasurement } from './ProductWalkthroughHost';
import {
  PRODUCT_WALKTHROUGH_STEPS,
  useProductWalkthroughStore,
  type ProductWalkthroughTargetId,
} from './productWalkthroughStore';

interface ProductWalkthroughTargetProps extends ViewProps {
  targetId: ProductWalkthroughTargetId;
  refreshKey?: unknown;
  children: React.ReactNode;
}

let nextOwnerEpoch = 0;

export function ProductWalkthroughTarget({
  targetId,
  refreshKey,
  children,
  testID = `walkthrough-target-${targetId}`,
  ...viewProps
}: ProductWalkthroughTargetProps) {
  const ref = React.useRef<View>(null);
  const ownerEpoch = React.useRef(++nextOwnerEpoch).current;
  const ownerId = React.useRef(`walkthrough-target-${ownerEpoch}`).current;
  const isMounted = React.useRef(true);
  const animationFrame = React.useRef<number | null>(null);
  const measurementRequest = React.useRef(0);
  const measureRelativeToHost = useProductWalkthroughHostMeasurement();
  const activeStep = useProductWalkthroughStore((state) => state.activeStep);
  const generation = useProductWalkthroughStore((state) => state.measurementGeneration);
  const isPreparingStep = useProductWalkthroughStore((state) => state.isPreparingStep);
  const registerTarget = useProductWalkthroughStore((state) => state.registerTarget);
  const clearTarget = useProductWalkthroughStore((state) => state.clearTarget);
  const isActiveTarget =
    activeStep !== null && PRODUCT_WALKTHROUGH_STEPS[activeStep].targetId === targetId;

  const measure = React.useCallback(() => {
    if (
      !measureRelativeToHost ||
      isPreparingStep ||
      (!isActiveTarget && targetId !== 'dashboard-overview')
    ) {
      return;
    }
    if (animationFrame.current !== null) cancelAnimationFrame(animationFrame.current);
    const request = ++measurementRequest.current;

    animationFrame.current = requestAnimationFrame(() => {
      animationFrame.current = null;
      const target = ref.current;
      if (!target || !isMounted.current) return;
      measureRelativeToHost(target, (layout) => {
        if (
          isMounted.current &&
          request === measurementRequest.current &&
          layout.width > 0 &&
          layout.height > 0
        ) {
          registerTarget(targetId, ownerId, ownerEpoch, generation, layout);
        }
      });
    });
  }, [
    generation,
    isActiveTarget,
    isPreparingStep,
    measureRelativeToHost,
    ownerId,
    ownerEpoch,
    registerTarget,
    targetId,
  ]);

  React.useEffect(() => {
    measure();
  }, [measure, refreshKey]);

  React.useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
      measurementRequest.current += 1;
      if (animationFrame.current !== null) cancelAnimationFrame(animationFrame.current);
      clearTarget(targetId, ownerId);
    };
  }, [clearTarget, ownerId, targetId]);

  const handleLayout = (event: LayoutChangeEvent) => {
    viewProps.onLayout?.(event);
    measure();
  };

  return (
    <View ref={ref} collapsable={false} {...viewProps} testID={testID} onLayout={handleLayout}>
      {children}
    </View>
  );
}
