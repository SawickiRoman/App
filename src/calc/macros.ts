export function calculateMacroTargets(calories: number): {
  proteinGrams: number;
  fatGrams: number;
  carbsGrams: number;
} {
  return {
    proteinGrams: Math.round((calories * 0.3) / 4),
    fatGrams: Math.round((calories * 0.3) / 9),
    carbsGrams: Math.round((calories * 0.4) / 4),
  };
}
