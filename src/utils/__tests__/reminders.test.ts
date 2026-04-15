import { buildReminderScheduleDates, isWithinQuietHours, parseReminderTime } from '../reminders';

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
  it('aligns to the next interval boundary', () => {
    const schedule = buildReminderScheduleDates({
      intervalMinutes: 120,
      quietHours: { start: '22:00', end: '07:00' },
      now: new Date(2026, 3, 15, 10, 17),
      limit: 3,
    });

    expect(
      schedule.map((date) => ({
        day: date.getDate(),
        hours: date.getHours(),
        minutes: date.getMinutes(),
      })),
    ).toEqual([
      { day: 15, hours: 12, minutes: 0 },
      { day: 15, hours: 14, minutes: 0 },
      { day: 15, hours: 16, minutes: 0 },
    ]);
  });

  it('skips slots inside quiet hours and resumes after they end', () => {
    const schedule = buildReminderScheduleDates({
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
      { day: 16, hours: 8, minutes: 0 },
      { day: 16, hours: 10, minutes: 0 },
      { day: 16, hours: 12, minutes: 0 },
      { day: 16, hours: 14, minutes: 0 },
    ]);
  });
});
