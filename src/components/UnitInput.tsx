// Number inputs with a unit switch. The value lives in metric (mm, grams);
// what you type stays as typed, and switching the unit converts it.
import { useEffect, useState } from 'preact/hooks';
import { Seg } from './Seg';
import {
  LENGTH_DECIMALS, LENGTH_UNITS, WEIGHT_UNITS, gramsToWeight, lengthToMm, mmToLength, trim, weightToGrams,
  type LengthUnit, type WeightUnit,
} from '../../shared/units.ts';

const num = (s: string) => (s.trim() === '' ? null : Number(s.replace(',', '.')));
const close = (a: number | null, b: number | null) => (a === null || b === null ? a === b : Math.abs(a - b) < 0.01);

export function LengthInput({ id, label, mm, unit, onChange }: {
  id: string; label: string; mm: number | null; unit: LengthUnit; onChange: (mm: number | null, unit: LengthUnit) => void;
}) {
  const show = (v: number | null, u: LengthUnit) => (v === null ? '' : trim(mmToLength(v, u), LENGTH_DECIMALS[u]));
  const [text, setText] = useState(() => show(mm, unit));
  // Only rewrite the box when the value changed from outside (the other phone, a reset).
  useEffect(() => {
    const n = num(text);
    if (!close(n === null ? null : lengthToMm(n, unit), mm)) setText(show(mm, unit));
  }, [mm, unit]);

  return (
    <div class="unit-field">
      <label for={id}>{label}</label>
      <div class="unit-row">
        <input
          id={id}
          inputMode="decimal"
          value={text}
          placeholder={unit === 'in' ? 'e.g. 20.5' : 'e.g. 52'}
          onInput={(e) => {
            const t = e.currentTarget.value;
            setText(t);
            const n = num(t);
            onChange(n === null || !Number.isFinite(n) ? null : lengthToMm(n, unit), unit);
          }}
        />
        <Seg id={`${id}-unit`} label={`${label} unit`} value={unit} options={LENGTH_UNITS.map((u) => ({ value: u, label: u }))}
          onChange={(u) => {
            setText(show(mm, u));
            onChange(mm, u);
          }} />
      </div>
    </div>
  );
}

export function WeightInput({ id, label, grams, unit, onChange }: {
  id: string; label: string; grams: number | null; unit: WeightUnit; onChange: (g: number | null, unit: WeightUnit) => void;
}) {
  const parts = (g: number | null, u: WeightUnit) => {
    if (g === null) return { a: '', b: '' };
    const p = gramsToWeight(g, u);
    return u === 'kg' ? { a: trim(p.kg!, 3), b: '' } : { a: String(p.lb), b: trim(p.oz!, 1) };
  };
  const [text, setText] = useState(() => parts(grams, unit));
  const toGrams = (t: { a: string; b: string }, u: WeightUnit) => {
    const a = num(t.a);
    const b = num(t.b);
    if (a === null && b === null) return null;
    if (!Number.isFinite(a ?? 0) || !Number.isFinite(b ?? 0)) return null;
    return u === 'kg' ? weightToGrams({ kg: a ?? 0 }, u) : weightToGrams({ lb: a ?? 0, oz: b ?? 0 }, u);
  };
  useEffect(() => {
    if (!close(toGrams(text, unit), grams)) setText(parts(grams, unit));
  }, [grams, unit]);

  const edit = (t: { a: string; b: string }) => {
    setText(t);
    onChange(toGrams(t, unit), unit);
  };

  return (
    <div class="unit-field">
      <label for={id}>{label}</label>
      <div class="unit-row">
        {unit === 'kg' ? (
          <input id={id} inputMode="decimal" value={text.a} placeholder="e.g. 3.4" onInput={(e) => edit({ a: e.currentTarget.value, b: '' })} />
        ) : (
          <span class="lb-oz">
            <input id={id} inputMode="numeric" value={text.a} placeholder="lb" aria-label={`${label}, pounds`} onInput={(e) => edit({ ...text, a: e.currentTarget.value })} />
            <input id={`${id}-oz`} inputMode="decimal" value={text.b} placeholder="oz" aria-label={`${label}, ounces`} onInput={(e) => edit({ ...text, b: e.currentTarget.value })} />
          </span>
        )}
        <Seg id={`${id}-unit`} label={`${label} unit`} value={unit} options={WEIGHT_UNITS.map((u) => ({ value: u, label: u }))}
          onChange={(u) => {
            setText(parts(grams, u));
            onChange(grams, u);
          }} />
      </div>
    </div>
  );
}
