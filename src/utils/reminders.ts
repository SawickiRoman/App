export interface QuietHours {
  start: string;
  end: string;
}

export interface ReminderScheduleInput {
  startTime: string;
  intervalMinutes: number;
  quietHours: QuietHours;
  now?: Date;
  limit?: number;
}

export interface DailyReminderScheduleTime {
  hour: number;
  minute: number;
}

const MINUTES_PER_DAY = 24 * 60;
const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function isValidReminderTime(value: string): boolean {
  return TIME_PATTERN.test(value.trim());
}

export function parseReminderTime(value: string): number | null {
  const match = TIME_PATTERN.exec(value.trim());

  if (!match) {
    return null;
  }

  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  return hours * 60 + minutes;
}

export function isWithinQuietHours(minutes: number, quietHours: QuietHours): boolean {
  const start = parseReminderTime(quietHours.start);
  const end = parseReminderTime(quietHours.end);

  if (start === null || end === null || start === end) {
    return false;
  }

  if (start < end) {
    return minutes >= start && minutes < end;
  }

  return minutes >= start || minutes < end;
}

function buildDailyAnchor(now: Date, startTime: string): Date {
  const startMinutes = parseReminderTime(startTime);
  const anchor = new Date(now);
  anchor.setSeconds(0, 0);

  if (startMinutes === null) {
    return anchor;
  }

  anchor.setHours(Math.floor(startMinutes / 60), startMinutes % 60, 0, 0);
  return anchor;
}

export function buildReminderScheduleDates({
  startTime,
  intervalMinutes,
  quietHours,
  now = new Date(),
  limit = 64,
}: ReminderScheduleInput): Date[] {
  const safeInterval = Math.max(15, Math.round(intervalMinutes));
  const schedule: Date[] = [];
  let candidate = buildDailyAnchor(now, startTime);
  let attempts = 0;
  const maxAttempts = Math.max(limit * 48, 128);

  while (candidate <= now) {
    candidate = new Date(candidate.getTime() + safeInterval * 60 * 1000);
  }

  while (schedule.length < limit && attempts < maxAttempts) {
    const minuteOfDay = candidate.getHours() * 60 + candidate.getMinutes();

    if (!isWithinQuietHours(minuteOfDay, quietHours)) {
      schedule.push(new Date(candidate));
    }

    candidate = new Date(candidate.getTime() + safeInterval * 60 * 1000);
    attempts += 1;
  }

  return schedule;
}

export function buildDailyReminderScheduleTimes({
  startTime,
  intervalMinutes,
  quietHours,
}: Pick<
  ReminderScheduleInput,
  'startTime' | 'intervalMinutes' | 'quietHours'
>): DailyReminderScheduleTime[] {
  const safeInterval = Math.max(15, Math.round(intervalMinutes));
  const startMinutes = parseReminderTime(startTime) ?? 8 * 60;
  const slots: number[] = [];

  for (let offset = 0; offset < MINUTES_PER_DAY; offset += safeInterval) {
    const minuteOfDay = (startMinutes + offset) % MINUTES_PER_DAY;

    if (!isWithinQuietHours(minuteOfDay, quietHours)) {
      slots.push(minuteOfDay);
    }
  }

  return slots
    .sort((left, right) => left - right)
    .map((minuteOfDay) => ({
      hour: Math.floor(minuteOfDay / 60),
      minute: minuteOfDay % 60,
    }));
}
