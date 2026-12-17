// Importing history from Huckleberry's CSV export (Huckleberry → Settings →
// Export data). Parsed on the phone so the preview shows exactly what will be
// added; the server checks every entry again before saving.
//
// Huckleberry's columns: Type, Start, End, Duration, Start Condition, Start
// Location, End Condition, Notes, Logged By. What each holds depends on Type:
//   Feed    Start Condition "Breast Milk", Start Location "Bottle", End Condition "50ml"
//   Pump    Start Condition "50ml" (one total, so it comes in as Both with that total)
//   Diaper  End Condition "Pee", "Poo:small", "Both, pee:medium poo:small";
//           the stool colour sits in Duration and the consistency in Start Condition
// Times are wall-clock times with no zone, read in the phone's time zone.
//
// Each row gets an id made from its contents, so importing the same file
// twice adds nothing the second time.
import { CONSISTENCIES, STOOL_COLOURS, validateEvent, LogError, type Consistency, type Kind, type LogEvent, type StoolColour } from './log.ts';
import { isVolumeUnit, volumeToMl, type VolumeUnit } from './units.ts';

export class ImportError extends Error {}

export interface Skipped { line: number; type: string; at: string; reason: string }
export interface ImportPlan {
  events: LogEvent[];
  skipped: Skipped[];
  counts: Partial<Record<Kind, number>>;
  from: string | null;
  to: string | null;
}
export interface Who { id: number; name: string; role: string }

/** RFC 4180 CSV: quoted fields, doubled quotes, commas and newlines inside quotes. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  const s = text.replace(/^﻿/, '');
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c === '"' && s[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && s[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += c;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows.filter((r) => r.some((f) => f.trim() !== ''));
}

/** Two FNV-1a hashes, so ids are stable for the same row. */
function hashId(s: string): string {
  let a = 0x811c9dc5, b = 0x01000193 ^ 0x5bd1e995;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193) >>> 0;
    b = Math.imul(b ^ c, 0x5bd1e995) >>> 0;
  }
  return a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0');
}

/** "2026-11-20 12:00" in the phone's time zone → an instant and the zone offset then. */
function localTime(v: string): { iso: string; tz: number } | null {
  const m = v.trim().match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (!m) return null;
  const d = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] ?? 0));
  if (Number.isNaN(d.getTime())) return null;
  return { iso: d.toISOString(), tz: -d.getTimezoneOffset() };
}

/** "50ml", "1.5 oz", "2oz" → ml and the unit it was written in. */
export function amount(v: string): { ml: number; unit: VolumeUnit } | null {
  const m = v.trim().toLowerCase().match(/^(\d+(?:\.\d+)?)\s*(ml|oz)$/);
  if (!m || !isVolumeUnit(m[2])) return null;
  return { ml: volumeToMl(Number(m[1]), m[2]), unit: m[2] };
}

/** "00:15" or "1:05:00" → seconds. */
function duration(v: string): number | null {
  const m = v.trim().match(/^(\d+):(\d{2})(?::(\d{2}))?$/);
  if (!m) return null;
  return m[3] !== undefined ? +m[1] * 3600 + +m[2] * 60 + +m[3] : +m[1] * 3600 + +m[2] * 60;
}

