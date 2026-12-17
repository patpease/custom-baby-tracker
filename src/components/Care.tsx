// Health, part 2: temperatures and sick days, doctor visits and vaccines.
// Rules and the AAP schedules are in shared/care.ts. On Today: a fever alert
// and the next visit; in Baby → Health: the Sick, Visits and Vaccines tabs.
import { useEffect, useState } from 'preact/hooks';
import { api } from '../api';
import { Say, useApp } from '../App';
import { poke } from '../sync';
import { Sheet } from './Sheet';
import { Seg } from './Seg';
import { WhenField, WhoField } from './Fields';
import { LengthInput, WeightInput } from './UnitInput';
import { useGrowth } from './Growth';
import { Icon } from '../icons';
import { clock, pretty, relLower, today, tzOffset } from '../dates';
import { daysBetween } from '../../shared/age.ts';
import { newCid } from '../../shared/log.ts';
import type { Growth } from '../../shared/growth.ts';
import {
  METHODS, METHOD_LABEL, SCREENING_LABEL, SYMPTOMS, SYMPTOM_LABEL, VACCINES, cToF, dueBy, feverAdvice, fToC, nextVisitAlert, screeningsOf, showTemp,
  vaccineName, vaccinePlan, wellPlan, wellVisit, windowLabel,
  type Method, type ScreeningResult, type Temp, type TempUnit, type VaccineDose, type Visit,
} from '../../shared/care.ts';

export interface CareData { temps: Temp[]; visits: Visit[]; vaccines: VaccineDose[] }

export function useCare() {
  const { healthVersion } = useApp();
  const [data, setData] = useState<CareData | null>(null);
  const load = () => api<CareData>('/api/care').then(setData).catch(() => setData((d) => d ?? { temps: [], visits: [], vaccines: [] }));
  useEffect(() => {
    load();
  }, [healthVersion]);
  return { data, reload: load };
}

const changed = (reload: () => void) => {
  reload();
  poke();
};
const day = (ymd: string) => relLower(pretty(ymd));
const ageDaysNow = (birth: string | null | undefined) => (birth ? daysBetween(birth, today()) : null);
const timeLabel = (hm: string | null) => (hm ? clock(new Date(`2000-01-01T${hm}:00`).toISOString()) : '');

async function remove(table: string, cid: string, reload: () => void, toast: (m: string, a?: { label: string; run: () => void }) => void, said: string) {
  await api(`/api/care/${table}/${cid}`, { method: 'DELETE' });
  changed(reload);
  toast(said, { label: 'Undo', run: () => api(`/api/care/${table}/${cid}/restore`, { method: 'POST' }).then(() => changed(reload)) });
}

