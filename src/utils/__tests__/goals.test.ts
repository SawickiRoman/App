import {
  applyGoalOverrides,
  buildDefaultDesiredWeightKg,
  normalizeGoalOverrides,
  roundWeightKg,
  shouldPromptGoalRecalculation,
  shouldShowWeighInNudge,
} from '../goals';

describe('goals utils', () => {
  it('rounds weight values to one decimal place', () => {
    expect(roundWeightKg(81.44)).toBe(81.4);
    expect(roundWeightKg(81.45)).toBe(81.5);
  });

  it('builds a default desired weight from the goal direction', () => {
    expect(buildDefaultDesiredWeightKg(80, 'lose')).toBe(75);
    expect(buildDefaultDesiredWeightKg(80, 'maintain')).toBe(80);
    expect(buildDefaultDesiredWeightKg(80, 'gain')).toBe(85);
  });

  it('normalizes invalid overrides to null and rounds valid ones', () => {
    expect(
      normalizeGoalOverrides({
        calories: 2199.7,
        proteinGrams: 0,
        fatGrams: -1,
        carbsGrams: Number.NaN,
      }),
    ).toEqual({
      calories: 2200,
      proteinGrams: null,
      fatGrams: null,
      carbsGrams: null,
    });
  });

  it('applies only the override values that are present', () => {
    expect(
      applyGoalOverrides(
        {
          calories: 2100,
          proteinGrams: 158,
          fatGrams: 70,
          carbsGrams: 210,
          waterMl: 2800,
        },
        {
          calories: 2300,
          carbsGrams: 180,
        },
      ),
    ).toEqual({
      calories: 2300,
      proteinGrams: 158,
      fatGrams: 70,
      carbsGrams: 180,
      waterMl: 2800,
    });
  });

  it('prompts for recalculation only when weight changes by more than 0.5 kg', () => {
    expect(shouldPromptGoalRecalculation(82, 82.5)).toBe(false);
    expect(shouldPromptGoalRecalculation(82, 82.6)).toBe(true);
  });

  it('shows the weigh-in nudge after seven days or on invalid timestamps', () => {
    const now = new Date('2026-04-15T10:00:00.000Z');

    expect(shouldShowWeighInNudge('2026-04-09T09:00:00.000Z', now)).toBe(false);
    expect(shouldShowWeighInNudge('2026-04-08T09:00:00.000Z', now)).toBe(true);
    expect(shouldShowWeighInNudge('not-a-date', now)).toBe(true);
    expect(shouldShowWeighInNudge(undefined, now)).toBe(true);
  });
});
