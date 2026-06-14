import React from 'react';
import { StyleSheet, View, type View as ViewType } from 'react-native';
import type { ProductWalkthroughTargetLayout } from './productWalkthroughStore';

type MeasurementCallback = (layout: ProductWalkthroughTargetLayout) => void;

const ProductWalkthroughHostContext = React.createContext<
  ((target: ViewType, callback: MeasurementCallback) => void) | null
>(null);

export function ProductWalkthroughHost({ children }: React.PropsWithChildren) {
  const hostRef = React.useRef<View>(null);

  const measureRelativeToHost = React.useCallback((target: ViewType, callback: MeasurementCallback) => {
    hostRef.current?.measureInWindow((hostX, hostY) => {
      target.measureInWindow((x, y, width, height) => {
        callback({ x: x - hostX, y: y - hostY, width, height });
      });
    });
  }, []);

  return (
    <ProductWalkthroughHostContext.Provider value={measureRelativeToHost}>
      <View ref={hostRef} collapsable={false} style={styles.host}>
        {children}
      </View>
    </ProductWalkthroughHostContext.Provider>
  );
}

export function useProductWalkthroughHostMeasurement() {
  return React.useContext(ProductWalkthroughHostContext);
}

const styles = StyleSheet.create({
  host: {
    flex: 1,
  },
});
