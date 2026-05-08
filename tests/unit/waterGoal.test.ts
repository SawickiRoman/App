import { describe, expect, it } from 'vitest';
import { calculateWaterGoal } from '../../src/calc/water';

describe('calculateWaterGoal', () => {
  it('rounds a sedentary water target to the nearest hundred milliliters', () => {
    expect(
      calculateWaterGoal({
        weightKg: 70,
        activityLevel: 'sedentary',
        isHotClimate: false,
      }),
    ).toBe(2200);
  });

  it('adds activity and hot-climate bonuses before rounding', () => {
    expect(
      calculateWaterGoal({
        weightKg: 70,
        activityLevel: 'moderate',
        isHotClimate: true,
      }),
    ).toBe(3400);
  });
});