// ── temperatures ────────────────────────────────────────────────────────────
export function TempSheet({ existing, onClose, onSaved }: { existing?: Temp; onClose: () => void; onSaved: () => void }) {
  const { baby, caregivers, me, toast } = useApp();
  const [unit, setUnit] = useState<TempUnit>(existing?.temp_unit ?? 'F');
  const [value, setValue] = useState<string>(existing ? (existing.temp_unit === 'F' ? cToF(existing.temp_c) : existing.temp_c).toFixed(1) : '');
  const [method, setMethod] = useState<Method>(existing?.method ?? 'rectal');
  const [symptoms, setSymptoms] = useState<string[]>(existing?.symptoms ? existing.symptoms.split(',') : []);
  const [when, setWhen] = useState<string | null>(existing?.taken_at ?? null);
  const [who, setWho] = useState<number | null>(existing?.caregiver_id ?? me);
  const [note, setNote] = useState(existing?.note ?? '');
  const [error, setError] = useState<string | null>(null);
  const num = Number(value.replace(',', '.'));
  const tempC = value.trim() && Number.isFinite(num) ? (unit === 'F' ? fToC(num) : num) : null;
  const advice = tempC !== null && tempC > 33 && tempC < 43 ? feverAdvice({ temp_c: tempC, method, symptoms: symptoms.join(',') }, ageDaysNow(baby?.birth_date)) : null;
  const toggle = (s: string) => setSymptoms(symptoms.includes(s) ? symptoms.filter((x) => x !== s) : [...symptoms, s]);

  async function save(e: Event) {
    e.preventDefault();
    setError(null);
    try {
      const cid = existing?.client_id ?? newCid();
      await api('/api/care/temps', { method: 'PUT', body: { client_id: cid, taken_at: when ?? new Date().toISOString(), tz_offset: existing?.tz_offset ?? tzOffset(), temp_c: tempC, temp_unit: unit, method, symptoms: symptoms.join(','), note, caregiver_id: who } });
      onSaved();
      toast(existing ? 'Saved' : 'Temperature saved');
      onClose();
    } catch (err: any) {
      setError(err.message);
    }
  }

  return (
    <Sheet title={existing ? 'Edit temperature' : 'Temperature'} onClose={onClose}>
      <form class="form" onSubmit={save}>
        <div class="unit-field">
          <label for="temp-value">Temperature</label>
          <div class="unit-row">
            <input id="temp-value" inputMode="decimal" value={value} placeholder={unit === 'F' ? '98.6' : '37.0'} onInput={(e) => setValue(e.currentTarget.value)} />
            <Seg id="temp-unit" label="Unit" value={unit} options={[{ value: 'F', label: '°F' }, { value: 'C', label: '°C' }]}
              onChange={(u) => { if (tempC !== null) setValue((u === 'F' ? cToF(tempC) : tempC).toFixed(1)); setUnit(u); }} />
          </div>
        </div>
        <div class="field">
          <span class="field-name">How it was taken</span>
          <div class="chips">
            {METHODS.map((m) => <button type="button" key={m} class={`chip ${method === m ? 'on' : ''}`} aria-pressed={method === m} onClick={() => setMethod(m)}>{METHOD_LABEL[m]}</button>)}
          </div>
        </div>
        {advice && (
          <div class={`care-advice is-${advice.level}`} role={advice.level === 'call-now' ? 'alert' : undefined}>
            <b>{advice.title}</b>
            <span><Say t={advice.detail} /></span>
            {advice.tip && <small>{advice.tip}</small>}
          </div>
        )}
        <div class="field">
          <span class="field-name">Anything else? <span class="muted">(optional)</span></span>
          <div class="chips">
            {SYMPTOMS.map((s) => <button type="button" key={s} class={`chip ${symptoms.includes(s) ? 'on' : ''}`} aria-pressed={symptoms.includes(s)} onClick={() => toggle(s)}>{SYMPTOM_LABEL[s]}</button>)}
          </div>
        </div>
        <WhenField id="temp-when" label="When" value={when} onChange={setWhen} />
        <WhoField caregivers={caregivers} value={who} onChange={setWho} />
        <label>
          Note <span class="muted">(optional)</span>
          <input id="temp-note" value={note} onInput={(e) => setNote(e.currentTarget.value)} maxLength={500} />
        </label>
        {error && <p class="error">{error}</p>}
        <div class="form-actions">
          {existing && <button type="button" class="btn btn-danger-link" onClick={() => remove('temps', existing.client_id, onSaved, toast, 'Temperature removed').then(onClose)}><Icon name="actions/delete" />Delete</button>}
          <button class="btn btn-primary btn-grow">Save</button>
        </div>
      </form>
    </Sheet>
  );
}

