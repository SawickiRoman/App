import React from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';

import { SubscriptionPaywallModal } from './SubscriptionPaywallModal';
import { useSubscription } from './SubscriptionProvider';

export function SubscriptionGate({ children }: { children: React.ReactNode }) {
  const subscription = useSubscription();
  const blocked =
    !subscription.developmentBypassActive &&
    (subscription.status === 'checking' ||
      subscription.status === 'inactive' ||
      subscription.status === 'unavailable');

  React.useEffect(() => {
    if (!blocked) {
      return undefined;
    }

    const subscription = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => subscription.remove();
  }, [blocked]);

  return (
    <View style={styles.container}>
      <View
        importantForAccessibility={blocked ? 'no-hide-descendants' : 'auto'}
        pointerEvents={blocked ? 'none' : 'auto'}
        style={styles.container}
        testID="subscription-gate-content"
      >
        {children}
      </View>
      {blocked ? <SubscriptionPaywallModal /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
});
