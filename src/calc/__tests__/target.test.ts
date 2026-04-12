import { calculateTargetCalories } from '../target';

describe('calculateTargetCalories', () => {
  it('subtracts calories for weight loss', () => {
    expect(
      calculateTargetCalories({
        sex: 'male',
        tdee: 2500,
        goalDirection: 'lose',
        paceKgPerWeek: 0.5,
      }),
    ).toBe(1950);
  });

  it('adds calories for weight gain', () => {
    expect(
      calculateTargetCalories({
        sex: 'male',
        tdee: 2500,
        goalDirection: 'gain',
        paceKgPerWeek: 0.25,
      }),
    ).toBe(2775);
  });

  it('ignores pace when maintaining', () => {
    expect(
      calculateTargetCalories({
        sex: 'female',
        tdee: 2100,
        goalDirection: 'maintain',
        paceKgPerWeek: 0.8,
      }),
    ).toBe(2100);
  });

  it('clamps women to the minimum calorie floor', () => {
    expect(
      calculateTargetCalories({
        sex: 'female',
        tdee: 1400,
        goalDirection: 'lose',
        paceKgPerWeek: 0.5,
      }),
    ).toBe(1200);
  });

  it('clamps men to the minimum calorie floor', () => {
    expect(
      calculateTargetCalories({
        sex: 'male',
        tdee: 1700,
        goalDirection: 'lose',
        paceKgPerWeek: 0.5,
      }),
    ).toBe(1500);
  });

  it('treats zero pace as no adjustment', () => {
    expect(
      calculateTargetCalories({
        sex: 'male',
        tdee: 2400,
        goalDirection: 'lose',
        paceKgPerWeek: 0,
      }),
    ).toBe(2400);
  });
});