/** Today: the latest reading in the last day, if it was a fever. */
export function FeverAlert({ data, onOpen }: { data: CareData; onOpen: (t: Temp) => void }) {
  const { baby } = useApp();
  const recent = data.temps.filter((t) => Date.now() - Date.parse(t.taken_at) < 86_400_000).sort((a, b) => b.taken_at.localeCompare(a.taken_at))[0];
  if (!recent) return null;
  const advice = feverAdvice(recent, ageDaysNow(baby?.birth_date));
  if (advice.level === 'ok') return null;
  return (
    <button type="button" class={`card care-advice care-alert is-${advice.level}`} onClick={() => onOpen(recent)}>
      <Icon name="log/temp" />
      <span>
        <b>{advice.title}</b>
        <span><Say t={advice.detail} /></span>
        <small>{showTemp(recent.temp_c, recent.temp_unit)} {METHOD_LABEL[recent.method].toLowerCase()} at {clock(recent.taken_at)}</small>
      </span>
    </button>
  );
}

/** Today: a visit booked in the next week, or a well visit due soon and not booked yet. */
export function VisitCard({ data, onOpen }: { data: CareData; onOpen: (v: Visit | { well_key: string }) => void }) {
  const { baby } = useApp();
  const alert = nextVisitAlert(baby?.birth_date ?? null, data.visits, today());
  if (!alert) return null;
  if (alert.kind === 'booked') {
    const v = alert.visit;
    const q = (v.questions ?? '').split('\n').filter((l) => l.trim()).length;
    return (
      <button type="button" class="card care-visit" onClick={() => onOpen(v)}>
        <Icon name="log/visit" />
        <span>
          <b>{alert.w ? `${alert.w.label} visit` : v.kind === 'sick' ? 'Sick visit' : 'Doctor visit'}</b>
          <small class="muted">{pretty(v.visit_on)}{v.visit_time ? ` · ${timeLabel(v.visit_time)}` : ''}{v.doctor ? ` · ${v.doctor}` : ''}{q ? ` · ${q} ${q === 1 ? 'question' : 'questions'} to ask` : ' · add questions to ask'}</small>
        </span>
      </button>
    );
  }
  return (
    <button type="button" class="card care-visit" onClick={() => onOpen({ well_key: alert.w.key })}>
      <Icon name="log/visit" />
      <span>
        <b>{alert.w.label} checkup due {day(alert.due)}</b>
        <small class="muted">Not booked yet. Tap to add the appointment.</small>
      </span>
    </button>
  );
}

