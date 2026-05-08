import React from 'react';
import { ConnectionsListScreen } from '../screens/connections/ConnectionsListScreen';

export type ConnectionsStackParamList = {
  ConnectionsHome: undefined;
};

export function ConnectionsStack() {
  return <ConnectionsListScreen />;
}
