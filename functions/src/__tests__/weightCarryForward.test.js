const assert = require('node:assert/strict');
const test = require('node:test');

const {
  CARRY_FORWARD_WEIGHT_SOURCE,
  buildCarryForwardWeightWrite,
  getDateKeyInTimeZone,
} = require('../weightCarryForward');

test('buildCarryForwardWeightWrite skips when today already has a weight entry', () => {
  const result = buildCarryForwardWeightWrite({
    todayDateKey: '2026-04-27',
    todayExists: true,
    previousEntry: {
      date: '2026-04-26',
      data: { weightKg: 82.2, source: 'manual' },
    },
    serverTimestamp: 'TIMESTAMP',
  });

  assert.deepEqual(result, { status: 'skipped-existing' });
});

test('buildCarryForwardWeightWrite skips when there is no previous weight', () => {
  const result = buildCarryForwardWeightWrite({
    todayDateKey: '2026-04-27',
    todayExists: false,
    previousEntry: null,
    serverTimestamp: 'TIMESTAMP',
  });

  assert.deepEqual(result, { status: 'skipped-no-previous' });
});

test('buildCarryForwardWeightWrite copies the latest previous weight into today', () => {
  const result = buildCarryForwardWeightWrite({
    todayDateKey: '2026-04-27',
    todayExists: false,
    previousEntry: {
      date: '2026-04-26',
      data: { weightKg: 82.24, source: 'manual' },
    },
    serverTimestamp: 'TIMESTAMP',
  });

  assert.deepEqual(result, {
    status: 'carried-forward',
    weightDoc: {
      weightKg: 82.2,
      source: CARRY_FORWARD_WEIGHT_SOURCE,
      carriedFromDate: '2026-04-26',
      createdAt: 'TIMESTAMP',
    },
    profilePatch: {
      weightKg: 82.2,
      lastWeightCarryForwardAt: '2026-04-27',
      updatedAt: 'TIMESTAMP',
    },
  });
});

test('getDateKeyInTimeZone formats the date in the requested zone', () => {
  assert.equal(
    getDateKeyInTimeZone(new Date('2026-04-27T21:00:00.000Z'), 'Europe/Warsaw'),
    '2026-04-27',
  );
});