// ── visits ──────────────────────────────────────────────────────────────────
export function VisitSheet({ existing, wellKey, data, onClose, onSaved }: {
  existing?: Visit; wellKey?: string; data: CareData; onClose: () => void; onSaved: () => void;
}) {
  const { baby, units, me, toast } = useApp();
  const { growth, reload: reloadGrowth } = useGrowth();
  const birth = baby?.birth_date ?? null;
  const w = wellVisit(existing?.well_key ?? wellKey);
  const [kind, setKind] = useState<'well' | 'sick' | 'other'>(existing?.kind ?? (wellKey ? 'well' : 'sick'));
  const [on, setOn] = useState(existing?.visit_on ?? today());
  const [time, setTime] = useState(existing?.visit_time ?? '');
  const [doctor, setDoctor] = useState(existing?.doctor ?? '');
  const [questions, setQuestions] = useState(existing?.questions ?? '');
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [done, setDone] = useState(!!existing?.done);
  const g0 = existing?.growth_cid ? (growth ?? []).find((x) => x.client_id === existing.growth_cid) : undefined;
  const [g, setG] = useState({ weight_g: g0?.weight_g ?? null, weight_unit: g0?.weight_unit ?? units.weight_unit, length_mm: g0?.length_mm ?? null, length_unit: g0?.length_unit ?? units.length_unit, head_mm: g0?.head_mm ?? null, head_unit: g0?.head_unit ?? units.length_unit });
  const [screens, setScreens] = useState<ScreeningResult[]>(existing ? screeningsOf(existing) : (w?.screenings ?? []).map((key) => ({ key, result: null })));
  const due = birth ? dueBy(birth, data.vaccines, on).filter((x) => x.state === 'due' || x.state === 'late') : [];
  const [shots, setShots] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const shotKey = (k: string, n: number) => `${k}:${n}`;
  const givenHere = data.vaccines.filter((v) => existing && v.visit_cid === existing.client_id);

  // Measurements typed in after loading (growth arrives a moment later).
  useEffect(() => {
    if (g0) setG({ weight_g: g0.weight_g, weight_unit: g0.weight_unit ?? units.weight_unit, length_mm: g0.length_mm, length_unit: g0.length_unit ?? units.length_unit, head_mm: g0.head_mm, head_unit: g0.head_unit ?? units.length_unit });
  }, [g0?.client_id]);

  async function save(e: Event) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const cid = existing?.client_id ?? newCid();
      const measured = done && (g.weight_g || g.length_mm || g.head_mm);
      const growthCid = measured ? existing?.growth_cid ?? newCid() : existing?.growth_cid ?? null;
      await api('/api/care/visits', { method: 'PUT', body: { client_id: cid, kind, well_key: kind === 'well' ? w?.key ?? null : null, visit_on: on, visit_time: time, doctor, questions, notes, screenings: screens, growth_cid: growthCid, done } });
      if (measured) {
        const rec: Partial<Growth> = { client_id: growthCid!, measured_on: on, ...g, source: 'doctor', caregiver_id: g0?.caregiver_id ?? me, note: w ? `${w.label} visit` : 'Doctor visit' };
        await api('/api/growth', { method: 'PUT', body: rec });
        reloadGrowth();
      }
      for (const k of shots) {
        const [vaccine, n] = k.split(':');
        await api('/api/care/vaccine_doses', { method: 'PUT', body: { client_id: newCid(), vaccine, dose_no: Number(n), given_on: on, visit_cid: cid } });
      }
      onSaved();
      toast(existing ? 'Visit saved' : done ? 'Visit saved' : 'Appointment added');
      onClose();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet title={w ? `${w.label} visit` : existing ? 'Doctor visit' : 'New visit'} onClose={onClose}>
      <form class="form" onSubmit={save}>
        {!w && (
          <div class="field field-inline">
            <span class="field-name">Kind</span>
            <Seg id="visit-kind" label="Kind of visit" value={kind === 'well' ? 'other' : kind} options={[{ value: 'sick', label: 'Sick' }, { value: 'other', label: 'Other' }]} onChange={setKind} />
          </div>
        )}
        {w && birth && <p class="muted small">Due around {pretty(wellPlan(birth, [], today()).find((x) => x.w.key === w.key)!.due)} (AAP schedule).</p>}
        <div class="visit-when">
          <label>Date<input id="visit-date" type="date" value={on} onInput={(e) => setOn(e.currentTarget.value || on)} /></label>
          <label>Time <span class="muted">(optional)</span><input id="visit-time" type="time" value={time} onInput={(e) => setTime(e.currentTarget.value)} /></label>
        </div>
        <label>Doctor <span class="muted">(optional)</span><input id="visit-doctor" value={doctor} maxLength={80} onInput={(e) => setDoctor(e.currentTarget.value)} placeholder="Dr. Smith" /></label>
        <label>
          Questions to ask <span class="muted">(one per line)</span>
          <textarea id="visit-questions" rows={3} value={questions} maxLength={2000} onInput={(e) => setQuestions(e.currentTarget.value)} placeholder="Gaining enough weight?&#10;Gas after feeds" />
        </label>
        <label class="switch-row">
          <span><b>The visit has happened</b><small class="muted">Then add notes, measurements, screenings and shots.</small></span>
          <span class="switch"><input id="visit-done" type="checkbox" checked={done} onChange={(e) => setDone(e.currentTarget.checked)} /><span aria-hidden="true" /></span>
        </label>
        {done && (
          <>
            <label>Notes<textarea id="visit-notes" rows={3} value={notes} maxLength={4000} onInput={(e) => setNotes(e.currentTarget.value)} placeholder="What the doctor said" /></label>
            <div class="field">
              <span class="field-name">Measurements <span class="muted">(go into Growth)</span></span>
              <WeightInput id="visit-weight" label="Weight" grams={g.weight_g} unit={g.weight_unit} onChange={(v, u) => setG({ ...g, weight_g: v, weight_unit: u })} />
              <LengthInput id="visit-length" label="Length" mm={g.length_mm} unit={g.length_unit} onChange={(v, u) => setG({ ...g, length_mm: v, length_unit: u })} />
              <LengthInput id="visit-head" label="Head" mm={g.head_mm} unit={g.head_unit} onChange={(v, u) => setG({ ...g, head_mm: v, head_unit: u })} />
            </div>
            {screens.map((s, i) => (
              <div key={s.key} class="field field-inline">
                <span class="field-name">{SCREENING_LABEL[s.key]}</span>
                <Seg id={`visit-screen-${s.key}`} label={SCREENING_LABEL[s.key]} value={s.result ?? ''}
                  options={[{ value: 'ok', label: 'On track' }, { value: 'follow-up', label: 'Follow up' }]}
                  onChange={(r) => setScreens(screens.map((x, j) => (j === i ? { ...x, result: r as ScreeningResult['result'] } : x)))} />
              </div>
            ))}
            {(due.length > 0 || givenHere.length > 0) && (
              <div class="field">
                <span class="field-name">Shots at this visit</span>
                {givenHere.map((v) => <p key={v.client_id} class="small"><Icon name="actions/check" /> {vaccineName(v.vaccine, v.name)}{v.dose_no ? ` (dose ${v.dose_no})` : ''}</p>)}
                <div class="chips">
                  {due.map((x) => {
                    const k = shotKey(x.def.key, x.n);
                    const on_ = shots.includes(k);
                    return <button type="button" key={k} class={`chip ${on_ ? 'on' : ''}`} aria-pressed={on_} onClick={() => setShots(on_ ? shots.filter((y) => y !== k) : [...shots, k])}>{x.def.name}{x.def.doses.length > 1 ? ` ${x.n}` : ''}</button>;
                  })}
                </div>
                {due.length > 0 && <small class="muted">Due by this date on the AAP schedule. Tap the ones given.</small>}
              </div>
            )}
          </>
        )}
        {error && <p class="error">{error}</p>}
        <div class="form-actions">
          {existing && <button type="button" class="btn btn-danger-link" onClick={() => remove('visits', existing.client_id, onSaved, toast, 'Visit removed').then(onClose)}><Icon name="actions/delete" />Delete</button>}
          <button class="btn btn-primary btn-grow" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
        </div>
      </form>
    </Sheet>
  );
}

