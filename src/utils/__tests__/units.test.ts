import { cmToFtIn, ftInToCm, kgToLb, lbToKg } from '../units';

describe('units conversions', () => {
  it('converts pounds to kilograms', () => {
    expect(lbToKg(220)).toBeCloseTo(99.7903, 4);
  });

  it('converts kilograms to pounds', () => {
    expect(kgToLb(100)).toBeCloseTo(220.4623, 4);
  });

  it('converts feet and inches to centimeters', () => {
    expect(ftInToCm(5, 11)).toBeCloseTo(180.34, 2);
  });

  it('converts centimeters to feet and inches', () => {
    expect(cmToFtIn(180)).toEqual({ feet: 5, inches: 11 });
  });

  it('rounds inch overflow into the next foot', () => {
    expect(cmToFtIn(182.88)).toEqual({ feet: 6, inches: 0 });
  });
});
