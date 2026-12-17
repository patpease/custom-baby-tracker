// The log: what each kind of entry holds, how timers move, how the stash links
// to bottles, the Today numbers, and how queued offline changes apply. Pure
// functions, used by both the phones and the API so they always agree.
import { isVolumeUnit, type VolumeUnit } from './units.ts';
import { MAX_SLEEP_H, SLEEP_TYPES, SLEEP_WHERE, sleepTypeAt, type SleepType, type SleepWhere } from './sleep.ts';

export const KINDS = ['bottle', 'pump', 'nurse', 'diaper', 'activity', 'sleep'] as const;
export type Kind = (typeof KINDS)[number];
export const TIMED_KINDS: readonly Kind[] = ['nurse', 'pump', 'activity', 'sleep'];

export const ACTIVITIES = ['tummy-time', 'bath', 'outside', 'reading'] as const;
export type Activity = (typeof ACTIVITIES)[number];
export const ACTIVITY_LABEL: Record<Activity, string> = { 'tummy-time': 'Tummy time', bath: 'Bath', outside: 'Outside', reading: 'Reading' };

export const STOOL_COLOURS = ['yellow', 'mustard', 'green', 'brown', 'black', 'red', 'white'] as const;
export type StoolColour = (typeof STOOL_COLOURS)[number];
export const STOOL_LABEL: Record<StoolColour, string> = {
  yellow: 'Yellow', mustard: 'Mustard', green: 'Green', brown: 'Brown', black: 'Black', red: 'Red', white: 'White or grey',
};
export const CONSISTENCIES = ['watery', 'seedy', 'soft', 'formed', 'hard'] as const;
export type Consistency = (typeof CONSISTENCIES)[number];

export type Side = 'left' | 'right';
export const otherSide = (s: Side): Side => (s === 'left' ? 'right' : 'left');

export type Bit = 0 | 1;

export interface LogEvent {
  client_id: string;
  kind: Kind;
  started_at: string;
  ended_at: string | null;
  tz_offset: number;
  caregiver_id: number | null;
  note: string | null;
  amount_ml: number | null;
  amount_unit: VolumeUnit | null;
  stash_cid: string | null;
  /** Bottle poured from the fridge pool (Chilled, then Chilling). */
  from_stash: Bit;
  /** A formula bottle: never from the stash, counted toward Fed. */
  formula: Bit;
  left_ml: number | null;
  right_ml: number | null;
  /** Both sides pumped, one total measured (left_ml / right_ml are null). */
  total_ml: number | null;
  pump_unit: VolumeUnit | null;
  left_s: number | null;
  right_s: number | null;
  last_side: Side | null;
  /** Nursing: the side they started on (last_side is where they finished). */
  start_side: Side | null;
  wet: Bit | null;
  dirty: Bit | null;
  colour: StoolColour | null;
  consistency: Consistency | null;
  rash: Bit | null;
  activity: Activity | null;
  /** Sleep: nap or night (from the start time and the night hours, changeable). */
  sleep_type: SleepType | null;
  sleep_where: SleepWhere | null;
  running: Bit;
  timer_side: Side | null;
  timer_segment_at: string | null;
  deleted: Bit;
}

/** Columns the API writes for an event (client_id and kind are fixed at creation). */
export const EVENT_FIELDS = [
  'started_at', 'ended_at', 'tz_offset', 'caregiver_id', 'note',
  'amount_ml', 'amount_unit', 'stash_cid', 'from_stash', 'formula',
  'left_ml', 'right_ml', 'total_ml', 'pump_unit',
  'left_s', 'right_s', 'last_side', 'start_side',
  'wet', 'dirty', 'colour', 'consistency', 'rash',
  'activity', 'sleep_type', 'sleep_where', 'running', 'timer_side', 'timer_segment_at',
] as const satisfies readonly (keyof LogEvent)[];

/**
 * What a freezer bag is for. Feeding milk is the freezer total;
 * the rest is set aside: bath milk isn't for drinking, sick milk was pumped
 * while the nursing parent was sick and is kept for when the baby has the same thing (the
 * note says what), and other is whatever the note says.
 */
export const PURPOSES = ['feed', 'bath', 'sick', 'other'] as const;
export type Purpose = (typeof PURPOSES)[number];
export const PURPOSE_LABEL: Record<Purpose, string> = { feed: 'Feeding', bath: 'Bath', sick: 'Sick', other: 'Other' };
/** Milk a bottle can be made from: feeding milk, and sick milk when they need it. Bath and other milk never reach the pitcher. */
export const drinkable = (p: Purpose) => p === 'feed' || p === 'sick';

