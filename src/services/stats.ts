import { format, subDays } from 'date-fns';
import {
  collection,
  doc,
  documentId,
  endAt,
  getDoc,
  getDocs,
  orderBy,
  query,
  startAt,
  type DocumentData,
  type QueryConstraint,
  type QuerySnapshot,
} from 'firebase/firestore';
import { db } from './firebase';
import { getWeightHistory } from './weights';
import type {
  HealthSampleDoc,
  UserDayDoc,
  UserMealEntry,
  UserProfileCurrentDoc,
} from '../types/firestore';
import { roundWeightKg } from '../utils/goals';

export type StatsPeriod = '7d' | '30d' | '90d' | '1y' | 'all';

export interface StatPoint {
  date: string;
  value: number;
}

export interface StatsDateRange {
  fromDate: string | null;
  toDate: string;
}

export interface CalorieDayHistoryEntry {
  date: string;
  calories: number;
  meals: UserMealEntry[];
}

const PERIOD_DAYS: Record<Exclude<StatsPeriod, 'all'>, number> = {
  '7d': 7,
  '30d': 30,
  '90d': 90,
  '1y': 365,
};

export function getStatsDateRange(period: StatsPeriod, now = new Date()): StatsDateRange {
  const toDate = format(now, 'yyyy-MM-dd');

  if (period === 'all') {
    return {
      fromDate: null,
      toDate,
    };
  }

  return {
    fromDate: format(subDays(now, PERIOD_DAYS[period] - 1), 'yyyy-MM-dd'),
    toDate,
  };
}

export async function getWeightSeries(
  uid: string,
  fromDate: string | null,
  toDate: string,
): Promise<StatPoint[]> {
  const points = (await getWeightHistory(uid, fromDate, toDate)).map((entry) => ({
    date: entry.date,
    value: roundWeightKg(entry.weightKg),
  }));

  if (points.length > 0) {
    return points.sort(sortByDate);
  }

  const currentProfilePoint = await getCurrentProfileWeightPoint(uid, fromDate, toDate);
  return currentProfilePoint ? [currentProfilePoint] : [];
}

export async function getCalorieSeries(
  uid: string,
  fromDate: string | null,
  toDate: string,
): Promise<StatPoint[]> {
  const snapshot = await getDocs(buildDateKeyQuery(uid, 'days', fromDate, toDate));
  const pointsByDate = new Map<string, StatPoint>();

  forEachSnapshotDoc(snapshot, (id, data) => {
    pointsByDate.set(id, {
      date: id,
      value: Math.round((data as Partial<UserDayDoc>).totals?.calories ?? 0),
    });
  });

  if (!fromDate) {
    return [...pointsByDate.values()].sort(sortByDate);
  }

  return buildDateKeys(fromDate, toDate).map(
    (date) => pointsByDate.get(date) ?? { date, value: 0 },
  );
}

export async function getCalorieDayHistory(
  uid: string,
  fromDate: string | null,
  toDate: string,
): Promise<CalorieDayHistoryEntry[]> {
  const snapshot = await getDocs(buildDateKeyQuery(uid, 'days', fromDate, toDate));
  const entries: CalorieDayHistoryEntry[] = [];

  forEachSnapshotDoc(snapshot, (id, data) => {
    const day = data as Partial<UserDayDoc>;
    const calories = Math.round(day.totals?.calories ?? 0);
    const meals = day.meals ?? [];

    if (calories > 0 || meals.length > 0) {
      entries.push({ date: id, calories, meals });
    }
  });

  return entries.sort((left, right) => right.date.localeCompare(left.date));
}

export async function getActiveCalorieSeries(
  uid: string,
  fromDate: string | null,
  toDate: string,
): Promise<StatPoint[]> {
  const snapshot = await getDocs(buildDateKeyQuery(uid, 'healthSamples', fromDate, toDate));
  const pointsByDate = new Map<string, StatPoint>();

  forEachSnapshotDoc(snapshot, (id, data) => {
    pointsByDate.set(id, {
      date: id,
      value: Math.round((data as Partial<HealthSampleDoc>).activeKcal ?? 0),
    });
  });

  if (!fromDate) {
    return [...pointsByDate.values()].sort(sortByDate);
  }

  return buildDateKeys(fromDate, toDate).map(
    (date) => pointsByDate.get(date) ?? { date, value: 0 },
  );
}

function buildDateKeyQuery(
  uid: string,
  collectionName: 'weights' | 'days' | 'healthSamples',
  fromDate: string | null,
  toDate: string,
) {
  const constraints: QueryConstraint[] = [orderBy(documentId())];

  if (fromDate) {
    constraints.push(startAt(fromDate), endAt(toDate));
  }

  return query(collection(db, 'users', uid, collectionName), ...constraints);
}

async function getCurrentProfileWeightPoint(
  uid: string,
  fromDate: string | null,
  toDate: string,
): Promise<StatPoint | null> {
  const snapshot = await getDoc(doc(db, 'users', uid, 'profile', 'current'));

  if (!snapshot.exists()) {
    return null;
  }

  const profile = snapshot.data() as Partial<UserProfileCurrentDoc>;
  const weightKg = roundWeightKg(profile.weightKg ?? 0);
  const profileDate = getProfileWeightDate(profile, toDate);

  if (weightKg <= 0 || profileDate > toDate) {
    return null;
  }

  return {
    date: getProfileWeightDisplayDate(profileDate, fromDate, toDate),
    value: weightKg,
  };
}

function getProfileWeightDate(
  profile: Partial<UserProfileCurrentDoc>,
  fallbackDate: string,
): string {
  const candidate =
    profile.lastWeighInAt ?? (typeof profile.updatedAt === 'string' ? profile.updatedAt : null);
  return typeof candidate === 'string' && candidate.length >= 10
    ? candidate.slice(0, 10)
    : fallbackDate;
}

function getProfileWeightDisplayDate(
  date: string,
  fromDate: string | null,
  toDate: string,
): string {
  return fromDate && date < fromDate ? toDate : date;
}

function forEachSnapshotDoc(
  snapshot: QuerySnapshot<DocumentData>,
  visit: (id: string, data: DocumentData) => void,
): void {
  snapshot.forEach((documentSnapshot) => {
    visit(documentSnapshot.id, documentSnapshot.data());
  });
}

function buildDateKeys(fromDate: string, toDate: string): string[] {
  const dates: string[] = [];
  const cursor = new Date(`${fromDate}T00:00:00`);
  const end = new Date(`${toDate}T00:00:00`);

  while (cursor <= end) {
    dates.push(format(cursor, 'yyyy-MM-dd'));
    cursor.setDate(cursor.getDate() + 1);
  }

  return dates;
}

function sortByDate(left: StatPoint, right: StatPoint): number {
  return left.date.localeCompare(right.date);
}
