import { calculateBmr } from '../bmr';

describe('calculateBmr', () => {
  it('calculates male BMR using Mifflin-St Jeor', () => {
    expect(
      calculateBmr({
        sex: 'male',
        weightKg: 80,
        heightCm: 180,
        age: 30,
      }),
    ).toBe(1780);
  });

  it('calculates female BMR using the corrected formula', () => {
    expect(
      calculateBmr({
        sex: 'female',
        weightKg: 60,
        heightCm: 165,
        age: 30,
      }),
    ).toBe(1320);
  });
});
