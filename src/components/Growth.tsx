// Growth: measurements from home or the doctor, drawn on the WHO percentile
// curves (girls' or boys', from the baby profile). Birth measurements from the
// profile are the first point.
import { useEffect, useState } from 'preact/hooks';
import { api } from '../api';
import { Say, useApp } from '../App';
import { Sheet } from './Sheet';
import { Seg } from './Seg';
import { LengthInput, WeightInput } from './UnitInput';
import { ChartCard, CurveChart, type XTicks } from './Charts';
import { Icon } from '../icons';
import { pretty, relLower, today } from '../dates';
import { poke } from '../sync';
import { load as loadPref, save as savePref } from '../storage';
import { daysBetween } from '../../shared/age.ts';
import { addDays } from '../../shared/calendar.ts';
import { formatLength, formatWeight, mmToLength, trim, type Units } from '../../shared/units.ts';
import { curves, ordinal, percentile, type Measure } from '../../shared/who.ts';
import { GrowthError, validateGrowth, type Growth } from '../../shared/growth.ts';
import { newCid } from '../../shared/log.ts';

const LABEL: Record<Measure, string> = { weight: 'Weight', length: 'Length', head: 'Head' };
const MONTH = 30.4375;

/** A measurement in the units shown on the chart (Settings defaults). */
function shown(measure: Measure, metric: number, units: Units): number {
  if (measure === 'weight') return units.weight_unit === 'kg' ? metric / 1000 : metric / 453.59237;
  return mmToLength(metric, units.length_unit);
}
const unitOf = (measure: Measure, units: Units) => (measure === 'weight' ? units.weight_unit : units.length_unit);
const metricOf = (g: Growth, m: Measure) => (m === 'weight' ? g.weight_g : m === 'length' ? g.length_mm : g.head_mm);
/** WHO tables are in kg and cm. */
const whoValue = (m: Measure, metric: number) => (m === 'weight' ? metric / 1000 : metric / 10);
const fmt = (m: Measure, metric: number, units: Units) => (m === 'weight' ? formatWeight(metric, units.weight_unit) : formatLength(metric, units.length_unit));

export function useGrowth() {
  const { growthVersion } = useApp();
  const [growth, setGrowth] = useState<Growth[] | null>(null);
  const load = () => api<{ growth: Growth[] }>('/api/growth').then((r) => setGrowth(r.growth)).catch(() => setGrowth((g) => g ?? []));
  useEffect(() => {
    load();
  }, [growthVersion]);
  return { growth, reload: load };
}

type Where = 'both' | 'doctor' | 'home';
const WHERE_KEY = 'ct.growth.where';
const readWhere = (): Where => {
  const v = loadPref(WHERE_KEY);
  return v === 'doctor' || v === 'home' ? v : 'both';
};
const WHERE_TEXT: Record<'doctor' | 'home', string> = { doctor: 'at the doctor', home: 'at home' };