export interface StashBag {
  client_id: string;
  pump_cid: string | null;
  pumped_at: string;
  amount_ml: number;
  amount_unit: VolumeUnit | null;
  place: 'fridge' | 'freezer';
  /** 'milk' adds milk; 'toss' takes `amount_ml` out of the fridge pool at `pumped_at`. */
  kind: 'milk' | 'toss';
  /** A freezer bag poured from the Chilled pool at `poured_at` (pumped_at is the oldest milk in it). */
  from_pool: Bit;
  poured_at: string | null;
  thaw_started_at: string | null;
  thawed_at: string | null;
  /** Freezer bags only; fridge milk and tosses are always 'feed'. */
  purpose: Purpose;
  /** When a bath or other bag was used up (it never goes through the pitcher). */
  spent_at: string | null;
  used_at: string | null;
  used_by_cid: string | null;
  note: string | null;
  deleted: Bit;
}
export const BAG_FIELDS = ['pump_cid', 'pumped_at', 'amount_ml', 'amount_unit', 'place', 'note', 'kind', 'from_pool', 'poured_at', 'thaw_started_at', 'thawed_at', 'purpose', 'spent_at'] as const satisfies readonly (keyof StashBag)[];

export class LogError extends Error {}

// ── checking what comes in ──────────────────────────────────────────────────
const MAX_ML = 600; // a very big bottle or pumping session (about 20 oz)
const MAX_S = 3 * 3600;
const FUTURE_SLACK_MS = 10 * 60_000;

const isCid = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(v);
const time = (v: unknown, what: string, now: number, required = true): string | null => {
  if (v === null || v === undefined || v === '') {
    if (required) throw new LogError(`Add ${what}`);
    return null;
  }
  const ms = Date.parse(String(v));
  if (!Number.isFinite(ms)) throw new LogError(`That ${what} doesn’t look right`);
  if (ms > now + FUTURE_SLACK_MS) throw new LogError(`The ${what} is in the future`);
  return new Date(ms).toISOString();
};
const ml = (v: unknown, what: string): number | null => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0 || n > MAX_ML) throw new LogError(`That ${what} doesn’t look right`);
  return n;
};
const secs = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') return null;
  const n = Math.round(Number(v));
  if (!Number.isFinite(n) || n < 0 || n > MAX_S) throw new LogError('That nursing time doesn’t look right');
  return n;
};
const bit = (v: unknown): Bit => (v === true || v === 1 || v === '1' ? 1 : 0);
const oneOf = <T extends string>(list: readonly T[], v: unknown): T | null => ((list as readonly unknown[]).includes(v) ? (v as T) : null);
const side = (v: unknown): Side | null => oneOf(['left', 'right'] as const, v);
const unit = (v: unknown): VolumeUnit | null => (isVolumeUnit(v) ? v : null);

/**
 * Checks a whole event and returns it with only the fields its kind uses.
 * Used for creates, and for edits after merging the change into the stored row.
 */
