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
  it('uses quiet-hours end as the daily anchor when it is still ahead today', () => {
    const now = new Date(2026, 3, 15, 10, 3, 45, 250);
    const schedule = buildReminderScheduleDates({
      intervalMinutes: 30,
      quietHours: { start: '22:00', end: '14:30' },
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

  it('uses the next future interval slot when today quiet-hours end has passed', () => {
    const [first] = buildReminderScheduleDates({
      intervalMinutes: 120,
      quietHours: { start: '22:00', end: '07:00' },
      now: new Date(2026, 3, 15, 10, 3, 45, 250),
    });

    expect(first).toEqual(new Date(2026, 3, 15, 11, 0, 0, 0));
  });

  it.each([30, 60, 120, 180])(
    'uses the selected %i minute interval for the first reminder and next cadence',
    (intervalMinutes) => {
      const now = new Date(2026, 3, 15, 10, 3, 45, 250);
      const schedule = buildReminderScheduleDates({
        intervalMinutes,
        quietHours: { start: '22:00', end: '07:00' },
        now,
        limit: 2,
      });

      const expectedFirst = new Date(2026, 3, 15, 7, 0, 0, 0);
      while (expectedFirst <= now) {
        expectedFirst.setMinutes(expectedFirst.getMinutes() + intervalMinutes);
      }

      expect(schedule[0].getTime()).toBe(expectedFirst.getTime());
      expect(schedule[1].getTime()).toBe(schedule[0].getTime() + intervalMinutes * 60 * 1000);
    },
  );

  it('skips slots inside quiet hours and resumes after they end', () => {
    const schedule = buildReminderScheduleDates({
      intervalMinutes: 120,
      quietHours: { start: '22:00', end: '08:15' },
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
  it('builds recurring daily slots from quiet-hours end and interval', () => {
    const schedule = buildDailyReminderScheduleTimes({
      intervalMinutes: 120,
      quietHours: { start: '22:00', end: '07:00' },
    });

    expect(schedule).toEqual([
      { hour: 7, minute: 0 },
      { hour: 9, minute: 0 },
      { hour: 11, minute: 0 },
      { hour: 13, minute: 0 },
      { hour: 15, minute: 0 },
      { hour: 17, minute: 0 },
      { hour: 19, minute: 0 },
      { hour: 21, minute: 0 },
    ]);
  });

  it('keeps the quiet-hours end minute cadence while excluding quiet-hour slots', () => {
    const schedule = buildDailyReminderScheduleTimes({
      intervalMinutes: 120,
      quietHours: { start: '22:00', end: '08:15' },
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
      intervalMinutes: 180,
      quietHours: { start: '04:00', end: '05:00' },
    });

    expect(schedule).toEqual([
      { hour: 2, minute: 0 },
      { hour: 5, minute: 0 },
      { hour: 8, minute: 0 },
      { hour: 11, minute: 0 },
      { hour: 14, minute: 0 },
      { hour: 17, minute: 0 },
      { hour: 20, minute: 0 },
      { hour: 23, minute: 0 },
    ]);
  });
});
