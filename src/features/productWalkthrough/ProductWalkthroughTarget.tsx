import React from 'react';
import { View, type LayoutChangeEvent, type ViewProps } from 'react-native';
import {
  useProductWalkthroughStore,
  type ProductWalkthroughTargetId,
} from './productWalkthroughStore';

interface ProductWalkthroughTargetProps extends ViewProps {
  targetId: ProductWalkthroughTargetId;
  refreshKey?: unknown;
  children: React.ReactNode;
}

export function ProductWalkthroughTarget({
  targetId,
  refreshKey,
  children,
  ...viewProps
}: ProductWalkthroughTargetProps) {
  const ref = React.useRef<View>(null);
  const registerTarget = useProductWalkthroughStore((state) => state.registerTarget);
  const clearTarget = useProductWalkthroughStore((state) => state.clearTarget);

  const measure = React.useCallback(() => {
    requestAnimationFrame(() => {
      ref.current?.measureInWindow((x, y, width, height) => {
        if (width > 0 && height > 0) {
          registerTarget(targetId, { x, y, width, height });
        }
      });
    });
  }, [registerTarget, targetId]);

  React.useEffect(() => {
    measure();
  }, [measure, refreshKey]);

  React.useEffect(() => () => clearTarget(targetId), [clearTarget, targetId]);

  const handleLayout = (event: LayoutChangeEvent) => {
    viewProps.onLayout?.(event);
    measure();
  };

  return (
    <View ref={ref} collapsable={false} {...viewProps} onLayout={handleLayout}>
      {children}
    </View>
  );
}
