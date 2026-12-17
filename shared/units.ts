// Units. Every amount is stored in metric (ml, grams, mm) at full precision,
// with the unit it was typed in kept alongside. Inputs let you pick the unit;
// reports convert to the defaults chosen in Settings.

export type VolumeUnit = 'oz' | 'ml';
export type WeightUnit = 'lb' | 'kg';
export type LengthUnit = 'in' | 'cm';
export interface Units { volume_unit: VolumeUnit; weight_unit: WeightUnit; length_unit: LengthUnit }

export const DEFAULT_UNITS: Units = { volume_unit: 'oz', weight_unit: 'lb', length_unit: 'in' };
export const VOLUME_UNITS: readonly VolumeUnit[] = ['oz', 'ml'];
export const WEIGHT_UNITS: readonly WeightUnit[] = ['lb', 'kg'];
export const LENGTH_UNITS: readonly LengthUnit[] = ['in', 'cm'];

export const ML_PER_OZ = 29.5735295625; // US fluid ounce
export const G_PER_LB = 453.59237;
export const G_PER_OZ = G_PER_LB / 16;
export const MM_PER_IN = 25.4;

export const isVolumeUnit = (v: unknown): v is VolumeUnit => v === 'oz' || v === 'ml';
export const isWeightUnit = (v: unknown): v is WeightUnit => v === 'lb' || v === 'kg';
export const isLengthUnit = (v: unknown): v is LengthUnit => v === 'in' || v === 'cm';

/** Rounds for display and drops trailing zeros: 4.50 → "4.5", 3.0 → "3". */
export function trim(n: number, decimals: number): string {
  return String(Number(n.toFixed(decimals)));
}

// ── volume (bottles, pumping) ───────────────────────────────────────────────
export const volumeToMl = (value: number, unit: VolumeUnit) => (unit === 'oz' ? value * ML_PER_OZ : value);
export const mlToVolume = (ml: number, unit: VolumeUnit) => (unit === 'oz' ? ml / ML_PER_OZ : ml);
/** Oz to 0.1 (bottles are marked in quarters and halves), ml to whole numbers. */
export const VOLUME_DECIMALS: Record<VolumeUnit, number> = { oz: 1, ml: 0 };
export const formatVolume = (ml: number, unit: VolumeUnit) => `${trim(mlToVolume(ml, unit), VOLUME_DECIMALS[unit])} ${unit}`;

// ── weight (growth) ─────────────────────────────────────────────────────────
/** Pounds are typed as pounds + ounces; kilograms as one number. */
export interface WeightParts { lb?: number; oz?: number; kg?: number }
export function weightToGrams(parts: WeightParts, unit: WeightUnit): number {
  return unit === 'kg' ? (parts.kg ?? 0) * 1000 : (parts.lb ?? 0) * G_PER_LB + (parts.oz ?? 0) * G_PER_OZ;
}
/** Splits grams back into the parts typed. Ounces to 0.1; kilograms to 0.001. */
export function gramsToWeight(g: number, unit: WeightUnit): WeightParts {
  if (unit === 'kg') return { kg: Number((g / 1000).toFixed(3)) };
  let lb = Math.floor(g / G_PER_LB);
  let oz = Number(((g - lb * G_PER_LB) / G_PER_OZ).toFixed(1));
  if (oz >= 16) {
    lb += 1;
    oz = Number((oz - 16).toFixed(1));
  }
  return { lb, oz };
}
export function formatWeight(g: number, unit: WeightUnit): string {
  const p = gramsToWeight(g, unit);
  return unit === 'kg' ? `${trim(p.kg!, 2)} kg` : `${p.lb} lb ${trim(p.oz!, 1)} oz`;
}

// ── length (length, head circumference) ─────────────────────────────────────
export const lengthToMm = (value: number, unit: LengthUnit) => (unit === 'in' ? value * MM_PER_IN : value * 10);
export const mmToLength = (mm: number, unit: LengthUnit) => (unit === 'in' ? mm / MM_PER_IN : mm / 10);
/** Inches to 0.01 (tape measures read to an eighth), centimetres to 0.1. */
export const LENGTH_DECIMALS: Record<LengthUnit, number> = { in: 2, cm: 1 };
export const formatLength = (mm: number, unit: LengthUnit) => `${trim(mmToLength(mm, unit), 1)} ${unit}`;