const COLOUR: Record<string, StoolColour> = Object.fromEntries(STOOL_COLOURS.map((c) => [c, c]));
Object.assign(COLOUR, { grey: 'white', gray: 'white', orange: 'mustard' });
const CONSISTENCY: Record<string, Consistency | null> = {
  ...Object.fromEntries(CONSISTENCIES.map((c) => [c, c])),
  runny: 'watery', liquid: 'watery', loose: 'soft', pasty: 'soft', mushy: 'soft', solid: 'formed', firm: 'formed', pellets: 'hard',
  mucousy: null, mucous: null, mucus: null, mucusy: null,
};
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * Turns a Huckleberry export into entries. `caregiver` tags rows with no
 * "Logged By" (or one that doesn't match a name).
 */
export function planHuckleberry(csv: string, opts: { caregiver: number | null; caregivers: Who[]; now?: number }): ImportPlan {
  const rows = parseCsv(csv);
  const head = (rows[0] ?? []).map((h) => h.trim().toLowerCase());
  const col = (name: string) => head.indexOf(name);
  if (col('type') < 0 || col('start') < 0 || col('end condition') < 0) {
    throw new ImportError('That doesn’t look like a Huckleberry export. In Huckleberry, use Settings → Export data, then pick the CSV file here.');
  }
  const get = (r: string[], name: string) => (col(name) >= 0 ? (r[col(name)] ?? '').trim() : '');
  const now = opts.now ?? Date.now();
  const seen = new Map<string, number>();
  const plan: ImportPlan = { events: [], skipped: [], counts: {}, from: null, to: null };

  rows.slice(1).forEach((r, i) => {
    const line = i + 2;
    const type = get(r, 'type');
    const startRaw = get(r, 'start');
    const skip = (reason: string) => plan.skipped.push({ line, type: type || '?', at: startRaw, reason });
    const start = localTime(startRaw);
    if (!start) return skip('No start time');

    // The id: the row's own contents, plus how many identical rows came before.
    const sig = r.map((f) => f.trim()).join('␟');
    const nth = (seen.get(sig) ?? 0) + 1;
    seen.set(sig, nth);
    const client_id = `hb-${hashId(`${sig}#${nth}`)}`;

    const end = localTime(get(r, 'end'));
    const dur = duration(get(r, 'duration'));
    const endIso = end?.iso ?? (dur ? new Date(Date.parse(start.iso) + dur * 1000).toISOString() : null);
    const loggedBy = get(r, 'logged by').toLowerCase();
    const who = opts.caregivers.find((c) => loggedBy && (c.name.toLowerCase() === loggedBy || c.role === loggedBy))?.id ?? opts.caregiver;
    const notes: string[] = [];
    const note0 = get(r, 'notes');
    if (note0) notes.push(note0);
    const base = { client_id, started_at: start.iso, tz_offset: start.tz, caregiver_id: who };

    let input: Record<string, unknown>;
    const t = type.toLowerCase();
    if (t === 'feed') {
      const what = get(r, 'start condition').toLowerCase();
      const where = get(r, 'start location').toLowerCase();
      if (where && where !== 'bottle') return skip('Nursing from Huckleberry isn’t imported (only bottles)');
      // Breast milk or formula; anything else isn't tracked.
      const formula = what.includes('formula');
      if (what && !what.includes('breast') && !formula) return skip(`${cap(what)} isn’t tracked yet`);
      const a = amount(get(r, 'end condition'));
      if (!a || a.ml <= 0) return skip('No amount');
      input = { ...base, kind: 'bottle', amount_ml: a.ml, amount_unit: a.unit, formula: formula ? 1 : 0 };
    } else if (t === 'pump') {
      const a = amount(get(r, 'start condition')) ?? amount(get(r, 'end condition'));
      if (!a || a.ml <= 0) return skip(`No amount${note0 ? ` (note: “${note0}”)` : ''}`);
      input = { ...base, kind: 'pump', ended_at: endIso, total_ml: a.ml, pump_unit: a.unit };
    } else if (t === 'diaper') {
      const what = get(r, 'end condition').toLowerCase();
      const wet = what.startsWith('both') || what.includes('pee');
      const dirty = what.startsWith('both') || what.includes('poo');
      if (!wet && !dirty) return skip(what ? `“${get(r, 'end condition')}” diaper` : 'Not wet or dirty');
      const sizes = [...what.matchAll(/(pee|poo)\s*:\s*([a-z]+)/g)].map((m) => `${m[1]} ${m[2]}`);
      if (sizes.length) notes.push(cap(sizes.join(', ')));
      // Colour and consistency: look in every column, since Huckleberry moves them.
      const words = [get(r, 'duration'), get(r, 'start condition'), get(r, 'start location')].map((w) => w.toLowerCase());
      const colour = words.map((w) => COLOUR[w]).find(Boolean) ?? null;
      const cw = words.find((w) => w in CONSISTENCY);
      const consistency = cw ? CONSISTENCY[cw] : null;
      if (cw && consistency === null) notes.push(cap(cw));
      input = { ...base, kind: 'diaper', wet, dirty, colour: dirty ? colour : null, consistency: dirty ? consistency : null };
    } else {
      return skip(`${type || 'Unknown'} entries aren’t imported`);
    }
    input.note = notes.join(' · ') || null;
    try {
      const ev = validateEvent(input, now);
      plan.events.push(ev);
      plan.counts[ev.kind] = (plan.counts[ev.kind] ?? 0) + 1;
      if (!plan.from || ev.started_at < plan.from) plan.from = ev.started_at;
      if (!plan.to || ev.started_at > plan.to) plan.to = ev.started_at;
    } catch (e) {
      if (e instanceof LogError) return skip(e.message);
      throw e;
    }
  });
  plan.events.sort((a, b) => a.started_at.localeCompare(b.started_at));
  return plan;
}
