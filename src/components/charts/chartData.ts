import type { StatPoint } from '../../services/stats';

export interface ChartDatum extends Record<string, string | number> {
  index: number;
  value: number;
  label: string;
  date: string;
}

export function toChartData(data: StatPoint[]): ChartDatum[] {
  return data.map((point, index) => ({
    index,
    value: point.value,
    label: formatChartDateLabel(point.date),
    date: point.date,
  }));
}

export function getYTicks(data: ChartDatum[], includeZero: boolean): number[] {
  const values = data.map((point) => point.value);
  const rawMin = Math.min(...values);
  const rawMax = Math.max(...values);
  const min = includeZero ? Math.min(0, rawMin) : rawMin;
  const max = rawMax === min ? min + 1 : rawMax;
  const middle = min + (max - min) / 2;

  return [max, middle, min];
}

export function formatChartDateLabel(date: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);

  if (!match) {
    return date;
  }

  return `${match[3]}-${match[2]}`;
}

export function formatAxisValue(value: number): string {
  return Math.abs(value) >= 100 ? `${Math.round(value)}` : `${Number(value.toFixed(1))}`;
}

export function formatDetailValue(value: number, unit?: string): string {
  return unit ? `${value} ${unit}` : `${value}`;
}

export function formatValueLabel(value: number): string {
  return Number.isInteger(value) ? `${value}` : `${Number(value.toFixed(1))}`;
}
