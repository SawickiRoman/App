import {
  buildDailyReminderScheduleTimes,
  buildReminderScheduleDates,
  isWithinQuietHours,
  parseReminderTime,
} from '../reminders';

describe('parseReminderTime', () => {
  it('parses valid 24 hour timestamps', () => {
    expect(parseReminderTime('07:30')).toBe(450);
    expect(parseReminderTime('22:05')).toBe(1325);
  });

  it('rejects invalid timestamps', () => {
    expect(parseReminderTime('7:30')).toBeNull();
    expect(parseReminderTime('24:00')).toBeNull();
    expect(parseReminderTime('12:60')).toBeNull();
  });
});

describe('isWithinQuietHours', () => {
  it('handles quiet hours within the same day', () => {
    expect(isWithinQuietHours(12 * 60, { start: '10:00', end: '14:00' })).toBe(true);
    expect(isWithinQuietHours(15 * 60, { start: '10:00', end: '14:00' })).toBe(false);
  });

  it('handles quiet hours that cross midnight', () => {
    expect(isWithinQuietHours(23 * 60, { start: '22:00', end: '07:00' })).toBe(true);
    expect(isWithinQuietHours(6 * 60 + 30, { start: '22:00', end: '07:00' })).toBe(true);
    expect(isWithinQuietHours(12 * 60, { start: '22:00', end: '07:00' })).toBe(false);
  });
});

describe('buildReminderScheduleDates', () => {
  it('uses the selected start time as the daily anchor when it is still ahead today', () => {
    const now = new Date(2026, 3, 15, 10, 3, 45, 250);
    const schedule = buildReminderScheduleDates({
      startTime: '14:30',
      intervalMinutes: 30,
      quietHours: { start: '22:00', end: '07:00' },
      now,
      limit: 3,
    });

    expect(
      schedule.map((date) => ({
        day: date.getDate(),
        hours: date.getHours(),
        minutes: date.getMinutes(),
        seconds: date.getSeconds(),
      })),
    ).toEqual([
      { day: 15, hours: 14, minutes: 30, seconds: 0 },
      { day: 15, hours: 15, minutes: 0, seconds: 0 },
      { day: 15, hours: 15, minutes: 30, seconds: 0 },
    ]);
  });

  it('uses the next future interval slot when today start time has passed', () => {
    const [first] = buildReminderScheduleDates({
      startTime: '08:00',
      intervalMinutes: 120,
      quietHours: { start: '22:00', end: '07:00' },
      now: new Date(2026, 3, 15, 10, 3, 45, 250),
    });

    expect(first).toEqual(new Date(2026, 3, 15, 12, 0, 0, 0));
  });

  it.each([30, 60, 120, 180])(
    'uses the selected %i minute interval for the first reminder and next cadence',
    (intervalMinutes) => {
      const now = new Date(2026, 3, 15, 10, 3, 45, 250);
      const schedule = buildReminderScheduleDates({
        startTime: '08:00',
        intervalMinutes,
        quietHours: { start: '22:00', end: '07:00' },
        now,
        limit: 2,
      });

      const expectedFirst = new Date(2026, 3, 15, 8, 0, 0, 0);
      while (expectedFirst <= now) {
        expectedFirst.setMinutes(expectedFirst.getMinutes() + intervalMinutes);
      }

      expect(schedule[0].getTime()).toBe(expectedFirst.getTime());
      expect(schedule[1].getTime()).toBe(schedule[0].getTime() + intervalMinutes * 60 * 1000);
    },
  );

  it('skips slots inside quiet hours and resumes after they end', () => {
    const schedule = buildReminderScheduleDates({
      startTime: '20:15',
      intervalMinutes: 120,
      quietHours: { start: '22:00', end: '07:00' },
      now: new Date(2026, 3, 15, 20, 15),
      limit: 4,
    });

    expect(
      schedule.map((date) => ({
        day: date.getDate(),
        hours: date.getHours(),
        minutes: date.getMinutes(),
      })),
    ).toEqual([
      { day: 16, hours: 8, minutes: 15 },
      { day: 16, hours: 10, minutes: 15 },
      { day: 16, hours: 12, minutes: 15 },
      { day: 16, hours: 14, minutes: 15 },
    ]);
  });
});

describe('buildDailyReminderScheduleTimes', () => {
  it('builds recurring daily slots from the selected start time and interval', () => {
    const schedule = buildDailyReminderScheduleTimes({
      startTime: '08:00',
      intervalMinutes: 120,
      quietHours: { start: '22:00', end: '07:00' },
    });

    expect(schedule).toEqual([
      { hour: 8, minute: 0 },
      { hour: 10, minute: 0 },
      { hour: 12, minute: 0 },
      { hour: 14, minute: 0 },
      { hour: 16, minute: 0 },
      { hour: 18, minute: 0 },
      { hour: 20, minute: 0 },
    ]);
  });

  it('keeps the selected minute cadence while excluding quiet-hour slots', () => {
    const schedule = buildDailyReminderScheduleTimes({
      startTime: '20:15',
      intervalMinutes: 120,
      quietHours: { start: '22:00', end: '07:00' },
    });

    expect(schedule).toEqual([
      { hour: 8, minute: 15 },
      { hour: 10, minute: 15 },
      { hour: 12, minute: 15 },
      { hour: 14, minute: 15 },
      { hour: 16, minute: 15 },
      { hour: 18, minute: 15 },
      { hour: 20, minute: 15 },
    ]);
  });

  it('wraps slots across midnight while preserving stable sorted local times', () => {
    const schedule = buildDailyReminderScheduleTimes({
      startTime: '23:30',
      intervalMinutes: 180,
      quietHours: { start: '04:00', end: '05:00' },
    });

    expect(schedule).toEqual([
      { hour: 2, minute: 30 },
      { hour: 5, minute: 30 },
      { hour: 8, minute: 30 },
      { hour: 11, minute: 30 },
      { hour: 14, minute: 30 },
      { hour: 17, minute: 30 },
      { hour: 20, minute: 30 },
      { hour: 23, minute: 30 },
    ]);
  });
});
