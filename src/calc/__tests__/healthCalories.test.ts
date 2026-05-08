import { getNetCaloriesTarget } from '../healthCalories';

describe('health calorie adjustments', () => {
  it('credits active burned calories against the daily food target', () => {
    expect(getNetCaloriesTarget(2100, 375)).toBe(2475);
  });

  it('ignores invalid active calorie values', () => {
    expect(getNetCaloriesTarget(2100, -25)).toBe(2100);
    expect(getNetCaloriesTarget(2100, Number.NaN)).toBe(2100);
  });
});
