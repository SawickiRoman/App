import { calculateTdee } from '../tdee';

describe('calculateTdee', () => {
  it('uses the sedentary multiplier', () => {
    expect(calculateTdee(1500, 'sedentary')).toBe(1800);
  });

  it('uses the light multiplier', () => {
    expect(calculateTdee(1500, 'light')).toBe(2063);
  });

  it('uses the moderate multiplier', () => {
    expect(calculateTdee(1500, 'moderate')).toBe(2325);
  });

  it('uses the very active multiplier', () => {
    expect(calculateTdee(1500, 'very')).toBe(2588);
  });
});
