import React from 'react';
import {
  ScrollView,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import type { ProductWalkthroughStep } from './productWalkthroughStore';

interface UseProductWalkthroughScrollPreparationOptions {
  activeStep: ProductWalkthroughStep | null;
  eligibleSteps: readonly ProductWalkthroughStep[];
  isFocused: boolean;
  isPreparingStep: boolean;
  markStepPrepared: (step: ProductWalkthroughStep) => void;
  targetY: number | null;
}

interface PendingScroll {
  step: ProductWalkthroughStep;
  expectedY: number;
}

const POSITION_TOLERANCE = 1;

export function useProductWalkthroughScrollPreparation({
  activeStep,
  eligibleSteps,
  isFocused,
  isPreparingStep,
  markStepPrepared,
  targetY,
}: UseProductWalkthroughScrollPreparationOptions) {
  const scrollRef = React.useRef<ScrollView>(null);
  const currentScrollY = React.useRef(0);
  const pendingScroll = React.useRef<PendingScroll | null>(null);
  const [viewportHeight, setViewportHeight] = React.useState(0);
  const [contentHeight, setContentHeight] = React.useState(0);

  const completeIfAtExpectedPosition = React.useCallback(
    (scrollY: number) => {
      const pending = pendingScroll.current;
      if (
        !pending ||
        pending.step !== activeStep ||
        !isPreparingStep ||
        Math.abs(scrollY - pending.expectedY) > POSITION_TOLERANCE
      ) {
        return;
      }

      pendingScroll.current = null;
      markStepPrepared(pending.step);
    },
    [activeStep, isPreparingStep, markStepPrepared],
  );

  React.useEffect(() => {
    if (
      !isFocused ||
      !isPreparingStep ||
      !activeStep ||
      !eligibleSteps.includes(activeStep) ||
      targetY === null ||
      viewportHeight <= 0 ||
      contentHeight <= 0
    ) {
      return;
    }

    const maximumY = Math.max(0, contentHeight - viewportHeight);
    const expectedY = Math.min(Math.max(0, targetY), maximumY);
    pendingScroll.current = {
      step: activeStep,
      expectedY,
    };
    scrollRef.current?.scrollTo({ y: expectedY, animated: true });
    completeIfAtExpectedPosition(currentScrollY.current);
  }, [
    activeStep,
    completeIfAtExpectedPosition,
    contentHeight,
    eligibleSteps,
    isFocused,
    isPreparingStep,
    targetY,
    viewportHeight,
  ]);

  const onLayout = React.useCallback((event: LayoutChangeEvent) => {
    setViewportHeight(event.nativeEvent.layout.height);
  }, []);

  const onContentSizeChange = React.useCallback((_width: number, height: number) => {
    setContentHeight(height);
  }, []);

  const onScroll = React.useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const scrollY = event.nativeEvent.contentOffset.y;
      currentScrollY.current = scrollY;
      completeIfAtExpectedPosition(scrollY);
    },
    [completeIfAtExpectedPosition],
  );

  const onMomentumScrollEnd = React.useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const scrollY = event.nativeEvent.contentOffset.y;
      currentScrollY.current = scrollY;
      completeIfAtExpectedPosition(scrollY);
    },
    [completeIfAtExpectedPosition],
  );

  return {
    onContentSizeChange,
    onLayout,
    onMomentumScrollEnd,
    onScroll,
    scrollRef,
  };
}
