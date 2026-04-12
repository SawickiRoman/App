const LB_TO_KG = 0.45359237;
const IN_TO_CM = 2.54;

export function lbToKg(value: number): number {
  return value * LB_TO_KG;
}

export function kgToLb(value: number): number {
  return value / LB_TO_KG;
}

export function ftInToCm(feet: number, inches: number): number {
  return (feet * 12 + inches) * IN_TO_CM;
}

export function cmToFtIn(cm: number): { feet: number; inches: number } {
  const totalInches = cm / IN_TO_CM;
  const feet = Math.floor(totalInches / 12);
  const inches = Math.round(totalInches - feet * 12);

  if (inches === 12) {
    return { feet: feet + 1, inches: 0 };
  }

  return { feet, inches };
}