export function validateEvent(input: unknown, now = Date.now()): LogEvent {
  const b = (input ?? {}) as Record<string, unknown>;
  if (!isCid(b.client_id)) throw new LogError('Missing an id from the phone');
  const kind = oneOf(KINDS, b.kind);
  if (!kind) throw new LogError('Unknown kind of entry');
  const running: Bit = TIMED_KINDS.includes(kind) ? bit(b.running) : 0;
  const started_at = time(b.started_at, 'start time', now)!;
  const ended_at = running ? null : time(b.ended_at, 'end time', now, false);
  if (ended_at && ended_at < started_at) throw new LogError('It ends before it starts');
  const tz = Math.round(Number(b.tz_offset ?? 0));
  const note = b.note ? String(b.note).trim().slice(0, 1000) || null : null;
  const caregiver_id = Number.isInteger(Number(b.caregiver_id)) && b.caregiver_id !== null && b.caregiver_id !== '' ? Number(b.caregiver_id) : null;

  const ev: LogEvent = {
    client_id: b.client_id, kind, started_at, ended_at, tz_offset: Math.max(-840, Math.min(840, Number.isFinite(tz) ? tz : 0)),
    caregiver_id, note,
    amount_ml: null, amount_unit: null, stash_cid: null, from_stash: 0, formula: 0,
    left_ml: null, right_ml: null, total_ml: null, pump_unit: null,
    left_s: null, right_s: null, last_side: null, start_side: null,
    wet: null, dirty: null, colour: null, consistency: null, rash: null,
    activity: null, sleep_type: null, sleep_where: null, running, timer_side: null, timer_segment_at: null, deleted: 0,
  };

  if (kind === 'bottle') {
    ev.amount_ml = ml(b.amount_ml, 'amount');
    if (!ev.amount_ml) throw new LogError('Add how much was fed');
    ev.amount_unit = unit(b.amount_unit) ?? 'oz';
    ev.formula = bit(b.formula);
    // Formula isn't in the stash, so a formula bottle never takes from it.
    ev.from_stash = ev.formula ? 0 : bit(b.from_stash);
    ev.stash_cid = !ev.formula && !ev.from_stash && isCid(b.stash_cid) ? b.stash_cid : null;
  } else if (kind === 'pump') {
    ev.left_ml = ml(b.left_ml, 'left amount');
    ev.right_ml = ml(b.right_ml, 'right amount');
    // A combined total only when no side was measured.
    ev.total_ml = ev.left_ml || ev.right_ml ? null : ml(b.total_ml, 'amount');
    ev.pump_unit = unit(b.pump_unit) ?? 'oz';
    if (!running && !(ev.left_ml || ev.right_ml || ev.total_ml)) throw new LogError('Add how much was pumped');
  } else if (kind === 'nurse') {
    // An optional estimate of how much they took; it counts toward Fed.
    ev.amount_ml = ml(b.amount_ml, 'estimate') || null;
    ev.amount_unit = ev.amount_ml ? unit(b.amount_unit) ?? 'oz' : null;
    ev.left_s = secs(b.left_s);
    ev.right_s = secs(b.right_s);
    ev.start_side = side(b.start_side);
    ev.last_side = side(b.last_side) ?? (ev.right_s && !ev.left_s ? 'right' : ev.left_s && !ev.right_s ? 'left' : ev.start_side);
    if (running) {
      ev.timer_side = side(b.timer_side) ?? 'left';
      ev.timer_segment_at = b.timer_segment_at ? time(b.timer_segment_at, 'timer', now) : null;
      ev.start_side = ev.start_side ?? ev.timer_side;
      ev.last_side = ev.timer_side;
    } else if (!(ev.left_s || ev.right_s || ev.start_side)) throw new LogError('Pick the side nursing started on');
  } else if (kind === 'diaper') {
    ev.wet = bit(b.wet);
    ev.dirty = bit(b.dirty);
    if (!ev.wet && !ev.dirty) throw new LogError('Pick wet, dirty or both');
    ev.colour = ev.dirty ? oneOf(STOOL_COLOURS, b.colour) : null;
    ev.consistency = ev.dirty ? oneOf(CONSISTENCIES, b.consistency) : null;
    ev.rash = bit(b.rash);
  } else if (kind === 'sleep') {
    // Nap or night from the start time unless the phone says which.
    ev.sleep_type = oneOf(SLEEP_TYPES, b.sleep_type) ?? sleepTypeAt(started_at, ev.tz_offset);
    ev.sleep_where = oneOf(SLEEP_WHERE, b.sleep_where);
    if (ended_at && Date.parse(ended_at) - Date.parse(started_at) > MAX_SLEEP_H * 3_600_000) throw new LogError(`That’s longer than ${MAX_SLEEP_H} hours. Check the time asleep`);
  } else {
    ev.activity = oneOf(ACTIVITIES, b.activity);
    if (!ev.activity) throw new LogError('Pick an activity');
  }
  return ev;
}