/** "Dec 3" for a day of their life. */
function dayLabel(birth: string, day: number) {
  const [y, m, d] = addDays(birth, Math.round(day)).split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

/** Age ticks for the days in view: months zoomed out, then weeks, then dates. */
function ageTicks(birth: string, a: number, b: number): XTicks {
  const span = b - a;
  const every = (step: number) => {
    const at: number[] = [];
    for (let v = Math.ceil(a / step - 1e-9) * step; v <= b + 1e-9; v += step) at.push(Math.round(v * 100) / 100);
    return at;
  };
  if (span >= 85) {
    const months = span / MONTH;
    return { at: every((months <= 6 ? 1 : months <= 12 ? 2 : 3) * MONTH), fmt: (d) => `${Math.round(d / MONTH)} mo` };
  }
  if (span > 21) return { at: every(7 * Math.max(1, Math.ceil(span / 7 / 6))), fmt: (d) => `${Math.round(d / 7)} wk` };
  return { at: every(Math.max(1, Math.ceil(span / 6))), fmt: (d) => dayLabel(birth, d) };
}

/** The chart, with Weight / Length / Head and Both / Doctor / Home switches. */
export function GrowthChart({ growth, compact = false }: { growth: Growth[]; compact?: boolean }) {
  const { baby, units } = useApp();
  const [measure, setMeasure] = useState<Measure>('weight');
  const [where, setWhereState] = useState<Where>(readWhere);
  const setWhere = (v: Where) => {
    setWhereState(v);
    savePref(WHERE_KEY, v === 'both' ? null : v);
  };
  if (!baby?.birth_date) return <p class="muted small"><Say t="Add {name’s} birth date on the Baby tab to see {their} growth on the WHO curves." /></p>;
  const sex = baby.sex ?? 'girl';
  const birth = baby.birth_date;
  const birthPoint: Growth = {
    client_id: 'birth', measured_on: birth, weight_g: baby.birth_weight_g, weight_unit: baby.birth_weight_unit,
    length_mm: baby.birth_length_mm, length_unit: baby.birth_length_unit, head_mm: baby.birth_head_mm, head_unit: baby.birth_head_unit,
    source: 'doctor', caregiver_id: null, note: null,
  };
  const every = [birthPoint, ...growth].filter((g) => metricOf(g, measure) !== null && g.measured_on >= birth).sort((a, b) => a.measured_on.localeCompare(b.measured_on));
  const all = every.filter((g) => where === 'both' || g.source === where);
  const ageNow = daysBetween(birth, today());
  // The axis follows every measurement, so switching Doctor / Home doesn't move it.
  const lastAge = every.length ? daysBetween(birth, every[every.length - 1].measured_on) : 0;
  const xMax = Math.min(731, Math.max(91, ageNow + 21, lastAge + 21));
  const toShown = (who: number) => shown(measure, measure === 'weight' ? who * 1000 : who * 10, units);
  const cs = curves(measure, sex, xMax).map((c) => ({ label: `${c.p}th`.replace('3th', '3rd'), main: c.p === 50, points: c.points.map((p) => ({ x: p.day, y: toShown(p.value) })) }));
  const isBirth = (g: Growth) => g.client_id === 'birth';
  const points = all.map((g) => {
    const day = daysBetween(birth, g.measured_on);
    const metric = metricOf(g, measure)!;
    const p = percentile(measure, sex, day, whoValue(measure, metric));
    const when = isBirth(g) ? 'Birth' : `${pretty(g.measured_on)} ${WHERE_TEXT[g.source]}`;
    return { x: day, y: shown(measure, metric, units), hollow: g.source === 'home', tip: `${when} · ${fmt(measure, metric, units)} · ${ordinal(p)} percentile`, p, g, metric };
  });
  const latest = points[points.length - 1];
  const u = unitOf(measure, units);
  const m = LABEL[measure].toLowerCase();
  const rings = where === 'both' && points.some((p) => p.hollow);
  return (
    <ChartCard
      title={compact ? `Growth · ${m}` : 'Growth'}
      sub={latest ? <>Latest {m} <b>{fmt(measure, latest.metric, units)}</b>, {ordinal(latest.p)} percentile ({isBirth(latest.g) ? 'at birth' : `${relLower(pretty(latest.g.measured_on))} ${WHERE_TEXT[latest.g.source]}`})</>
        : `No ${m} measurements${where === 'both' ? '' : ` ${WHERE_TEXT[where]}`} yet.`}
      table={where === 'both'
        ? { head: ['Date', 'Where', LABEL[measure], 'Percentile'], rows: points.map((p) => [isBirth(p.g) ? 'Birth' : pretty(p.g.measured_on), p.g.source === 'home' ? 'Home' : 'Doctor', fmt(measure, p.metric, units), ordinal(p.p)]) }
        : { head: ['Date', 'Age', LABEL[measure], 'Percentile'], rows: points.map((p) => [isBirth(p.g) ? 'Birth' : pretty(p.g.measured_on), `${Math.round(p.x / 7)} wk`, fmt(measure, p.metric, units), ordinal(p.p)]) }}>
      <Seg id={`growth-measure${compact ? '-c' : ''}`} label="Measurement" value={measure} wide
        options={[{ value: 'weight', label: 'Weight' }, { value: 'length', label: 'Length' }, { value: 'head', label: 'Head' }]} onChange={setMeasure} />
      <Seg id={`growth-where${compact ? '-c' : ''}`} label="Where it was measured" value={where} wide
        options={[{ value: 'both', label: 'Both' }, { value: 'doctor', label: 'Doctor' }, { value: 'home', label: 'Home' }]} onChange={setWhere} />
      <CurveChart curves={cs} points={points} xMax={xMax} ticksFor={(a, b) => ageTicks(birth, a, b)}
        fmtTick={(v, dec) => trim(v, dec)} height={compact ? 200 : 240} />
      {rings && <p class="chart-legend k-growth"><span><i class="sw-pt" />At the doctor</span><span><i class="sw-ring" />At home</span></p>}
      <p class="chart-note">WHO Child Growth Standards, {sex === 'boy' ? 'boys' : 'girls'}, in {u}. Lines are the 3rd to 97th percentiles; the middle one is the median. Pinch the chart to zoom in.</p>
    </ChartCard>
  );
}

/** The Baby page's growth section: chart, list, and add / edit. */
export function GrowthSection() {
  const { units } = useApp();
  const { growth, reload } = useGrowth();
  const [open, setOpen] = useState<Growth | 'new' | null>(null);
  if (growth === null) return <p class="loading">Loading growth…</p>;
  const list = [...growth].sort((a, b) => b.measured_on.localeCompare(a.measured_on));
  return (
    <>
      <GrowthChart growth={growth} />
      <section class="card">
        <div class="chart-head">
          <h2>Measurements</h2>
          <button type="button" class="btn btn-sm btn-primary" onClick={() => setOpen('new')}><Icon name="actions/plus" />Add</button>
        </div>
        {list.length === 0 ? <p class="muted small">None yet. Add one after a weigh-in at home or a doctor’s visit.</p> : (
          <ul class="entry-list">
            {list.map((g) => (
              <li key={g.client_id}>
                <button type="button" class="entry-row k-growth" onClick={() => setOpen(g)}>
                  <span class="entry-icon"><Icon name={g.source === 'doctor' ? 'options/doctor' : 'options/home'} /></span>
                  <span class="entry-text">
                    <b>{[g.weight_g && formatWeight(g.weight_g, units.weight_unit), g.length_mm && formatLength(g.length_mm, units.length_unit), g.head_mm && `head ${formatLength(g.head_mm, units.length_unit)}`].filter(Boolean).join(' · ')}</b>
                    <small class="muted">{pretty(g.measured_on)} · {g.source === 'doctor' ? 'at the doctor' : 'at home'}{g.note ? ` · ${g.note}` : ''}</small>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
      {open && <GrowthSheet existing={open === 'new' ? undefined : open} onClose={() => setOpen(null)} onSaved={reload} />}
    </>
  );
}

function GrowthSheet({ existing, onClose, onSaved }: { existing?: Growth; onClose: () => void; onSaved: () => void }) {
  const { units, me, toast } = useApp();
  const [on, setOn] = useState(existing?.measured_on ?? today());
  const [g, setG] = useState({
    weight_g: existing?.weight_g ?? null, weight_unit: existing?.weight_unit ?? units.weight_unit,
    length_mm: existing?.length_mm ?? null, length_unit: existing?.length_unit ?? units.length_unit,
    head_mm: existing?.head_mm ?? null, head_unit: existing?.head_unit ?? units.length_unit,
  });
  const [source, setSource] = useState<'home' | 'doctor'>(existing?.source ?? 'doctor');
  const [note, setNote] = useState(existing?.note ?? '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save(e: Event) {
    e.preventDefault();
    setError(null);
    let rec: Growth;
    try {
      rec = validateGrowth({ client_id: existing?.client_id ?? newCid(), measured_on: on, ...g, source, note, caregiver_id: existing?.caregiver_id ?? me }, today());
    } catch (err) {
      return setError(err instanceof GrowthError ? err.message : String(err));
    }
    setBusy(true);
    try {
      await api('/api/growth', { method: 'PUT', body: rec });
      onSaved();
      poke();
      toast(existing ? 'Saved' : 'Measurement added');
      onClose();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!existing) return;
    try {
      await api(`/api/growth/${existing.client_id}`, { method: 'DELETE' });
      onSaved();
      poke();
      toast('Deleted', { label: 'Undo', run: () => api(`/api/growth/${existing.client_id}/restore`, { method: 'POST' }).then(() => { onSaved(); poke(); }) });
      onClose();
    } catch (err: any) {
      setError(err.message);
    }
  }

  return (
    <Sheet title={existing ? 'Edit measurement' : 'New measurement'} onClose={onClose}>
      <form class="form entry k-growth" onSubmit={save}>
        <label>
          Measured on
          <input id="growth-date" type="date" value={on} max={today()} onInput={(e) => setOn(e.currentTarget.value)} />
        </label>
        <WeightInput id="growth-weight" label="Weight" grams={g.weight_g} unit={g.weight_unit} onChange={(v, u) => setG({ ...g, weight_g: v, weight_unit: u })} />
        <LengthInput id="growth-length" label="Length" mm={g.length_mm} unit={g.length_unit} onChange={(v, u) => setG({ ...g, length_mm: v, length_unit: u })} />
        <LengthInput id="growth-head" label="Head" mm={g.head_mm} unit={g.head_unit} onChange={(v, u) => setG({ ...g, head_mm: v, head_unit: u })} />
        <div class="icon-choices">
          {(['doctor', 'home'] as const).map((s) => (
            <button type="button" key={s} class={`icon-choice ${source === s ? 'on' : ''}`} aria-pressed={source === s} onClick={() => setSource(s)}>
              <Icon name={`options/${s}`} />{s === 'doctor' ? 'At the doctor' : 'At home'}
            </button>
          ))}
        </div>
        <label>
          Note <span class="muted">(optional)</span>
          <input id="growth-note" value={note} onInput={(e) => setNote(e.currentTarget.value)} maxLength={500} />
        </label>
        {error && <p class="error">{error}</p>}
        <div class="form-actions">
          {existing && <button type="button" class="btn btn-danger-link" onClick={remove}><Icon name="actions/delete" />Delete</button>}
          <button class="btn btn-primary btn-grow" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
        </div>
      </form>
    </Sheet>
  );
}

