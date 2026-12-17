// Form pieces shared by the log sheets: when it happened, an amount with its
// unit, minutes, and who did it. Built for one thumb at 3 a.m.: big chips for
// the usual answers, a box for anything else.
import { useEffect, useState } from 'preact/hooks';
import { Seg } from './Seg';
import { toLocalInput, fromLocalInput } from '../dates';
import { mlToVolume, trim, volumeToMl, VOLUME_DECIMALS, VOLUME_UNITS, type VolumeUnit } from '../../shared/units.ts';
import type { Caregiver } from '../api';

/** When it happened (or finished). `value` null means "now". */
/** A time: Now (or `nowLabel`), a few minutes ago, or Earlier…; null means now. `base` seeds Earlier… when it's null. */
export function WhenField({ id, label, value, onChange, nowLabel = 'Now', base }: { id: string; label: string; value: string | null; onChange: (iso: string | null) => void; nowLabel?: string; base?: string }) {
  const AGO = [15, 30, 60];
  const [pick, setPick] = useState(value !== null);
  const minsAgo = value === null ? 0 : Math.round((Date.now() - Date.parse(value)) / 60_000);
  const chip = pick ? 'pick' : value === null ? 'now' : AGO.includes(minsAgo) ? String(minsAgo) : 'pick';
  return (
    <div class="field">
      <span class="field-name" id={`${id}-label`}>{label}</span>
      <div class="chips" role="radiogroup" aria-labelledby={`${id}-label`}>
        <button type="button" role="radio" aria-checked={chip === 'now'} class={`chip ${chip === 'now' ? 'on' : ''}`} onClick={() => { setPick(false); onChange(null); }}>{nowLabel}</button>
        {AGO.map((m) => (
          <button type="button" key={m} role="radio" aria-checked={chip === String(m)} class={`chip ${chip === String(m) ? 'on' : ''}`}
            onClick={() => { setPick(false); onChange(new Date(Date.now() - m * 60_000).toISOString()); }}>
            {m < 60 ? `${m} m ago` : '1 h ago'}
          </button>
        ))}
        <button type="button" role="radio" aria-checked={chip === 'pick'} class={`chip ${chip === 'pick' ? 'on' : ''}`}
          onClick={() => { setPick(true); if (value === null) onChange(base ?? new Date().toISOString()); }}>Earlier…</button>
      </div>
      {chip === 'pick' && (
        <input id={id} type="datetime-local" value={toLocalInput(value ?? new Date().toISOString())} max={toLocalInput(new Date().toISOString())}
          onInput={(e) => e.currentTarget.value && onChange(fromLocalInput(e.currentTarget.value))} aria-label={label} />
      )}
    </div>
  );
}

const num = (s: string) => (s.trim() === '' ? null : Number(s.replace(',', '.')));

