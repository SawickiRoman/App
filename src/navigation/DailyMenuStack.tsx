import React from 'react';
import { DailyMenuScreen } from '../screens/dailyMenu/DailyMenuScreen';

export type DailyMenuStackParamList = {
  DailyMenuHome: undefined;
};

export function DailyMenuStack() {
  return <DailyMenuScreen />;
}
