// The baby's profile: what the API accepts, checked the same way on both sides.
import { isPronouns, type Pronouns } from './pronouns.ts';
import { isLengthUnit, isWeightUnit, type LengthUnit, type WeightUnit } from './units.ts';

export interface Baby {
  name: string;
  sex: 'girl' | 'boy' | null;
  /** How the app talks about the baby; null means from sex (shared/pronouns.ts). */
  pronouns: Pronouns | null;
  birth_date: string | null;
  birth_time: string | null;
  birth_weight_g: number | null;
  birth_weight_unit: WeightUnit | null;
  birth_length_mm: number | null;
  birth_length_unit: LengthUnit | null;
  birth_head_mm: number | null;
  birth_head_unit: LengthUnit | null;
}

/** The writable columns, in order. Anything else in a request is ignored. */
export const BABY_FIELDS = [
  'name', 'sex', 'pronouns', 'birth_date', 'birth_time',
  'birth_weight_g', 'birth_weight_unit', 'birth_length_mm', 'birth_length_unit', 'birth_head_mm', 'birth_head_unit',
] as const satisfies readonly (keyof Baby)[];

export class ValidationError extends Error {}

const isYmd = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && new Date(`${s}T00:00:00Z`).toISOString().startsWith(s);

/** Measurement in metric with its unit; both or neither. Limits are generous newborn-to-toddler bounds. */
function measure<U>(v: unknown, unit: unknown, isUnit: (u: unknown) => u is U, max: number, what: string): [number | null, U | null] {
  if (v === null || v === undefined || v === '') return [null, null];
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0 || n > max) throw new ValidationError(`That ${what} doesn’t look right`);
  if (!isUnit(unit)) throw new ValidationError(`Pick a unit for the ${what}`);
  return [n, unit];
}

export function validateBaby(input: unknown): Baby {
  const b = (input ?? {}) as Record<string, unknown>;
  const name = String(b.name ?? '').trim();
  if (!name) throw new ValidationError('Add a name');
  if (name.length > 40) throw new ValidationError('That name is too long');
  const sex = b.sex === 'girl' || b.sex === 'boy' ? b.sex : null;
  const pronouns = isPronouns(b.pronouns) ? b.pronouns : null;
  const birth_date = b.birth_date ? String(b.birth_date) : null;
  if (birth_date && !isYmd(birth_date)) throw new ValidationError('That birth date doesn’t look right');
  const birth_time = b.birth_time ? String(b.birth_time) : null;
  if (birth_time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(birth_time)) throw new ValidationError('That birth time doesn’t look right');
  const [birth_weight_g, birth_weight_unit] = measure(b.birth_weight_g, b.birth_weight_unit, isWeightUnit, 10_000, 'birth weight');
  const [birth_length_mm, birth_length_unit] = measure(b.birth_length_mm, b.birth_length_unit, isLengthUnit, 1_000, 'birth length');
  const [birth_head_mm, birth_head_unit] = measure(b.birth_head_mm, b.birth_head_unit, isLengthUnit, 600, 'head size');
  return { name, sex, pronouns, birth_date, birth_time, birth_weight_g, birth_weight_unit, birth_length_mm, birth_length_unit, birth_head_mm, birth_head_unit };
}