export function validateBag(input: unknown, now = Date.now()): StashBag {
  const b = (input ?? {}) as Record<string, unknown>;
  if (!isCid(b.client_id)) throw new LogError('Missing an id from the phone');
  const kind = b.kind === 'toss' ? 'toss' : 'milk';
  const amount_ml = ml(b.amount_ml, 'amount');
  if (!amount_ml) throw new LogError(kind === 'toss' ? 'Add how much was tossed' : 'Add how much milk');
  const place = kind === 'toss' ? 'fridge' : oneOf(['fridge', 'freezer'] as const, b.place);
  if (!place) throw new LogError('Pick the fridge or the freezer');
  const from_pool: Bit = kind === 'milk' && place === 'freezer' && bit(b.from_pool) ? 1 : 0;
  const purpose: Purpose = kind === 'milk' && place === 'freezer' ? oneOf(PURPOSES, b.purpose) ?? 'feed' : 'feed';
  if (!drinkable(purpose) && (b.thaw_started_at || b.thawed_at)) throw new LogError(purpose === 'bath' ? 'Bath milk stays out of the pitcher: mark it Used instead' : 'This milk isn’t for feeding, so it stays out of the pitcher: mark it Used instead');
  const spent_at = drinkable(purpose) ? null : time(b.spent_at, 'used time', now, false);
  let thaw_started_at = place === 'freezer' && kind === 'milk' ? time(b.thaw_started_at, 'thawing time', now, false) : null;
  const thawed_at = thaw_started_at || (place === 'freezer' && b.thawed_at) ? time(b.thawed_at, 'thawed time', now, false) : null;
  if (thawed_at && !thaw_started_at) thaw_started_at = thawed_at;
  if (thawed_at && thaw_started_at && thawed_at < thaw_started_at) throw new LogError('It thawed before it started thawing');
  return {
    client_id: b.client_id, pump_cid: isCid(b.pump_cid) ? b.pump_cid : null,
    pumped_at: time(b.pumped_at, 'pumping time', now)!, amount_ml, amount_unit: unit(b.amount_unit) ?? 'oz', place,
    kind, from_pool, poured_at: from_pool ? time(b.poured_at ?? new Date(now).toISOString(), 'freezing time', now) : null,
    thaw_started_at, thawed_at, purpose, spent_at,
    used_at: null, used_by_cid: null, note: b.note ? String(b.note).trim().slice(0, 500) || null : null, deleted: 0,
  };
}

// ── live timers ─────────────────────────────────────────────────────────────
export type TimerOp =
  | { action: 'pause'; at: string }
  | { action: 'resume'; at: string }
  | { action: 'switch'; to: Side; at: string }
  | { action: 'stop'; at: string }
  /** Undo a Stop tapped by mistake (nursing and sleep, see canRestart). */
  | { action: 'restart'; at: string };

/** How long after stopping a nursing or sleep timer it can still be restarted. */
export const RESTART_WINDOW_MS = 30 * 60_000;

/**
 * Whether a stopped entry can be restarted: nursing or sleep, ended
 * under 30 minutes before `at`, and still the latest of its kind, with no
 * other timer of that kind running. `others` is the rest of the log.
 */
export function canRestart(ev: LogEvent, others: LogEvent[], at: number): boolean {
  if ((ev.kind !== 'nurse' && ev.kind !== 'sleep') || ev.running || ev.deleted || !ev.ended_at) return false;
  const gap = at - Date.parse(ev.ended_at);
  if (!(gap >= -60_000 && gap <= RESTART_WINDOW_MS)) return false;
  return !others.some((o) => o.client_id !== ev.client_id && o.kind === ev.kind && !o.deleted && (o.running || o.started_at > ev.started_at));
}

const since = (from: string, to: string) => Math.max(0, Math.round((Date.parse(to) - Date.parse(from)) / 1000));

/**
 * Moves a running timer. Each step says the state it wants (switch *to* a
 * side, pause only if running), so the same step sent twice changes nothing.
 */
export function applyTimer(ev: LogEvent, op: TimerOp): LogEvent {
  if (op.action === 'restart') {
    // Already running (the same step sent twice): nothing to do.
    if (ev.running || (ev.kind !== 'nurse' && ev.kind !== 'sleep')) return ev;
    const e = { ...ev, running: 1 as Bit, ended_at: null };
    // Nursing picks up where it stopped, on the side they were on; the minutes in
    // between don't count. Sleep is one span from when they fell asleep, so it
    // simply runs on.
    if (e.kind === 'nurse') {
      e.timer_side = e.last_side ?? e.start_side ?? 'left';
      e.timer_segment_at = op.at;
    }
    return e;
  }
  if (!ev.running) return ev;
  const e = { ...ev };
  const bank = () => {
    if (e.kind === 'nurse' && e.timer_segment_at && e.timer_side) {
      const key = e.timer_side === 'left' ? 'left_s' : 'right_s';
      e[key] = (e[key] ?? 0) + since(e.timer_segment_at, op.at);
      e.timer_segment_at = null;
    }
  };
  if (op.action === 'pause') bank();
  else if (op.action === 'resume') {
    if (e.kind === 'nurse' && !e.timer_segment_at) e.timer_segment_at = op.at;
  } else if (op.action === 'switch') {
    if (e.kind === 'nurse' && e.timer_side !== op.to) {
      bank();
      e.timer_side = op.to;
      e.last_side = op.to;
      e.timer_segment_at = op.at;
    }
  } else {
    bank();
    e.running = 0;
    e.ended_at = op.at;
    e.timer_segment_at = null;
    if (e.kind === 'nurse') e.last_side = e.timer_side ?? e.last_side;
  }
  return e;
}

