export function getNetCaloriesTarget(baseTarget: number, activeKcal: number): number {
  const normalizedTarget = Number.isFinite(baseTarget) ? Math.max(Math.round(baseTarget), 0) : 0;
  const normalizedActiveKcal =
    Number.isFinite(activeKcal) && activeKcal > 0 ? Math.round(activeKcal) : 0;

  return normalizedTarget + normalizedActiveKcal;
}
