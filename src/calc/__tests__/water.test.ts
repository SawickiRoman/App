import { calculateWaterGoal } from '../water';

describe('calculateWaterGoal', () => {
  it('calculates the base sedentary water goal', () => {
    expect(calculateWaterGoal({ weightKg: 70, activityLevel: 'sedentary' })).toBe(2200);
  });

  it('adds the correct activity bonus', () => {
    expect(calculateWaterGoal({ weightKg: 70, activityLevel: 'light' })).toBe(2600);
    expect(calculateWaterGoal({ weightKg: 70, activityLevel: 'moderate' })).toBe(2900);
    expect(calculateWaterGoal({ weightKg: 70, activityLevel: 'very' })).toBe(3200);
  });

  it('rounds to the nearest hundred milliliters', () => {
    expect(calculateWaterGoal({ weightKg: 63, activityLevel: 'sedentary' })).toBe(2000);
  });
});
