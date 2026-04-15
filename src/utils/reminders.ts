export interface QuietHours {
  start: string;
  end: string;
}

export interface ReminderScheduleInput {
  intervalMinutes: number;
  quietHours: QuietHours;
  now?: Date;
  limit?: number;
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

function alignToNextInterval(now: Date, intervalMinutes: number): Date {
  const candidate = new Date(now);
  candidate.setSeconds(0, 0);

  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const nextMinutes =
    Math.floor(currentMinutes / intervalMinutes) * intervalMinutes + intervalMinutes;
  const dayOffset = Math.floor(nextMinutes / MINUTES_PER_DAY);
  const minuteOfDay = nextMinutes % MINUTES_PER_DAY;

  candidate.setDate(candidate.getDate() + dayOffset);
  candidate.setHours(Math.floor(minuteOfDay / 60), minuteOfDay % 60, 0, 0);

  return candidate;
}

export function buildReminderScheduleDates({
  intervalMinutes,
  quietHours,
  now = new Date(),
  limit = 64,
}: ReminderScheduleInput): Date[] {
  const safeInterval = Math.max(15, Math.round(intervalMinutes));
  const schedule: Date[] = [];
  let candidate = alignToNextInterval(now, safeInterval);
  let attempts = 0;
  const maxAttempts = Math.max(limit * 48, 128);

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
