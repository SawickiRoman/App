import { calculateMacroTargets } from '../macros';

describe('calculateMacroTargets', () => {
  it('splits calories into 30/30/40 macro targets', () => {
    expect(calculateMacroTargets(2000)).toEqual({
      proteinGrams: 150,
      fatGrams: 67,
      carbsGrams: 200,
    });
  });
});
