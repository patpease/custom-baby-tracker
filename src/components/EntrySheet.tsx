// The sheet behind each log button, for a new entry or an edit. Defaults to
// "just finished" with the last-used amounts filled in, so most logs are two
// taps. Timed kinds can start a live timer instead.
import { useMemo, useState } from 'preact/hooks';
import { Say, useApp } from '../App';
import { Sheet } from './Sheet';
import { Seg } from './Seg';
import { MinutesField, VolumeField, WhenField, WhoField } from './Fields';
import { Icon } from '../icons';
import { KIND, ACTIVITY_ICON } from '../kinds';
import { clock, pretty, today, tzOffset } from '../dates';
import { daysBetween } from '../../shared/age.ts';
import { formatVolume, type VolumeUnit } from '../../shared/units.ts';
import {
  ACTIVITIES, ACTIVITY_LABEL, canRestart, CONSISTENCIES, EVENT_FIELDS, LogError, STOOL_COLOURS, STOOL_LABEL, newCid, nurseSides, otherSide, pumpMl, stoolFlag, summarize,
  validateBag, validateEvent, type Activity, type Consistency, type Kind, type LogEvent, type Op, type Side, type StoolColour,
} from '../../shared/log.ts';
import { dayStart } from '../dates';
import { SAFE_SLEEP_NOTE, SLEEP_WHERE, SLEEP_WHERE_LABEL, sleepTypeAt, type SleepType, type SleepWhere } from '../../shared/sleep.ts';
import { useStash } from '../useStash';

const TITLE: Record<Kind, string> = { bottle: 'Bottle', pump: 'Pumping', nurse: 'Nursing', diaper: 'Diaper', activity: 'Activity', sleep: 'Sleep' };
/** Kinds tagged to the caregiver in Settings → Who pumps and nurses: no Who picker, and the server tags them too. */
const FEEDING: readonly Kind[] = ['pump', 'nurse'];
type Sides = 'left' | 'right' | 'both';
const SIDES_LABEL: Record<Sides, string> = { left: 'Left', right: 'Right', both: 'Both' };
const pick = (e: LogEvent) => Object.fromEntries(EVENT_FIELDS.map((f) => [f, e[f]])) as Partial<LogEvent>;
const minsOf = (e?: LogEvent) => (e?.ended_at ? Math.round((Date.parse(e.ended_at) - Date.parse(e.started_at)) / 60_000) : null);

