import { buildDefaultSettings } from '../settings';

jest.mock('../firebase', () => ({
  db: {},
}));

describe('buildDefaultSettings', () => {
  it('defaults water reminders to off', () => {
    expect(buildDefaultSettings()).toMatchObject({
      reminders: {
        enabled: false,
        intervalMinutes: 120,
        quietHours: {
          start: '22:00',
          end: '07:00',
        },
      },
    });
  });
});
