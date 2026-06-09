import { describe, expect, it } from 'vitest';
import { calculateWaterGoal } from '../../src/calc/water';

describe('calculateWaterGoal', () => {
  it('rounds a sedentary water target to the nearest hundred milliliters', () => {
    expect(
      calculateWaterGoal({
        weightKg: 70,
        activityLevel: 'sedentary',
      }),
    ).toBe(2200);
  });

  it('adds the activity bonus before rounding', () => {
    expect(
      calculateWaterGoal({
        weightKg: 70,
        activityLevel: 'moderate',
      }),
    ).toBe(2900);
  });
});