// ── vaccines ────────────────────────────────────────────────────────────────
function VaccineSheet({ def, n, existing, onClose, onSaved }: { def: { key: string; name: string } | null; n: number | null; existing?: VaccineDose; onClose: () => void; onSaved: () => void }) {
  const { toast } = useApp();
  const [on, setOn] = useState(existing?.given_on ?? today());
  const [name, setName] = useState(existing?.name ?? '');
  const [reaction, setReaction] = useState(existing?.reaction ?? '');
  const [note, setNote] = useState(existing?.note ?? '');
  const [error, setError] = useState<string | null>(null);
  const key = existing?.vaccine ?? def?.key ?? 'other';

  async function save(e: Event) {
    e.preventDefault();
    try {
      await api('/api/care/vaccine_doses', { method: 'PUT', body: { client_id: existing?.client_id ?? newCid(), vaccine: key, dose_no: existing?.dose_no ?? n, name, given_on: on, visit_cid: existing?.visit_cid ?? null, reaction, note } });
      onSaved();
      toast('Saved');
      onClose();
    } catch (err: any) {
      setError(err.message);
    }
  }

  return (
    <Sheet title={key === 'other' ? 'Another vaccine' : `${vaccineName(key)}${n ? `, dose ${n}` : ''}`} onClose={onClose}>
      <form class="form" onSubmit={save}>
        {key === 'other' && <label>Vaccine<input id="vax-name" value={name} maxLength={60} onInput={(e) => setName(e.currentTarget.value)} /></label>}
        <label>Given on<input id="vax-date" type="date" value={on} max={today()} onInput={(e) => setOn(e.currentTarget.value || on)} /></label>
        <label>Any reaction? <span class="muted">(optional)</span><input id="vax-reaction" value={reaction} maxLength={300} onInput={(e) => setReaction(e.currentTarget.value)} placeholder="Fussy that evening, sore leg" /></label>
        <label>Note <span class="muted">(optional)</span><input id="vax-note" value={note} maxLength={500} onInput={(e) => setNote(e.currentTarget.value)} placeholder="Brand, lot number" /></label>
        {error && <p class="error">{error}</p>}
        <div class="form-actions">
          {existing && <button type="button" class="btn btn-danger-link" onClick={() => remove('vaccine_doses', existing.client_id, onSaved, toast, 'Dose removed').then(onClose)}><Icon name="actions/delete" />Delete</button>}
          <button class="btn btn-primary btn-grow">Save</button>
        </div>
      </form>
    </Sheet>
  );
}

