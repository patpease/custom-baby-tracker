// The daily feeding target: how much they should take in a day,
// and how today is going against it. Fed counts bottles and nursing estimates.
//
// The suggestion follows the AAP's rule of thumb (HealthyChildren.org, "Amount
// and Schedule of Baby Formula Feedings"): about 2½ oz a day for each pound of
// body weight, and no more than 32 oz. It's a formula guide; breast-milk
// intake tends to level off at about 25–30 oz a day from 1 to 6 months, which
// is why Settings lets them type their own number instead.
import { G_PER_LB, ML_PER_OZ } from './units.ts';

export const OZ_PER_LB = 2.5;
export const MAX_TARGET_OZ = 32;
/** A typed target must be between these (ml): 1 oz and 50 oz. */
export const TARGET_MIN_ML = ML_PER_OZ;
export const TARGET_MAX_ML = 50 * ML_PER_OZ;
/** The progress bar and pace word wait until 6 AM: before then almost nothing is expected. */
export const PACE_FROM_HOUR = 6;

/** The suggested target from their latest weight, rounded to the half ounce (ml). */
export function suggestedTarget(weightG: number | null | undefined): number | null {
  if (!weightG || weightG <= 0) return null;
  const oz = Math.min(MAX_TARGET_OZ, (weightG / G_PER_LB) * OZ_PER_LB);
  return (Math.round(oz * 2) / 2) * ML_PER_OZ;
}

export interface Target { ml: number; source: 'own' | 'weight' }

/** Their own number wins; otherwise the suggestion from the latest weight; otherwise none. */
export function targetOf(ownMl: number | null | undefined, latestWeightG: number | null | undefined): Target | null {
  if (ownMl && ownMl > 0) return { ml: ownMl, source: 'own' };
  const s = suggestedTarget(latestWeightG);
  return s ? { ml: s, source: 'weight' } : null;
}

/** The newest weight among growth entries (by measured date). */
export function latestWeight<T extends { measured_on: string; weight_g: number | null }>(growth: T[] | null | undefined): T | null {
  return (growth ?? []).filter((g) => g.weight_g).sort((a, b) => b.measured_on.localeCompare(a.measured_on))[0] ?? null;
}

export type PaceWord = 'met' | 'ahead' | 'on track' | 'a little behind' | 'behind';
export interface Pace {
  /** Share of the target taken so far (0–1+). */
  done: number;
  /** Where they'd be by now if the target were spread evenly from midnight (0–1). */
  expected: number;
  /** Null before 6 AM, when the bar stays hidden. */
  word: PaceWord | null;
  show: boolean;
}

/**
 * How today is going. `minuteOfDay` is local minutes since midnight. Within
 * 10% of where they'd be by now is on track; down to 25% under is a little
 * behind; past that, behind; more than 10% over is ahead.
 */
/** Whether a day's feeds reached the target (half a millilitre of rounding allowed). */
export const isMet = (fedMl: number, targetMl: number) => targetMl > 0 && fedMl >= targetMl - 0.5;

export function paceOf(fedMl: number, targetMl: number, minuteOfDay: number): Pace {
  const done = targetMl > 0 ? fedMl / targetMl : 0;
  const expected = Math.min(1, Math.max(0, minuteOfDay / 1440));
  const show = minuteOfDay >= PACE_FROM_HOUR * 60;
  if (!show) return { done, expected, word: null, show };
  const ratio = expected > 0 ? done / expected : 1;
  const word: PaceWord = isMet(fedMl, targetMl) ? 'met' : ratio > 1.1 ? 'ahead' : ratio >= 0.9 ? 'on track' : ratio >= 0.75 ? 'a little behind' : 'behind';
  return { done, expected, word, show };
}

/** Full days (before today) that reached the target. */
export function daysMet(points: { day: string; fedMl: number }[], targetMl: number, today: string): { met: number; of: number } {
  const full = points.filter((p) => p.day < today && p.fedMl > 0);
  return { met: full.filter((p) => isMet(p.fedMl, targetMl)).length, of: full.length };
}