/** An amount in oz or ml. The value is ml; switching the unit converts what's shown. */
export function VolumeField({ id, label, ml, unit, onChange, presets }: {
  id: string; label: string; ml: number | null; unit: VolumeUnit; onChange: (ml: number | null, unit: VolumeUnit) => void; presets?: number[];
}) {
  const show = (v: number | null, u: VolumeUnit) => (v === null ? '' : trim(mlToVolume(v, u), u === 'oz' ? 2 : VOLUME_DECIMALS[u]));
  const [text, setText] = useState(() => show(ml, unit));
  useEffect(() => {
    const n = num(text);
    const cur = n === null || !Number.isFinite(n) ? null : volumeToMl(n, unit);
    if (cur === null ? ml !== null : ml === null || Math.abs(cur - ml) > 0.05) setText(show(ml, unit));
  }, [ml, unit]);
  const chips = presets ?? (unit === 'oz' ? [2, 3, 4, 5] : [60, 90, 120, 150]);
  const cur = num(text);
  return (
    <div class="field">
      <label class="field-name" for={id}>{label}</label>
      <div class="unit-row">
        <input id={id} inputMode="decimal" value={text} placeholder={unit === 'oz' ? 'e.g. 4' : 'e.g. 120'}
          onInput={(e) => {
            const t = e.currentTarget.value;
            setText(t);
            const n = num(t);
            onChange(n === null || !Number.isFinite(n) ? null : volumeToMl(n, unit), unit);
          }} />
        <Seg id={`${id}-unit`} label={`${label} unit`} value={unit} options={VOLUME_UNITS.map((u) => ({ value: u, label: u }))}
          onChange={(u) => {
            setText(show(ml, u));
            onChange(ml, u);
          }} />
      </div>
      <div class="chips">
        {chips.map((c) => (
          <button type="button" key={c} class={`chip ${cur === c ? 'on' : ''}`} onClick={() => { setText(String(c)); onChange(volumeToMl(c, unit), unit); }}>
            {c} {unit}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Minutes, with chips for the usual answers. */
/** Minutes from "90" or, with `hours`, "1:30" or "1.5h" too. */
export function parseMinutes(text: string): number | null {
  const t = text.trim().toLowerCase();
  if (!t) return null;
  const hm = t.match(/^(\d+):(\d{1,2})$/);
  if (hm) return Number(hm[1]) * 60 + Number(hm[2]);
  const h = t.match(/^(\d+(?:[.,]\d+)?)\s*h$/);
  if (h) return Math.round(Number(h[1].replace(',', '.')) * 60);
  const n = num(t);
  return n === null || !Number.isFinite(n) || n < 0 ? null : Math.round(n);
}
const chipText = (m: number, hours: boolean) => (!hours || m < 60 ? `${m} m` : m % 60 ? `${Math.floor(m / 60)} h ${m % 60}` : `${m / 60} h`);

/** How long: a few chips and a box for anything else. With `hours`, chips read "1 h 30" and the box takes "1:30". */
export function MinutesField({ id, label, minutes, onChange, options = [5, 10, 15, 20, 30], hours = false }: {
  id: string; label: string; minutes: number | null; onChange: (m: number | null) => void; options?: number[]; hours?: boolean;
}) {
  return (
    <div class="field">
      <label class="field-name" for={id}>{label}</label>
      <div class="chips">
        {options.map((m) => (
          <button type="button" key={m} class={`chip ${minutes === m ? 'on' : ''}`} onClick={() => onChange(minutes === m ? null : m)}>{chipText(m, hours)}</button>
        ))}
        <MinutesBox id={id} label={label} minutes={minutes !== null && !options.includes(minutes) ? minutes : null} hours={hours} onChange={onChange} />
      </div>
    </div>
  );
}

/** Who did it: either caregiver (defaults to this phone's owner). */
export function WhoField({ caregivers, value, onChange }: { caregivers: Caregiver[]; value: number | null; onChange: (id: number) => void }) {
  if (caregivers.length < 2) return null;
  return (
    <div class="field field-inline">
      <span class="field-name">Who</span>
      <Seg id="entry-who" label="Who" value={value === null ? null : String(value)} options={caregivers.map((c) => ({ value: String(c.id), label: c.name }))}
        onChange={(v) => onChange(Number(v))} />
    </div>
  );
}

/** The free box: keeps what was typed ("1:", "1:3") while it's being typed, and shows h:mm for long times. */
function MinutesBox({ id, label, minutes, hours, onChange }: { id: string; label: string; minutes: number | null; hours: boolean; onChange: (m: number | null) => void }) {
  const show = (m: number | null) => (m === null ? '' : hours && m >= 60 ? `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}` : String(m));
  const [text, setText] = useState(() => show(minutes));
  useEffect(() => {
    if (parseMinutes(text) !== minutes) setText(show(minutes));
  }, [minutes]);
  return (
    <input id={id} class="mini-input" inputMode={hours ? 'text' : 'numeric'} placeholder={hours ? 'h:mm' : 'min'} aria-label={`${label}, ${hours ? 'hours and minutes' : 'minutes'}`}
      value={text}
      onInput={(e) => {
        setText(e.currentTarget.value);
        onChange(parseMinutes(e.currentTarget.value));
      }} />
  );
}