// ── the tabs in Baby → Health ───────────────────────────────────────────────
export function SickTab() {
  const { baby, caregivers } = useApp();
  const { data, reload } = useCare();
  const [open, setOpen] = useState<Temp | 'new' | null>(null);
  if (!data) return <p class="loading">Loading…</p>;
  const ageDays = ageDaysNow(baby?.birth_date);
  const temps = [...data.temps].sort((a, b) => b.taken_at.localeCompare(a.taken_at)).slice(0, 30);
  const who = (id: number | null) => caregivers.find((c) => c.id === id)?.name;
  return (
    <>
      <FeverAlert data={data} onOpen={(t) => setOpen(t)} />
      <section class="card">
        <div class="chart-head">
          <h2 class="h-icon"><Icon name="log/temp" />Temperatures</h2>
          <button type="button" class="btn btn-sm btn-primary" onClick={() => setOpen('new')}><Icon name="actions/plus" />Take one</button>
        </div>
        {temps.length === 0 ? <p class="muted small"><Say t="None yet. When {they seem} unwell, log {their} temperature and anything else you notice." /></p> : (
          <ul class="plain-list care-list">
            {temps.map((t) => {
              const a = feverAdvice(t, ageDays);
              return (
                <li key={t.client_id}>
                  <button type="button" class="link-row" onClick={() => setOpen(t)}>
                    <span><b>{showTemp(t.temp_c, t.temp_unit)}</b> {METHOD_LABEL[t.method].toLowerCase()} {a.level !== 'ok' && <span class={`tag ${a.level === 'call-now' ? 'tag-bad' : 'tag-warn'}`}>{a.level === 'call-now' ? 'call' : 'fever'}</span>}</span>
                    <small class="muted">{day(new Date(t.taken_at).toLocaleDateString('en-CA'))} · {clock(t.taken_at)}{who(t.caregiver_id) ? ` · ${who(t.caregiver_id)}` : ''}{t.symptoms ? ` · ${t.symptoms.split(',').map((s) => SYMPTOM_LABEL[s as keyof typeof SYMPTOM_LABEL] ?? s).join(', ').toLowerCase()}` : ''}</small>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
      <p class="muted small center">AAP: fever is 100.4°F (38°C) or higher taken rectally. Under 3 months, call the pediatrician right away for any fever. Your pediatrician’s advice comes first.</p>
      {open && <TempSheet existing={open === 'new' ? undefined : open} onClose={() => setOpen(null)} onSaved={() => changed(reload)} />}
    </>
  );
}

export function VisitsTab() {
  const { baby } = useApp();
  const { data, reload } = useCare();
  const [open, setOpen] = useState<Visit | { well_key: string } | 'new' | null>(null);
  if (!data) return <p class="loading">Loading…</p>;
  if (!baby?.birth_date) return <p class="muted">Add the birth date in Profile to see the checkup schedule.</p>;
  const plan = wellPlan(baby.birth_date, data.visits, today());
  const others = data.visits.filter((v) => v.kind !== 'well' || !v.well_key).sort((a, b) => b.visit_on.localeCompare(a.visit_on));
  const STATE: Record<string, string> = { done: 'Done', booked: 'Booked', missed: 'Not logged', upcoming: '' };
  // Show the past year and the next year of checkups.
  const show = plan.filter((x) => x.state === 'done' || x.state === 'booked' || Math.abs(Date.parse(x.due) - Date.now()) < 400 * 86_400_000);
  return (
    <>
      <VisitCard data={data} onOpen={(v) => setOpen(v)} />
      <section class="card">
        <h2 class="h-icon"><Icon name="log/visit" />Checkups</h2>
        <p class="muted small">The AAP’s well-child schedule. Tap one to book it, add questions, or log what happened.</p>
        <ul class="plain-list care-list">
          {show.map((x) => (
            <li key={x.w.key}>
              <button type="button" class="link-row" onClick={() => setOpen(x.visit ?? { well_key: x.w.key })}>
                <span>
                  <b>{x.w.label}</b>
                  {STATE[x.state] && <span class={`tag ${x.state === 'done' ? 'tag-done' : ''}`}> {STATE[x.state]}</span>}
                  {x.w.screenings.length > 0 && <span class="tag">{x.w.screenings.map((s) => (s === 'dev' ? 'development' : 'autism')).join(' + ')} screening</span>}
                </span>
                <small class="muted">{x.visit ? `${pretty(x.visit.visit_on)}${x.visit.visit_time ? ` · ${timeLabel(x.visit.visit_time)}` : ''}${x.visit.doctor ? ` · ${x.visit.doctor}` : ''}` : `Due around ${pretty(x.due)}`}</small>
              </button>
            </li>
          ))}
        </ul>
      </section>
      <section class="card">
        <div class="chart-head">
          <h2>Other visits</h2>
          <button type="button" class="btn btn-sm" onClick={() => setOpen('new')}><Icon name="actions/plus" />Add</button>
        </div>
        {others.length === 0 ? <p class="muted small">Sick visits and anything else go here.</p> : (
          <ul class="plain-list care-list">
            {others.map((v) => (
              <li key={v.client_id}>
                <button type="button" class="link-row" onClick={() => setOpen(v)}>
                  <span><b>{v.kind === 'sick' ? 'Sick visit' : 'Visit'}</b>{v.doctor ? ` · ${v.doctor}` : ''}</span>
                  <small class="muted">{pretty(v.visit_on)}{v.notes ? ` · ${v.notes.split('\n')[0].slice(0, 60)}` : ''}</small>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
      {open && (
        <VisitSheet data={data} existing={open !== 'new' && 'client_id' in open ? open : undefined} wellKey={open !== 'new' && !('client_id' in open) ? open.well_key : undefined}
          onClose={() => setOpen(null)} onSaved={() => changed(reload)} />
      )}
    </>
  );
}

export function VaccinesTab() {
  const { baby } = useApp();
  const { data, reload } = useCare();
  const [open, setOpen] = useState<{ def: { key: string; name: string } | null; n: number | null; existing?: VaccineDose } | null>(null);
  if (!data) return <p class="loading">Loading…</p>;
  if (!baby?.birth_date) return <p class="muted">Add the birth date in Profile to see the vaccine schedule.</p>;
  const plan = vaccinePlan(baby.birth_date, data.vaccines, today());
  const dueNow = plan.filter((x) => x.state === 'due' || x.state === 'late');
  const others = data.vaccines.filter((v) => v.vaccine === 'other' || !VACCINES.some((d) => d.key === v.vaccine));
  // Only the doses up to about a year ahead, to keep the list short.
  const ageNow = daysBetween(baby.birth_date, today()) / 30.44;
  const show = plan.filter((x) => x.given || x.window.from <= ageNow + 12);
  return (
    <>
      <section class="card">
        <h2 class="h-icon"><Icon name="log/vaccine" />Due now</h2>
        {dueNow.length === 0 ? <p class="muted small">Nothing due right now.</p> : (
          <ul class="plain-list care-list">
            {dueNow.map((x) => (
              <li key={`${x.def.key}${x.n}`}>
                <button type="button" class="link-row" onClick={() => setOpen({ def: x.def, n: x.n })}>
                  <span><b>{x.def.name}</b>{x.def.doses.length > 1 ? ` · dose ${x.n}` : ''} {x.state === 'late' && <span class="tag tag-warn">past its window</span>}</span>
                  <small class="muted">{windowLabel(x.window)}{x.window.note ? <> · <Say t={x.window.note} /></> : ''}</small>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section class="card">
        <h2>Schedule</h2>
        <ul class="plain-list care-list">
          {VACCINES.map((def) => {
            const rows = show.filter((x) => x.def.key === def.key);
            if (!rows.length) return null;
            return (
              <li key={def.key} class="vax-row">
                <span class="vax-name"><b>{def.name}</b>{def.note && <small class="muted">{def.note}</small>}</span>
                <span class="vax-doses">
                  {rows.map((x) => (
                    <button type="button" key={x.n} class={`chip vax-dose is-${x.state}`} onClick={() => setOpen({ def, n: x.n, existing: x.given ?? undefined })}>
                      {x.given ? <><Icon name="actions/check" />{pretty(x.given.given_on)}</> : windowLabel(x.window)}
                    </button>
                  ))}
                </span>
              </li>
            );
          })}
        </ul>
        {others.map((v) => (
          <p key={v.client_id} class="small"><button type="button" class="link-row" onClick={() => setOpen({ def: null, n: null, existing: v })}><span><Icon name="actions/check" /> {vaccineName(v.vaccine, v.name)} · {pretty(v.given_on)}</span></button></p>
        ))}
        <button type="button" class="btn btn-sm" onClick={() => setOpen({ def: null, n: null })}><Icon name="actions/plus" />Another vaccine</button>
      </section>
      <p class="muted small center">The AAP’s 2026 schedule. Brands and your pediatrician’s plan can change the exact doses; tap a dose to record it.</p>
      {open && <VaccineSheet def={open.def} n={open.n} existing={open.existing} onClose={() => setOpen(null)} onSaved={() => changed(reload)} />}
    </>
  );
}

/** Reports → Day: temperatures, visits and shots that day. */
export function CareDay({ day: d, data }: { day: string; data: CareData }) {
  const temps = data.temps.filter((t) => new Date(t.taken_at).toLocaleDateString('en-CA') === d);
  const visits = data.visits.filter((v) => v.visit_on === d);
  const shots = data.vaccines.filter((v) => v.given_on === d);
  if (!temps.length && !visits.length && !shots.length) return null;
  return (
    <section class="card med-day" aria-label="Health">
      {temps.map((t) => (
        <p key={t.client_id}><Icon name="log/temp" /><b>{showTemp(t.temp_c, t.temp_unit)}</b><span class="muted">{METHOD_LABEL[t.method].toLowerCase()} · {clock(t.taken_at)}</span></p>
      ))}
      {visits.map((v) => (
        <p key={v.client_id}><Icon name="log/visit" /><b>{wellVisit(v.well_key)?.label ?? (v.kind === 'sick' ? 'Sick' : 'Doctor')} visit</b><span class="muted">{v.visit_time ? timeLabel(v.visit_time) : ''}{v.doctor ? ` · ${v.doctor}` : ''}</span></p>
      ))}
      {shots.length > 0 && <p><Icon name="log/vaccine" /><b>Shots</b><span class="muted">{shots.map((v) => vaccineName(v.vaccine, v.name)).join(', ')}</span></p>}
    </section>
  );
}