/** Seconds on the clock: per side for nursing, start to now otherwise. */
export function timerSeconds(ev: LogEvent, now: number): { total: number; left: number; right: number } {
  if (ev.kind === 'nurse') {
    let left = ev.left_s ?? 0;
    let right = ev.right_s ?? 0;
    if (ev.running && ev.timer_segment_at) {
      const run = Math.max(0, Math.round((now - Date.parse(ev.timer_segment_at)) / 1000));
      if (ev.timer_side === 'right') right += run;
      else left += run;
    }
    return { total: left + right, left, right };
  }
  const end = ev.ended_at ? Date.parse(ev.ended_at) : now;
  return { total: Math.max(0, Math.round((end - Date.parse(ev.started_at)) / 1000)), left: 0, right: 0 };
}

// ── the Today numbers ───────────────────────────────────────────────────────
export interface Summary {
  lastFeedAt: string | null;
  feedingNow: boolean;
  /** Bottles plus nursing estimates. */
  fedTodayMl: number;
  /** The nursing estimates within fedTodayMl. */
  nurseMlToday: number;
  bottlesToday: number;
  nursesToday: number;
  pumpedTodayMl: number;
  lastPump: { ml: number; at: string } | null;
  wetToday: number;
  dirtyToday: number;
  nextSide: Side | null;
}


/**
 * Which side a nursing feed started on, and whether both sides were used.
 * Older entries (before start_side) are worked out from the minutes and the
 * side they finished on.
 */
export function nurseSides(e: Pick<LogEvent, 'start_side' | 'last_side' | 'left_s' | 'right_s'>): { start: Side | null; both: boolean } {
  const timed = !!(e.left_s && e.right_s);
  const start = e.start_side ?? (timed && e.last_side ? otherSide(e.last_side) : e.last_side ?? (e.left_s ? 'left' : e.right_s ? 'right' : null));
  return { start, both: timed || (!!start && !!e.last_side && start !== e.last_side) };
}

/** The next feed starts on the side this one didn't start on. */
export const nextSideAfter = (e: LogEvent): Side | null => {
  const { start } = nurseSides(e);
  return start ? otherSide(start) : null;
};
/** Milk from one pumping session: both sides, or the combined total. */
export const pumpMl = (e: Pick<LogEvent, 'left_ml' | 'right_ml' | 'total_ml'>) => (e.left_ml ?? 0) + (e.right_ml ?? 0) + (e.total_ml ?? 0);

/** `dayStart` is local midnight on the phone, as a timestamp. */
export function summarize(events: LogEvent[], bags: StashBag[], dayStart: number): Summary {
  const live = events.filter((e) => !e.deleted);
  const today = live.filter((e) => Date.parse(e.started_at) >= dayStart);
  const feeds = live.filter((e) => e.kind === 'bottle' || e.kind === 'nurse');
  // Everything counts from when it started.
  const byStart = (a: LogEvent, b: LogEvent) => b.started_at.localeCompare(a.started_at);
  const doneFeeds = feeds.filter((e) => !e.running).sort(byStart);
  const nurses = live.filter((e) => e.kind === 'nurse').sort(byStart);
  const pumps = live.filter((e) => e.kind === 'pump' && !e.running).sort(byStart);
  const last = nurses[0];
  return {
    lastFeedAt: doneFeeds[0] ? doneFeeds[0].started_at : null,
    feedingNow: feeds.some((e) => e.running),
    fedTodayMl: today.filter((e) => e.kind === 'bottle' || e.kind === 'nurse').reduce((s, e) => s + (e.amount_ml ?? 0), 0),
    nurseMlToday: today.filter((e) => e.kind === 'nurse').reduce((s, e) => s + (e.amount_ml ?? 0), 0),
    bottlesToday: today.filter((e) => e.kind === 'bottle').length,
    nursesToday: today.filter((e) => e.kind === 'nurse').length,
    pumpedTodayMl: today.filter((e) => e.kind === 'pump' && !e.running).reduce((s, e) => s + pumpMl(e), 0),
    lastPump: pumps[0] ? { ml: pumpMl(pumps[0]), at: pumps[0].started_at } : null,
    wetToday: today.filter((e) => e.kind === 'diaper' && e.wet).length,
    dirtyToday: today.filter((e) => e.kind === 'diaper' && e.dirty).length,
    nextSide: last ? nextSideAfter(last) : null,
  };
}