export function EntrySheet({ kind, existing, stashCid, at, onClose }: { kind: Kind; existing?: LogEvent; stashCid?: string; at?: string; onClose: () => void }) {
  const { caregivers, me, units, log, send, toast, baby, settings } = useApp();
  const events = log.log.events.filter((e) => !e.deleted);
  const lastOf = (k: Kind) => events.filter((e) => e.kind === k && !e.running).sort((a, b) => b.started_at.localeCompare(a.started_at))[0];
  const last = lastOf(kind);
  const timed = kind === 'pump' || kind === 'nurse' || kind === 'activity' || kind === 'sleep';

  // Pumping and nursing go to the caregiver set in Settings (unless that's 'any'); everything else defaults to this phone's owner.
  const feeder = settings.feeding_parent === 'any' ? null : caregivers.find((c) => c.role === settings.feeding_parent)?.id ?? null;
  const fixedWho = FEEDING.includes(kind) && feeder !== null;
  const [who, setWho] = useState<number | null>(fixedWho ? feeder : existing?.caregiver_id ?? me);
  // When it started. For pumping, nursing and activities, null means "just finished": it started that many minutes ago.
  const [when, setWhen] = useState<string | null>(existing ? existing.started_at : at ?? null);
  const [note, setNote] = useState(existing?.note ?? '');
  const [error, setError] = useState<string | null>(null);

  // bottle
  const bagFor = (cid?: string | null) => log.log.bags.find((b) => b.client_id === cid);
  // Where the milk came from: the fridge pitcher ('pool'), a thawing bag, or fresh ('').
  const pools = useStash();
  // Breast milk or formula: a new bottle always starts on breast milk.
  const [formula, setFormula] = useState<boolean>(!!existing?.formula);
  const [stash, setStash] = useState<string>(
    existing ? (existing.from_stash ? 'pool' : existing.stash_cid ?? '') : stashCid ?? (pools.fridge > 0 ? 'pool' : ''),
  );
  const [amount, setAmount] = useState<number | null>(existing?.amount_ml ?? (kind === 'bottle' ? last?.amount_ml ?? null : null));
  const [vunit, setVunit] = useState<VolumeUnit>(
    (existing?.amount_unit ?? existing?.pump_unit ?? (kind === 'bottle' ? last?.amount_unit : last?.pump_unit) ?? units.volume_unit) as VolumeUnit,
  );
  // pump
  // Both sides: one total, or each side measured (which feeds the left/right chart).
  const sidesOf = (e: LogEvent): Sides => (e.left_ml && !e.right_ml ? 'left' : e.right_ml && !e.left_ml ? 'right' : 'both');
  const [sides, setSides] = useState<Sides>(existing ? sidesOf(existing) : last ? sidesOf(last) : 'both');
  const [eachSide, setEachSide] = useState<boolean>(existing ? !!(existing.left_ml && existing.right_ml) : !!(last?.left_ml && last?.right_ml));
  const [bothMl, setBothMl] = useState<number | null>(existing?.total_ml ?? (kind === 'pump' ? last?.total_ml ?? null : null));
  const split = sides === 'both' && eachSide;
  const [leftMl, setLeftMl] = useState<number | null>(existing?.left_ml ?? (kind === 'pump' ? last?.left_ml ?? null : null));
  const [rightMl, setRightMl] = useState<number | null>(existing?.right_ml ?? (kind === 'pump' ? last?.right_ml ?? null : null));
  // Pumped milk goes into the fridge (Chilling) unless you say otherwise.
  const [toStash, setToStash] = useState<'none' | 'fridge' | 'freezer'>('fridge');
  const [minutes, setMinutes] = useState<number | null>(existing ? minsOf(existing) : kind === 'pump' ? minsOf(last) ?? 15 : null);
  // nurse
  const summary = useMemo(() => summarize(log.log.events, log.log.bags, dayStart()), [log.log]);
  const [leftMin, setLeftMin] = useState<number | null>(existing?.left_s != null ? Math.round(existing.left_s / 60) : null);
  const [rightMin, setRightMin] = useState<number | null>(existing?.right_s != null ? Math.round(existing.right_s / 60) : null);
  // Which side they started on and whether both were used; minutes are optional.
  const sidesBefore = existing ? nurseSides(existing) : kind === 'nurse' && last ? { start: null, both: nurseSides(last).both } : null;
  const [startSide, setStartSide] = useState<Side>(sidesBefore?.start ?? summary.nextSide ?? 'left');
  const [bothSides, setBothSides] = useState<boolean>(sidesBefore?.both ?? true);
  const [timerSide, setTimerSide] = useState<Side>(summary.nextSide ?? 'left');
  // diaper
  const [wet, setWet] = useState<boolean>(existing ? !!existing.wet : true);
  const [dirty, setDirty] = useState<boolean>(existing ? !!existing.dirty : false);
  const [colour, setColour] = useState<StoolColour | null>(existing?.colour ?? null);
  const [consistency, setConsistency] = useState<Consistency | null>(existing?.consistency ?? null);
  const [rash, setRash] = useState<boolean>(!!existing?.rash);
  // activity
  const [activity, setActivity] = useState<Activity>(existing?.activity ?? last?.activity ?? 'tummy-time');
  // sleep: nap or night follows the start time (Settings → Sleep) until picked; where defaults to last time's.
  const [sleepPick, setSleepPick] = useState<SleepType | null>(existing?.sleep_type ?? null);
  const [sleepWhere, setSleepWhere] = useState<SleepWhere | null>(existing ? existing.sleep_where : last?.sleep_where ?? 'bassinet');
  const night = { start: settings.night_start, end: settings.night_end };
  const sleepType = (startIso: string): SleepType => sleepPick ?? sleepTypeAt(startIso, existing?.tz_offset ?? tzOffset(), night);

  const ageDays = baby?.birth_date ? daysBetween(baby.birth_date, today()) : null;
  const thawingBags = pools.portions.filter((p) => p.pool === 'thawing');
  // A bottle saved before pools may point at an old bag; keep it choosable.
  const oldBag = existing?.stash_cid && !thawingBags.some((p) => p.bag.client_id === existing.stash_cid) ? bagFor(existing.stash_cid) : undefined;

  // One side only: just that side's minutes count.
  const useL = bothSides || startSide === 'left';
  const useR = bothSides || startSide === 'right';
  const durationMin = () => (kind === 'nurse' ? (useL ? leftMin ?? 0 : 0) + (useR ? rightMin ?? 0 : 0) : minutes ?? 0);
  /** Start and end: from the start picked, or "just finished" (ending now). */
  function span(mins: number): { start: string; end: string | null } {
    const now = Date.now();
    const startMs = when ? Date.parse(when) : timed ? now - mins * 60_000 : now;
    return { start: new Date(startMs).toISOString(), end: timed ? new Date(startMs + mins * 60_000).toISOString() : null };
  }

  function build(): LogEvent {
    const mins = durationMin();
    const { start, end } = span(mins);
    return validateEvent({
      client_id: existing?.client_id ?? newCid(), kind, started_at: start, ended_at: end,
      tz_offset: existing?.tz_offset ?? tzOffset(), caregiver_id: who, note,
      amount_ml: amount, amount_unit: vunit, formula: formula ? 1 : 0, from_stash: stash === 'pool' ? 1 : 0, stash_cid: stash && stash !== 'pool' ? stash : null,
      left_ml: sides === 'left' || split ? leftMl : null, right_ml: sides === 'right' || split ? rightMl : null,
      total_ml: sides === 'both' && !split ? bothMl : null, pump_unit: vunit,
      left_s: useL && leftMin != null ? leftMin * 60 : null, right_s: useR && rightMin != null ? rightMin * 60 : null,
      start_side: startSide, last_side: bothSides ? otherSide(startSide) : startSide,
      wet, dirty, colour, consistency, rash, activity,
      sleep_type: sleepType(start), sleep_where: sleepWhere,
    });
  }

  function save(e: Event) {
    e.preventDefault();
    setError(null);
    let ev: LogEvent;
    try {
      ev = build();
    } catch (err) {
      setError(err instanceof LogError ? err.message : String(err));
      return;
    }
    if (existing) {
      const before = pick(existing);
      send({ id: newCid(), type: 'update', cid: existing.client_id, patch: pick(ev) });
      toast('Saved', { label: 'Undo', run: () => send({ id: newCid(), type: 'update', cid: existing.client_id, patch: before }) });
    } else {
      const ops: Op[] = [{ id: newCid(), type: 'create', event: ev }];
      if (kind === 'pump' && toStash !== 'none') {
        try {
          const bag = validateBag({
            client_id: newCid(), pump_cid: ev.client_id, pumped_at: ev.ended_at ?? ev.started_at,
            amount_ml: pumpMl(ev), amount_unit: vunit, place: toStash,
          });
          ops.push({ id: newCid(), type: 'bag-create', bag });
        } catch (err) {
          setError(err instanceof LogError ? err.message : String(err));
          return;
        }
      }
      send(...ops);
      const bagOp = ops[1]?.type === 'bag-create' ? ops[1].bag.client_id : null;
      toast(`${TITLE[kind]} saved`, {
        label: 'Undo',
        run: () => send({ id: newCid(), type: 'delete', cid: ev.client_id }, ...(bagOp ? [{ id: newCid(), type: 'bag-delete' as const, cid: bagOp }] : [])),
      });
    }
    onClose();
  }

  function remove() {
    if (!existing) return;
    send({ id: newCid(), type: 'delete', cid: existing.client_id });
    toast('Deleted', { label: 'Undo', run: () => send({ id: newCid(), type: 'restore', cid: existing.client_id }) });
    onClose();
  }

  /** back to a running timer, for a Stop tapped by mistake. */
  function restart() {
    if (!existing) return;
    send({ id: newCid(), type: 'timer', cid: existing.client_id, timer: { action: 'restart', at: new Date().toISOString() } });
    toast('Timer restarted');
    onClose();
  }

  function startTimer() {
    const now = new Date().toISOString();
    try {
      const ev = validateEvent({
        client_id: newCid(), kind, running: 1, started_at: now, tz_offset: tzOffset(), caregiver_id: who, note,
        timer_side: timerSide, timer_segment_at: now, pump_unit: vunit, activity,
        sleep_type: sleepType(now), sleep_where: sleepWhere,
      });
      send({ id: newCid(), type: 'create', event: ev });
      toast('Timer started');
      onClose();
    } catch (err) {
      setError(err instanceof LogError ? err.message : String(err));
    }
  }

  const flag = dirty ? stoolFlag(colour, ageDays) : null;
  const total = split ? (leftMl ?? 0) + (rightMl ?? 0) : 0;

  return (
    <Sheet title={existing ? `Edit ${TITLE[kind].toLowerCase()}` : TITLE[kind]} onClose={onClose}>
      <form class={`form entry ${KIND[kind].cls}`} onSubmit={save}>
        {kind === 'bottle' && (
          <>
            <Seg id="bottle-milk" label="What" wide value={formula ? 'formula' : 'milk'} options={[{ value: 'milk', label: 'Breast milk' }, { value: 'formula', label: 'Formula' }]} onChange={(v) => setFormula(v === 'formula')} />
            <VolumeField id="bottle-amount" label="How much" ml={amount} unit={vunit} onChange={(m, u) => { setAmount(m); setVunit(u); }} />
            {!formula && <label>
              From
              <select id="bottle-stash" value={stash} onChange={(e) => setStash(e.currentTarget.value)}>
                <option value="pool">The fridge ({formatVolume(pools.fridge, units.volume_unit)})</option>
                {thawingBags.map((p) => (
                  <option key={p.bag.client_id} value={p.bag.client_id}>Thawing bag · {formatVolume(p.left, units.volume_unit)} · pumped {pretty(p.bag.pumped_at)}</option>
                ))}
                {oldBag && <option value={oldBag.client_id}>A stash bag · {formatVolume(oldBag.amount_ml, units.volume_unit)} · {pretty(oldBag.pumped_at)} {clock(oldBag.pumped_at)}</option>}
                <option value="">Fresh, not from the stash</option>
              </select>
            </label>}
            {!formula && stash === 'pool' && !existing && amount !== null && amount > pools.fridge + 1 && (
              <p class="muted small">Only {formatVolume(pools.fridge, units.volume_unit)} is in the fridge; the rest won’t come off the stash.</p>
            )}
          </>
        )}

        {kind === 'pump' && (
          <>
            <div class="field">
              <span class="field-name">Side</span>
              <div class="icon-choices">
                {(['left', 'right', 'both'] as const).map((s) => (
                  <button type="button" key={s} class={`icon-choice ${sides === s ? 'on' : ''}`} aria-pressed={sides === s} onClick={() => setSides(s)}>
                    <Icon name={`options/side-${s}`} />{SIDES_LABEL[s]}
                  </button>
                ))}
              </div>
            </div>
            {sides === 'both' && (
              <label class="switch-row">
                <span><b>Measured each side</b></span>
                <span class="switch"><input id="pump-each-side" type="checkbox" checked={eachSide} onChange={(e) => setEachSide(e.currentTarget.checked)} /><span aria-hidden="true" /></span>
              </label>
            )}
            {sides === 'both' && !split && <VolumeField id="pump-total" label="How much, both sides" ml={bothMl} unit={vunit} onChange={(m, u) => { setBothMl(m); setVunit(u); }} />}
            {(sides === 'left' || split) && <VolumeField id="pump-left" label={split ? 'Left' : 'How much'} ml={leftMl} unit={vunit} onChange={(m, u) => { setLeftMl(m); setVunit(u); }} />}
            {(sides === 'right' || split) && <VolumeField id="pump-right" label={split ? 'Right' : 'How much'} ml={rightMl} unit={vunit} onChange={(m, u) => { setRightMl(m); setVunit(u); }} />}
            {split && total > 0 && <p class="total-line">Total {formatVolume(total, vunit)}</p>}
            <MinutesField id="pump-minutes" label="How long" minutes={minutes} onChange={setMinutes} options={[10, 15, 20, 25, 30]} />
            {!existing && (
              <div class="field">
                <span class="field-name">Into the stash</span>
                <div class="icon-choices">
                  {(['none', 'fridge', 'freezer'] as const).map((p) => (
                    <button type="button" key={p} class={`icon-choice ${toStash === p ? 'on' : ''}`} aria-pressed={toStash === p} onClick={() => setToStash(p)}>
                      {p !== 'none' && <Icon name={`options/${p}`} />}{p === 'none' ? 'Fed fresh' : p === 'fridge' ? 'Fridge' : 'Freezer'}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </>
        )}

        {kind === 'nurse' && (
          <>
            <div class="field field-inline">
              <span class="field-name">Started on</span>
              <Seg id="nurse-start" label="Started on" value={startSide} options={[{ value: 'left', label: 'Left' }, { value: 'right', label: 'Right' }]} onChange={setStartSide} />
            </div>
            <div class="field field-inline">
              <span class="field-name">Both sides?</span>
              <Seg id="nurse-both" label="Both sides" value={bothSides ? 'yes' : 'no'} options={[{ value: 'yes', label: 'Yes' }, { value: 'no', label: 'No' }]} onChange={(v) => setBothSides(v === 'yes')} />
            </div>
            {(bothSides ? [startSide, otherSide(startSide)] : [startSide]).map((sd) => (
              <MinutesField key={sd} id={`nurse-${sd}`} label={bothSides ? `${sd === 'left' ? 'Left' : 'Right'} side (optional)` : 'How long (optional)'}
                minutes={sd === 'left' ? leftMin : rightMin} onChange={sd === 'left' ? setLeftMin : setRightMin} />
            ))}
            {/* Optional, and counted toward Fed and the daily target. */}
            <VolumeField id="nurse-estimate" label="About how much? (optional)" ml={amount} unit={vunit}
              presets={vunit === 'oz' ? [0.5, 1, 1.5, 2] : [15, 30, 45, 60]} onChange={(m, u) => { setAmount(m); setVunit(u); }} />
          </>
        )}

        {kind === 'diaper' && (
          <>
            <div class="icon-choices icon-choices-big">
              {([['wet', true, false], ['dirty', false, true], ['both', true, true]] as const).map(([name, w, d]) => (
                <button type="button" key={name} class={`icon-choice ${wet === w && dirty === d ? 'on' : ''}`} aria-pressed={wet === w && dirty === d}
                  onClick={() => { setWet(w); setDirty(d); }}>
                  <Icon name={`options/diaper-${name}`} />{name === 'both' ? 'Both' : name === 'wet' ? 'Wet' : 'Dirty'}
                </button>
              ))}
            </div>
            {dirty && (
              <>
                <div class="field">
                  <span class="field-name">Colour</span>
                  <div class="swatches">
                    {STOOL_COLOURS.map((c) => (
                      <button type="button" key={c} class={`swatch-btn ${colour === c ? 'on' : ''}`} aria-pressed={colour === c} onClick={() => setColour(colour === c ? null : c)}>
                        <span class="stool-swatch" style={{ background: `var(--stool-${c})` }} />
                        <small>{STOOL_LABEL[c]}</small>
                      </button>
                    ))}
                  </div>
                </div>
                {flag && <p class="flag-note"><Icon name="options/flag" /> {flag}</p>}
                <div class="field">
                  <span class="field-name">Consistency</span>
                  <div class="icon-choices icon-choices-5">
                    {CONSISTENCIES.map((c) => (
                      <button type="button" key={c} class={`icon-choice ${consistency === c ? 'on' : ''}`} aria-pressed={consistency === c} onClick={() => setConsistency(consistency === c ? null : c)}>
                        <Icon name={`options/${c}`} />{c[0].toUpperCase() + c.slice(1)}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}
            <label class="switch-row">
              <span>Rash</span>
              <span class="switch"><input id="diaper-rash" type="checkbox" checked={rash} onChange={(e) => setRash(e.currentTarget.checked)} /><span aria-hidden="true" /></span>
            </label>
          </>
        )}

        {kind === 'activity' && (
          <>
            <div class="icon-choices icon-choices-4">
              {ACTIVITIES.map((a) => (
                <button type="button" key={a} class={`icon-choice ${activity === a ? 'on' : ''}`} aria-pressed={activity === a} onClick={() => setActivity(a)}>
                  <Icon name={ACTIVITY_ICON[a]} />{ACTIVITY_LABEL[a]}
                </button>
              ))}
            </div>
            <MinutesField id="activity-minutes" label="How long" minutes={minutes} onChange={setMinutes} options={[5, 10, 15, 30]} />
          </>
        )}

        {kind === 'sleep' && (
          <>
            <MinutesField id="sleep-minutes" label="How long" minutes={minutes} onChange={setMinutes} options={[30, 60, 90, 120, 180]} hours />
            <div class="field field-inline">
              <span class="field-name">Nap or night</span>
              <Seg id="sleep-type" label="Nap or night" value={sleepType(span(durationMin()).start)}
                options={[{ value: 'nap', label: 'Nap' }, { value: 'night', label: 'Night' }]} onChange={setSleepPick} />
            </div>
            <div class="field">
              <span class="field-name">Where</span>
              <div class="icon-choices icon-choices-5">
                {SLEEP_WHERE.map((w) => (
                  <button type="button" key={w} class={`icon-choice ${sleepWhere === w ? 'on' : ''}`} aria-pressed={sleepWhere === w} onClick={() => setSleepWhere(sleepWhere === w ? null : w)}>
                    <Icon name={`options/${w}`} />{SLEEP_WHERE_LABEL[w]}
                  </button>
                ))}
              </div>
            </div>
            {sleepWhere && SAFE_SLEEP_NOTE[sleepWhere] && <p class="flag-note safe-sleep"><Icon name="options/back-to-sleep" /> <Say t={SAFE_SLEEP_NOTE[sleepWhere]!} /></p>}
          </>
        )}

        <WhenField id="entry-when" label={kind === 'sleep' ? 'Fell asleep' : timed ? 'Started' : 'When'} value={when} onChange={setWhen}
          nowLabel={timed && !existing ? (kind === 'sleep' ? 'Just woke up' : 'Just finished') : 'Now'} base={timed ? span(durationMin()).start : undefined} />
        {timed && (() => {
          const sp = span(durationMin());
          const [a, b] = kind === 'sleep' ? ['Fell asleep', 'woke up'] : ['Started', 'ended'];
          return <p class="muted small when-span">{a} {clock(sp.start)}{sp.end && sp.end !== sp.start ? `, ${b} ${clock(sp.end)}` : ''}</p>;
        })()}
        {!fixedWho && <WhoField caregivers={caregivers} value={who} onChange={setWho} />}
        <label>
          Note <span class="muted">(optional)</span>
          <input id="entry-note" value={note} onInput={(e) => setNote(e.currentTarget.value)} maxLength={1000} />
        </label>

        {error && <p class="error">{error}</p>}
        <div class="form-actions">
          {existing && <button type="button" class="btn btn-danger-link" onClick={remove}><Icon name="actions/delete" />Delete</button>}
          <button class="btn btn-primary btn-grow">{existing ? 'Save' : `Save ${TITLE[kind].toLowerCase()}`}</button>
        </div>

        {existing && canRestart(existing, events, Date.now()) && (
          <div class="timer-start">
            <button type="button" class="btn" onClick={restart}><Icon name="actions/timer" />{kind === 'sleep' ? 'Still asleep? Restart the timer' : 'Restart the timer'}</button>
            <p class="muted small">{kind === 'sleep' ? 'It keeps counting from when sleep started.' : 'It picks up where it stopped, on the same side.'}</p>
          </div>
        )}

        {timed && !existing && (
          <div class="timer-start">
            {kind === 'nurse' && (
              <Seg id="timer-side" label="Start on" value={timerSide} options={[{ value: 'left', label: 'Start left' }, { value: 'right', label: 'Start right' }]} onChange={setTimerSide} />
            )}
            <button type="button" class="btn" onClick={startTimer}><Icon name="actions/timer" />{kind === 'sleep' ? 'Asleep now: start a timer' : 'Start a timer instead'}</button>
          </div>
        )}
      </form>
    </Sheet>
  );
}
