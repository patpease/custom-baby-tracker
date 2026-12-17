// Health, part 1: medicines. Each active medicine gets its own card on Today
// with a one-tap Give; Baby → Health keeps the list and the history. Rules
// (what counts as today, reminders, Siri) are in shared/health.ts.
import { useEffect, useState } from 'preact/hooks';
import { api } from '../api';
import { useApp } from '../App';
import { poke } from '../sync';
import { Sheet } from './Sheet';
import { Seg } from './Seg';
import { WhenField, WhoField } from './Fields';
import { Icon } from '../icons';
import { clock, pretty, relLower, today, tzOffset } from '../dates';
import { keyOfLocal } from '../../shared/calendar.ts';
import { newCid } from '../../shared/log.ts';
import { adherence, doseDay, dosesOn, lastDose, minuteLabel, minuteText, nextDue, planLabel, planOf, slotsOn, type Dose, type Medicine } from '../../shared/health.ts';
import { upcoming } from '../dates';
import { load, save } from '../storage';
import { SickTab, VaccinesTab, VisitsTab } from './Care';

export interface HealthData { medicines: Medicine[]; doses: Dose[] }

/** Medicines and doses since `since` (default: the last 60 days); refreshes when either phone changes them. */
export function useHealth(since?: string) {
  const { healthVersion } = useApp();
  const [data, setData] = useState<HealthData | null>(null);
  const load = () =>
    api<HealthData>(`/api/health${since ? `?since=${encodeURIComponent(since)}` : ''}`)
      .then(setData)
      .catch(() => setData((d) => d ?? { medicines: [], doses: [] }));
  useEffect(() => {
    load();
  }, [healthVersion, since]);
  return { data, reload: load };
}

const changed = (reload: () => void) => {
  reload();
  poke();
};

function useWho() {
  const { caregivers } = useApp();
  return (id: number | null) => caregivers.find((c) => c.id === id)?.name ?? null;
}

/** When and by whom, e.g. "9:10 AM · Sam" or "Nov 20 · 9:10 AM · Alex". */
function doseLine(d: Dose, who: string | null, withDay = false) {
  const day = withDay ? `${relLower(pretty(doseDay(d)))} · ` : '';
  return `${day}${clock(d.given_at)}${who ? ` · ${who}` : ''}`;
}

