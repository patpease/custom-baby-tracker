// Growth measurements: what the API accepts. Any of weight, length and head,
// at least one; each with the unit it was typed in.
import { isLengthUnit, isWeightUnit, type LengthUnit, type WeightUnit } from './units.ts';

export interface Growth {
  client_id: string;
  measured_on: string;
  weight_g: number | null;
  weight_unit: WeightUnit | null;
  length_mm: number | null;
  length_unit: LengthUnit | null;
  head_mm: number | null;
  head_unit: LengthUnit | null;
  source: 'home' | 'doctor';
  caregiver_id: number | null;
  note: string | null;
}
export const GROWTH_FIELDS = [
  'measured_on', 'weight_g', 'weight_unit', 'length_mm', 'length_unit', 'head_mm', 'head_unit', 'source', 'caregiver_id', 'note',
] as const satisfies readonly (keyof Growth)[];

export class GrowthError extends Error {}

const isYmd = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && new Date(`${s}T00:00:00Z`).toISOString().startsWith(s);
const measure = <U>(v: unknown, unit: unknown, ok: (u: unknown) => u is U, max: number, what: string): [number | null, U | null] => {
  if (v === null || v === undefined || v === '') return [null, null];
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0 || n > max) throw new GrowthError(`That ${what} doesn’t look right`);
  if (!ok(unit)) throw new GrowthError(`Pick a unit for the ${what}`);
  return [n, unit];
};

/** `today` is the phone's local date, so a measurement can't be in the future. */
export function validateGrowth(input: unknown, today: string): Growth {
  const b = (input ?? {}) as Record<string, unknown>;
  if (typeof b.client_id !== 'string' || !/^[A-Za-z0-9_-]{8,64}$/.test(b.client_id)) throw new GrowthError('Missing an id from the phone');
  const on = String(b.measured_on ?? '');
  if (!isYmd(on)) throw new GrowthError('Pick the date it was measured');
  if (on > today) throw new GrowthError('That date is in the future');
  const [weight_g, weight_unit] = measure(b.weight_g, b.weight_unit, isWeightUnit, 30_000, 'weight');
  const [length_mm, length_unit] = measure(b.length_mm, b.length_unit, isLengthUnit, 1_300, 'length');
  const [head_mm, head_unit] = measure(b.head_mm, b.head_unit, isLengthUnit, 700, 'head size');
  if (weight_g === null && length_mm === null && head_mm === null) throw new GrowthError('Add a weight, length or head size');
  const id = Number(b.caregiver_id);
  return {
    client_id: b.client_id, measured_on: on, weight_g, weight_unit, length_mm, length_unit, head_mm, head_unit,
    source: b.source === 'doctor' ? 'doctor' : 'home',
    caregiver_id: b.caregiver_id !== null && b.caregiver_id !== undefined && Number.isInteger(id) ? id : null,
    note: b.note ? String(b.note).trim().slice(0, 500) || null : null,
  };
}
