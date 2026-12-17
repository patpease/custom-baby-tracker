// WHO Child Growth Standards, 0-24 months: where a measurement sits (z-score
// and percentile) and the percentile curves to draw behind the baby's points.
// LMS method (Cole); tables in who-data.ts, interpolated between weekly samples.
import { HEAD_BOYS, HEAD_GIRLS, LENGTH_BOYS, LENGTH_GIRLS, WEIGHT_BOYS, WEIGHT_GIRLS, WHO_DAYS } from './who-data.ts';

export type Measure = 'weight' | 'length' | 'head';
export type Sex = 'girl' | 'boy';
type LMS = [number, number, number];

const TABLES: Record<Measure, Record<Sex, LMS[]>> = {
  weight: { girl: WEIGHT_GIRLS, boy: WEIGHT_BOYS },
  length: { girl: LENGTH_GIRLS, boy: LENGTH_BOYS },
  head: { girl: HEAD_GIRLS, boy: HEAD_BOYS },
};
/** Units the WHO tables use: kg for weight, cm for length and head. */
export const WHO_UNIT: Record<Measure, 'kg' | 'cm'> = { weight: 'kg', length: 'cm', head: 'cm' };
export const MAX_DAY = WHO_DAYS[WHO_DAYS.length - 1];

export function lmsAt(measure: Measure, sex: Sex, day: number): LMS {
  const t = TABLES[measure][sex];
  const d = Math.max(0, Math.min(MAX_DAY, day));
  let i = WHO_DAYS.findIndex((x) => x >= d);
  if (WHO_DAYS[i] === d) return t[i];
  const f = (d - WHO_DAYS[i - 1]) / (WHO_DAYS[i] - WHO_DAYS[i - 1]);
  return [0, 1, 2].map((k) => t[i - 1][k] + f * (t[i][k] - t[i - 1][k])) as LMS;
}

/** Standard deviations from the median (WHO tables' units: kg or cm). */
export function zScore(value: number, [L, M, S]: LMS): number {
  return Math.abs(L) < 1e-9 ? Math.log(value / M) / S : ((value / M) ** L - 1) / (L * S);
}

/** The measurement at a given z-score. */
export function atZ(z: number, [L, M, S]: LMS): number {
  return Math.abs(L) < 1e-9 ? M * Math.exp(S * z) : M * (1 + L * S * z) ** (1 / L);
}

/** Standard normal CDF (Abramowitz-Stegun 7.1.26, error < 1.5e-7). */
export function normalCdf(z: number): number {
  const t = 1 / (1 + 0.3275911 * Math.abs(z) / Math.SQRT2);
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-(z * z) / 2);
  return z >= 0 ? (1 + y) / 2 : (1 - y) / 2;
}

/** Percentile (0-100) for a measurement in WHO units at an age in days. */
export function percentile(measure: Measure, sex: Sex, day: number, value: number): number {
  return 100 * normalCdf(zScore(value, lmsAt(measure, sex, day)));
}

/** "52nd", "3rd", "<1st", ">99th". */
export function ordinal(p: number): string {
  if (p < 1) return '<1st';
  if (p > 99) return '>99th';
  const n = Math.round(p);
  const suf = n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th';
  return `${n}${suf}`;
}

/** The usual curves: 3rd, 15th, 50th, 85th and 97th percentiles. */
export const CURVES = [
  { p: 3, z: -1.88079 }, { p: 15, z: -1.03643 }, { p: 50, z: 0 }, { p: 85, z: 1.03643 }, { p: 97, z: 1.88079 },
] as const;

/** Points along each curve from day 0 to `toDay`, every `step` days. */
export function curves(measure: Measure, sex: Sex, toDay: number, step = 7) {
  const end = Math.min(MAX_DAY, toDay);
  const days: number[] = [];
  for (let d = 0; d < end; d += step) days.push(d);
  days.push(end);
  return CURVES.map((c) => ({ p: c.p, points: days.map((d) => ({ day: d, value: atZ(c.z, lmsAt(measure, sex, d)) })) }));
}