/** Today: a card for each active medicine. */
export function MedicineCards() {
  const { me, toast } = useApp();
  const { data, reload } = useHealth();
  const who = useWho();
  const [open, setOpen] = useState<{ dose: Dose; med: Medicine } | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  if (!data) return null;
  const day = keyOfLocal(new Date());

  async function give(m: Medicine) {
    setBusy(m.id);
    const cid = newCid();
    try {
      await api('/api/doses', { body: { client_id: cid, medicine_id: m.id, given_at: new Date().toISOString(), tz_offset: tzOffset(), caregiver_id: me } });
      changed(reload);
      toast(`${m.name} given`, { label: 'Undo', run: () => api(`/api/doses/${cid}`, { method: 'DELETE' }).then(() => changed(reload)) });
    } catch (e: any) {
      toast(e.message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      {data.medicines.filter((m) => m.active).map((m) => {
        const plan = planOf(m);
        const last = lastDose(data.doses, m.id);
        // Set times: each of today's doses, ticked off as they're given.
        const slots = plan.type === 'times' ? slotsOn(m, data.doses, day, tzOffset()) : [];
        const done = plan.type === 'times' && slots.every((x) => x.dose);
        const due = plan.type === 'every' ? nextDue(m, data.doses) : null;
        const now = Date.now();
        return (
          <section key={m.id} class={`card med-card ${done ? 'is-given' : ''}`} aria-label={m.name}>
            <span class="med-icon"><Icon name={done ? 'actions/check' : 'log/medicine'} /></span>
            <span class="med-text">
              <b>{m.name}{m.dose && <small class="muted"> · {m.dose}</small>}</b>
              {plan.type === 'times' ? (
                <span class="med-slots">
                  {slots.map((x) => x.dose ? (
                    <button type="button" key={x.minute} class="med-slot is-given" onClick={() => setOpen({ dose: x.dose!, med: m })}>
                      {minuteLabel(x.minute)} ✓ {doseLine(x.dose, who(x.dose.caregiver_id))}
                    </button>
                  ) : (
                    <span key={x.minute} class={`med-slot ${x.at <= now ? 'is-due' : ''}`}>{minuteLabel(x.minute)}{x.at <= now ? ' · due' : ''}</span>
                  ))}
                  {slots.length > 1 && <small class="muted">{slots.filter((x) => x.dose).length} of {slots.length} today</small>}
                </span>
              ) : last ? (
                <button type="button" class="med-status" onClick={() => setOpen({ dose: last, med: m })}>
                  Last given {doseLine(last, who(last.caregiver_id), doseDay(last) !== day)}
                  {due !== null && <> · {due <= now ? <b class="med-due">due now</b> : <>next {upcoming(due)}</>}</>}
                </button>
              ) : (
                <span class="med-status muted">Not given yet</span>
              )}
            </span>
            {!done && (
              <button type="button" class="btn btn-primary btn-sm" onClick={() => give(m)} disabled={busy === m.id}>Give</button>
            )}
          </section>
        );
      })}
      {open && <DoseSheet dose={open.dose} med={open.med} onClose={() => setOpen(null)} onSaved={() => changed(reload)} />}
    </>
  );
}

/** Change when a dose was given, or by whom, or remove it. */
function DoseSheet({ dose, med, onClose, onSaved }: { dose: Dose; med: Medicine; onClose: () => void; onSaved: () => void }) {
  const { caregivers, toast } = useApp();
  const [when, setWhen] = useState<string | null>(dose.given_at);
  const [whoId, setWhoId] = useState<number | null>(dose.caregiver_id);
  const [note, setNote] = useState(dose.note ?? '');
  const [error, setError] = useState<string | null>(null);

  async function save(e: Event) {
    e.preventDefault();
    try {
      await api(`/api/doses/${dose.client_id}`, { method: 'PATCH', body: { given_at: when ?? new Date().toISOString(), caregiver_id: whoId, note } });
      onSaved();
      toast('Saved');
      onClose();
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function remove() {
    try {
      await api(`/api/doses/${dose.client_id}`, { method: 'DELETE' });
      onSaved();
      toast('Removed', { label: 'Undo', run: () => api(`/api/doses/${dose.client_id}/restore`, { method: 'POST' }).then(onSaved) });
      onClose();
    } catch (err: any) {
      setError(err.message);
    }
  }

  return (
    <Sheet title={med.name} onClose={onClose}>
      <form class="form" onSubmit={save}>
        <WhenField id="dose-when" label="Given" value={when} onChange={setWhen} />
        <WhoField caregivers={caregivers} value={whoId} onChange={setWhoId} />
        <label>
          Note <span class="muted">(optional)</span>
          <input id="dose-note" value={note} onInput={(e) => setNote(e.currentTarget.value)} maxLength={500} />
        </label>
        {error && <p class="error">{error}</p>}
        <div class="form-actions">
          <button type="button" class="btn btn-danger-link" onClick={remove}><Icon name="actions/delete" />Remove</button>
          <button class="btn btn-primary btn-grow">Save</button>
        </div>
      </form>
    </Sheet>
  );
}

type HealthTab = 'medicines' | 'sick' | 'visits' | 'vaccines';
const TAB_KEY = 'ct.health.tab';

/** Baby → Health: medicines, sick days (temperatures), checkups and vaccines. */
export function HealthSection() {
  const [tab, setTab] = useState<HealthTab>(() => {
    const v = load(TAB_KEY);
    return v === 'sick' || v === 'visits' || v === 'vaccines' ? v : 'medicines';
  });
  const pick = (v: HealthTab) => {
    setTab(v);
    save(TAB_KEY, v);
  };
  return (
    <>
      <Seg id="health-tab" label="Health" value={tab} wide onChange={pick}
        options={[{ value: 'medicines', label: 'Medicines' }, { value: 'sick', label: 'Sick' }, { value: 'visits', label: 'Visits' }, { value: 'vaccines', label: 'Vaccines' }]} />
      {tab === 'medicines' && <MedicinesTab />}
      {tab === 'sick' && <SickTab />}
      {tab === 'visits' && <VisitsTab />}
      {tab === 'vaccines' && <VaccinesTab />}
    </>
  );
}

/** The medicines, how they've been going, and recent doses. */
function MedicinesTab() {
  const { data, reload } = useHealth();
  const who = useWho();
  const [edit, setEdit] = useState<Medicine | 'new' | null>(null);
  const [openDose, setOpenDose] = useState<{ dose: Dose; med: Medicine } | null>(null);
  if (!data) return <p class="loading">Loading…</p>;
  const now = today();

  return (
    <>
      {data.medicines.map((m) => {
        const last = lastDose(data.doses, m.id);
        const a = planOf(m).type !== 'as_needed' ? adherence(data.doses, m, now, tzOffset()) : null;
        const recent = data.doses.filter((d) => d.medicine_id === m.id && !d.deleted).sort((x, y) => y.given_at.localeCompare(x.given_at)).slice(0, 7);
        return (
          <section key={m.id} class={`card med-detail ${m.active ? '' : 'is-off'}`}>
            <div class="chart-head">
              <h2 class="h-icon"><Icon name="log/medicine" />{m.name}</h2>
              <button type="button" class="btn btn-sm" onClick={() => setEdit(m)}><Icon name="actions/edit" />Edit</button>
            </div>
            <p class="muted small">{[m.dose, planLabel(m), m.active ? 'on Today' : 'not shown on Today'].filter(Boolean).join(' · ')}{m.note ? ` · ${m.note}` : ''}</p>
            <div class="stats">
              <div class="k-health">
                <span class="stat-label">Last given</span>
                <span class="stat-value">{last ? relLower(pretty(doseDay(last))) : 'Not yet'}</span>
                <small>{last ? doseLine(last, who(last.caregiver_id)) : '—'}</small>
              </div>
              {a && (
                <div class="k-health">
                  <span class="stat-label">Last {a.days} {a.days === 1 ? 'day' : 'days'}</span>
                  <span class="stat-value">{a.given} of {a.due}</span>
                  <small>doses given</small>
                </div>
              )}
            </div>
            {recent.length > 0 && (
              <ul class="plain-list med-doses">
                {recent.map((d) => (
                  <li key={d.client_id}>
                    <button type="button" class="link-row" onClick={() => setOpenDose({ dose: d, med: m })}>
                      <span>{doseLine(d, who(d.caregiver_id), true)}</span>
                      {d.note && <small class="muted">{d.note}</small>}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
      <button type="button" class="btn" onClick={() => setEdit('new')}><Icon name="actions/plus" />Add a medicine</button>
      <p class="muted small center">
        Active medicines get a card on Today. Scheduled ones also get a reminder at each dose time, and an hour later if not given (Settings → Reminders).
      </p>
      {edit && <MedicineSheet med={edit === 'new' ? null : edit} onClose={() => setEdit(null)} onSaved={() => changed(reload)} />}
      {openDose && <DoseSheet dose={openDose.dose} med={openDose.med} onClose={() => setOpenDose(null)} onSaved={() => changed(reload)} />}
    </>
  );
}

function MedicineSheet({ med, onClose, onSaved }: { med: Medicine | null; onClose: () => void; onSaved: () => void }) {
  const { toast } = useApp();
  const [name, setName] = useState(med?.name ?? '');
  const [dose, setDose] = useState(med?.dose ?? '');
  const was = med ? planOf(med) : null;
  const [plan, setPlan] = useState<'times' | 'every' | 'as_needed'>(was?.type ?? 'times');
  const [times, setTimes] = useState<string[]>(was?.type === 'times' ? was.minutes.map(minuteText) : ['09:00']);
  const [hours, setHours] = useState<number>(was?.type === 'every' ? was.hours : 6);
  const [active, setActive] = useState(med ? !!med.active : true);
  const [note, setNote] = useState(med?.note ?? '');
  const [error, setError] = useState<string | null>(null);

  async function save(e: Event) {
    e.preventDefault();
    try {
      const body = { name, dose, plan, times, every_hours: hours, active, note };
      await api(med ? `/api/medicines/${med.id}` : '/api/medicines', { method: med ? 'PUT' : 'POST', body });
      onSaved();
      toast(med ? 'Saved' : `${name.trim()} added`);
      onClose();
    } catch (err: any) {
      setError(err.message);
    }
  }

  // Like deleting a log entry: gone at once (with its doses), and Undo brings it back.
  async function remove() {
    if (!med) return;
    try {
      await api(`/api/medicines/${med.id}`, { method: 'DELETE' });
      onSaved();
      toast(`${med.name} removed`, { label: 'Undo', run: () => api(`/api/medicines/${med.id}/restore`, { method: 'POST' }).then(onSaved) });
      onClose();
    } catch (err: any) {
      setError(err.message);
    }
  }

  return (
    <Sheet title={med ? `Edit ${med.name}` : 'New medicine'} onClose={onClose}>
      <form class="form" onSubmit={save}>
        <label>
          Name
          <input id="med-name" value={name} onInput={(e) => setName(e.currentTarget.value)} maxLength={60} placeholder="Vitamin D" />
        </label>
        <label>
          Dose <span class="muted">(optional)</span>
          <input id="med-dose" value={dose} onInput={(e) => setDose(e.currentTarget.value)} maxLength={40} placeholder="1 drop" />
        </label>
        <div class="field field-inline">
          <span class="field-name">How often</span>
          <Seg id="med-schedule" label="How often" value={plan} wide options={[{ value: 'times', label: 'Set times' }, { value: 'every', label: 'Every N hours' }, { value: 'as_needed', label: 'As needed' }]} onChange={setPlan} />
        </div>
        {plan === 'times' && (
          <div class="field">
            <span class="field-name">Times each day</span>
            <div class="med-times">
              {times.map((t, i) => (
                <span key={i} class="med-time">
                  <input id={`med-time-${i}`} type="time" value={t} aria-label={`Dose ${i + 1} time`} onInput={(e) => setTimes(times.map((x, j) => (j === i ? e.currentTarget.value : x)))} />
                  {times.length > 1 && <button type="button" class="icon-btn icon-btn-sm" aria-label="Remove this time" onClick={() => setTimes(times.filter((_, j) => j !== i))}><Icon name="actions/close" /></button>}
                </span>
              ))}
              {times.length < 8 && <button type="button" class="btn btn-sm" onClick={() => setTimes([...times, times.length ? minuteText(Math.min(23 * 60, (parseInt(times[times.length - 1]) + 12) % 24 * 60)) : '09:00'])}><Icon name="actions/plus" />Add a time</button>}
            </div>
            <small class="muted">A reminder comes at each time, and an hour later if it hasn’t been given.</small>
          </div>
        )}
        {plan === 'every' && (
          <div class="field">
            <span class="field-name">Hours apart</span>
            <div class="chips">
              {[4, 6, 8, 12].map((h) => (
                <button type="button" key={h} class={`chip ${hours === h ? 'on' : ''}`} aria-pressed={hours === h} onClick={() => setHours(h)}>Every {h} h</button>
              ))}
              <input id="med-every" type="number" min={1} max={24} step={1} value={hours} aria-label="Hours apart" class="chip-input" onInput={(e) => setHours(Number(e.currentTarget.value))} />
            </div>
            <small class="muted">Counted from the last dose. A reminder comes when the next one is due, and an hour later if it hasn’t been given.</small>
          </div>
        )}
        <label class="switch-row">
          <span>
            <b>Show on Today</b>
            <small class="muted">Turn off when it’s finished; its history stays here. Delete removes it and its history.</small>
          </span>
          <span class="switch"><input id="med-active" type="checkbox" checked={active} onChange={(e) => setActive(e.currentTarget.checked)} /><span aria-hidden="true" /></span>
        </label>
        <label>
          Note <span class="muted">(optional)</span>
          <input id="med-note" value={note} onInput={(e) => setNote(e.currentTarget.value)} maxLength={500} placeholder="In a morning bottle" />
        </label>
        {error && <p class="error">{error}</p>}
        <div class="form-actions">
          {med && <button type="button" class="btn btn-danger-link" onClick={remove}><Icon name="actions/delete" />Delete</button>}
          <button class="btn btn-primary btn-grow">{med ? 'Save' : 'Add medicine'}</button>
        </div>
      </form>
    </Sheet>
  );
}

/** Reports → Day: each medicine for that day, given or not. */
export function MedicineDay({ day, data }: { day: string; data: HealthData }) {
  const who = useWho();
  const rows = data.medicines
    .map((m) => ({ m, given: dosesOn(data.doses, m.id, day) }))
    .filter(({ m, given }) => given.length || (m.active && planOf(m).type === 'times' && day <= today()));
  if (!rows.length) return null;
  return (
    <section class="card med-day" aria-label="Medicines">
      {rows.map(({ m, given }) => (
        <p key={m.id} class={given.length ? 'is-given' : ''}>
          <Icon name={given.length ? 'actions/check' : 'log/medicine'} />
          <b>{m.name}</b>
          <span class="muted">
            {given.length ? given.map((d) => doseLine(d, who(d.caregiver_id))).join(', ') : 'not given'}
            {planOf(m).type === 'times' && (planOf(m) as { minutes: number[] }).minutes.length > 1 && ` (${Math.min(given.length, (planOf(m) as { minutes: number[] }).minutes.length)} of ${(planOf(m) as { minutes: number[] }).minutes.length})`}
          </span>
        </p>
      ))}
    </section>
  );
}
