import { setDoc } from 'firebase/firestore';
import { buildDayDocBasePatch, getDayDocRef } from './dayMeals';
import { updateCachedDay } from './offlineCache';

export async function addWaterToDay(
  uid: string,
  dateKey: string,
  amountMl: number,
): Promise<number> {
  const normalizedAmountMl = Math.max(1, Math.round(amountMl));

  await setDoc(getDayDocRef(uid, dateKey), buildDayDocBasePatch(dateKey, normalizedAmountMl), {
    merge: true,
  });
  await updateCachedDay(uid, dateKey, (current) => ({
    ...current,
    water_ml: current.water_ml + normalizedAmountMl,
  })).catch(() => undefined);

  return normalizedAmountMl;
}