/** Black is normal for the first few days (meconium); red and white/grey always need a call. */
export function stoolFlag(colour: StoolColour | null, ageDays: number | null): string | null {
  if (colour === 'red' || colour === 'white') return 'Worth a call to the pediatrician.';
  if (colour === 'black' && (ageDays === null || ageDays > 4)) return 'Black after the first few days is worth a call to the pediatrician.';
  return null;
}

// ── offline changes ─────────────────────────────────────────────────────────
export type Op = { id: string } & (
  | { type: 'create'; event: LogEvent }
  | { type: 'update'; cid: string; patch: Partial<LogEvent> }
  | { type: 'delete'; cid: string }
  | { type: 'restore'; cid: string }
  | { type: 'timer'; cid: string; timer: TimerOp }
  | { type: 'bag-create'; bag: StashBag }
  | { type: 'bag-update'; cid: string; patch: Partial<StashBag> }
  | { type: 'bag-delete'; cid: string }
  | { type: 'bag-restore'; cid: string }
);

export interface LogState { events: LogEvent[]; bags: StashBag[] }

/** The request that sends one change to the API. */
export function opRequest(op: Op): { method: string; path: string; body?: unknown } {
  switch (op.type) {
    case 'create': return { method: 'POST', path: '/api/events', body: op.event };
    case 'update': return { method: 'PATCH', path: `/api/events/${op.cid}`, body: op.patch };
    case 'delete': return { method: 'DELETE', path: `/api/events/${op.cid}` };
    case 'restore': return { method: 'POST', path: `/api/events/${op.cid}/restore` };
    case 'timer': return { method: 'POST', path: `/api/events/${op.cid}/timer`, body: op.timer };
    case 'bag-create': return { method: 'POST', path: '/api/stash', body: op.bag };
    case 'bag-update': return { method: 'PATCH', path: `/api/stash/${op.cid}`, body: op.patch };
    case 'bag-delete': return { method: 'DELETE', path: `/api/stash/${op.cid}` };
    case 'bag-restore': return { method: 'POST', path: `/api/stash/${op.cid}/restore` };
  }
}

/** Applies changes still waiting to be sent on top of what the server last said. */
export function applyOps(state: LogState, ops: Op[]): LogState {
  let { events, bags } = state;
  const put = (e: LogEvent) => {
    events = events.some((x) => x.client_id === e.client_id) ? events.map((x) => (x.client_id === e.client_id ? e : x)) : [...events, e];
  };
  const find = (cid: string) => events.find((x) => x.client_id === cid);
  for (const op of ops) {
    if (op.type === 'create') {
      if (find(op.event.client_id)) continue;
      put(op.event);
    } else if (op.type === 'update' || op.type === 'delete' || op.type === 'restore' || op.type === 'timer') {
      const cur = find(op.cid);
      if (!cur) continue;
      const next =
        op.type === 'update' ? { ...cur, ...op.patch, client_id: cur.client_id, kind: cur.kind }
        : op.type === 'delete' ? { ...cur, deleted: 1 as Bit }
        : op.type === 'restore' ? { ...cur, deleted: 0 as Bit }
        : applyTimer(cur, op.timer);
      put(next);
    } else if (op.type === 'bag-create') {
      if (!bags.some((b) => b.client_id === op.bag.client_id)) bags = [...bags, op.bag];
    } else {
      bags = bags.map((b) => (b.client_id !== op.cid ? b
        : op.type === 'bag-update' ? { ...b, ...op.patch, client_id: b.client_id }
        : { ...b, deleted: (op.type === 'bag-delete' ? 1 : 0) as Bit }));
    }
  }
  return { events, bags };
}

/** A short random id for a new entry, made on the phone. */
export function newCid(): string {
  const a = new Uint8Array(12);
  crypto.getRandomValues(a);
  return Array.from(a, (x) => x.toString(36).padStart(2, '0')).join('').slice(0, 20);
}
