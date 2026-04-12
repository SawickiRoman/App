import { calculateWaterGoal } from '../water';

describe('calculateWaterGoal', () => {
  it('calculates the base sedentary water goal', () => {
    expect(
      calculateWaterGoal({ weightKg: 70, activityLevel: 'sedentary', isHotClimate: false }),
    ).toBe(2500);
  });

  it('adds the correct activity bonus', () => {
    expect(calculateWaterGoal({ weightKg: 70, activityLevel: 'light', isHotClimate: false })).toBe(
      2800,
    );
    expect(
      calculateWaterGoal({ weightKg: 70, activityLevel: 'moderate', isHotClimate: false }),
    ).toBe(3200);
    expect(calculateWaterGoal({ weightKg: 70, activityLevel: 'very', isHotClimate: false })).toBe(
      3500,
    );
  });

  it('adds the hot-climate bonus', () => {
    expect(
      calculateWaterGoal({ weightKg: 70, activityLevel: 'moderate', isHotClimate: true }),
    ).toBe(3700);
  });

  it('rounds to the nearest hundred milliliters', () => {
    expect(
      calculateWaterGoal({ weightKg: 63, activityLevel: 'sedentary', isHotClimate: false }),
    ).toBe(2200);
  });
});
