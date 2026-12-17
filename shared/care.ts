// Health, part 2: temperatures and sick days, doctor visits (with
// developmental screenings), and vaccines. Pure, so the API and the phones
// share one set of rules (tests/care.test.ts).
//
// Sources (AAP, reviewed 2026-11-27): HealthyChildren.org "Fever and Your
// Baby" and "When to Call the Pediatrician"; the Bright Futures/AAP
// periodicity schedule; the AAP 2026 immunization schedule; "Milestones
// Matter" (screenings). Their pediatrician's advice always comes first.

export class CareError extends Error {}

const text = (v: unknown, max: number) => (v === null || v === undefined ? null : String(v).trim().slice(0, max) || null);
const isCid = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(v);
const isYmd = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && new Date(`${s}T00:00:00Z`).toISOString().startsWith(s);
const cg = (v: unknown) => (v === null || v === undefined || v === '' || !Number.isInteger(Number(v)) ? null : Number(v));
const tz = (v: unknown) => { const n = Math.round(Number(v ?? 0)); return Number.isFinite(n) ? Math.max(-840, Math.min(840, n)) : 0; };

// ── temperature ─────────────────────────────────────────────────────────────
export type Method = 'rectal' | 'armpit' | 'forehead' | 'ear' | 'oral';
export const METHODS: readonly Method[] = ['rectal', 'armpit', 'forehead', 'ear', 'oral'];
export const METHOD_LABEL: Record<Method, string> = { rectal: 'Rectal', armpit: 'Armpit', forehead: 'Forehead', ear: 'Ear', oral: 'Mouth' };
/** AAP: fever is 100.4°F (38°C) rectal, ear or forehead; 100°F (37.8°C) by mouth; 99°F (37.2°C) armpit. */
export const FEVER_C: Record<Method, number> = { rectal: 38, ear: 38, forehead: 38, oral: 37.8, armpit: 37.2 };

export const SYMPTOMS = ['cough', 'runny-nose', 'vomiting', 'diarrhea', 'rash', 'fussy', 'sleepy', 'poor-feeding', 'trouble-breathing'] as const;
export type Symptom = (typeof SYMPTOMS)[number];
export const SYMPTOM_LABEL: Record<Symptom, string> = {
  cough: 'Cough', 'runny-nose': 'Runny nose', vomiting: 'Vomiting', diarrhea: 'Diarrhea', rash: 'Rash',
  fussy: 'Very fussy', sleepy: 'Unusually sleepy', 'poor-feeding': 'Not feeding well', 'trouble-breathing': 'Trouble breathing',
};

export type TempUnit = 'F' | 'C';
export const fToC = (f: number) => ((f - 32) * 5) / 9;
export const cToF = (c: number) => (c * 9) / 5 + 32;
export const showTemp = (c: number, u: TempUnit) => `${(u === 'F' ? cToF(c) : c).toFixed(1)}°${u}`;

export interface Temp {
  client_id: string; taken_at: string; tz_offset: number; temp_c: number; temp_unit: TempUnit; method: Method;
  symptoms: string | null; note: string | null; caregiver_id: number | null; deleted: number;
}

export function validateTemp(b: Record<string, unknown>, now = Date.now()): Temp {
  if (!isCid(b.client_id)) throw new CareError('Missing an id from the phone');
  const unit: TempUnit = b.temp_unit === 'C' ? 'C' : 'F';
  const value = Number(b.temp_c ?? NaN);
  if (!Number.isFinite(value)) throw new CareError('Add the temperature');
  if (value < 33 || value > 43) throw new CareError(`That temperature doesn’t look right (${showTemp(value, unit)})`);
  const ms = Date.parse(String(b.taken_at ?? ''));
  if (!Number.isFinite(ms) || ms > now + 10 * 60_000) throw new CareError('That time doesn’t look right');
  const method = (METHODS as readonly unknown[]).includes(b.method) ? (b.method as Method) : 'rectal';
  const sym = String(b.symptoms ?? '').split(',').map((s) => s.trim()).filter((s) => (SYMPTOMS as readonly string[]).includes(s));
  return {
    client_id: b.client_id, taken_at: new Date(ms).toISOString(), tz_offset: tz(b.tz_offset), temp_c: value, temp_unit: unit, method,
    symptoms: sym.length ? [...new Set(sym)].join(',') : null, note: text(b.note, 500), caregiver_id: cg(b.caregiver_id), deleted: 0,
  };
}

export interface Advice { level: 'call-now' | 'fever' | 'ok'; title: string; detail: string; tip: string | null }

/**
 * What a reading means at their age. Under 3 months, any fever means calling
 * the pediatrician now (some AAP pages say 2 months; we use 3 to be safe).
 */
export function feverAdvice(t: Pick<Temp, 'temp_c' | 'method' | 'symptoms'>, ageDays: number | null): Advice {
  const young = ageDays !== null && ageDays < 91;
  const fever = t.temp_c >= FEVER_C[t.method];
  const breathing = String(t.symptoms ?? '').split(',').includes('trouble-breathing');
  const tip = young && t.method !== 'rectal' ? 'Under 3 months, a rectal reading is the most accurate.' : null;
  if (breathing) return { level: 'call-now', title: 'Call the pediatrician now', detail: 'Trouble breathing needs a doctor right away. Call 911 if {they are} struggling to breathe or turning blue.', tip };
  if (fever && young) return { level: 'call-now', title: 'Fever under 3 months: call now', detail: 'The AAP says to call the pediatrician right away, even if {they seem} well.', tip };
  if (fever) return { level: 'fever', title: 'Fever', detail: 'Call the pediatrician if {they seem} very ill, unusually drowsy or very fussy, or you’re worried.', tip };
  return { level: 'ok', title: 'No fever', detail: `Fever starts at ${showTemp(FEVER_C[t.method], 'F')} (${t.method === 'rectal' || t.method === 'ear' || t.method === 'forehead' ? 'rectal, ear or forehead' : METHOD_LABEL[t.method].toLowerCase()}).`, tip };
}

// ── well-child visits (Bright Futures/AAP) ─────────────────────────────────
export interface WellVisit { key: string; label: string; months: number; days?: number; screenings: Screening[] }
export type Screening = 'dev' | 'autism';
export const SCREENING_LABEL: Record<Screening, string> = { dev: 'Developmental screening', autism: 'Autism screening' };
const wv = (key: string, label: string, months: number, screenings: Screening[] = [], days?: number): WellVisit => ({ key, label, months, screenings, days });
export const WELL_VISITS: readonly WellVisit[] = [
  wv('3-5d', '3–5 day', 0, [], 4), wv('1m', '1 month', 1), wv('2m', '2 month', 2), wv('4m', '4 month', 4), wv('6m', '6 month', 6),
  wv('9m', '9 month', 9, ['dev']), wv('12m', '12 month', 12), wv('15m', '15 month', 15), wv('18m', '18 month', 18, ['dev', 'autism']),
  wv('24m', '2 year', 24, ['autism']), wv('30m', '30 month', 30, ['dev']), wv('3y', '3 year', 36), wv('4y', '4 year', 48), wv('5y', '5 year', 60),
];
export const wellVisit = (key: string | null | undefined) => WELL_VISITS.find((v) => v.key === key) ?? null;

/** The date a well visit is due: their birthday plus that age. */
export function dueOn(birth: string, v: Pick<WellVisit, 'months' | 'days'>): string {
  const [y, m, d] = birth.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + v.months, d));
  if (dt.getUTCDate() !== d) dt.setUTCDate(0); // Jan 31 + 1 month → Feb 28
  if (v.days) dt.setUTCDate(dt.getUTCDate() + v.days);
  return dt.toISOString().slice(0, 10);
}

export interface Visit {
  client_id: string; kind: 'well' | 'sick' | 'other'; well_key: string | null; visit_on: string; visit_time: string | null;
  doctor: string | null; questions: string | null; notes: string | null; screenings: string | null; growth_cid: string | null; done: number; deleted: number;
}
export interface ScreeningResult { key: Screening; result: 'ok' | 'follow-up' | null; note?: string | null }

export function validateVisit(b: Record<string, unknown>): Visit {
  if (!isCid(b.client_id)) throw new CareError('Missing an id from the phone');
  const kind = b.kind === 'sick' || b.kind === 'other' ? b.kind : 'well';
  const well_key = kind === 'well' && wellVisit(String(b.well_key)) ? String(b.well_key) : null;
  if (!isYmd(b.visit_on)) throw new CareError('Pick the date of the visit');
  const time = String(b.visit_time ?? '').trim();
  const visit_time = /^\d{2}:\d{2}$/.test(time) ? time : null;
  let screenings: string | null = null;
  if (Array.isArray(b.screenings)) {
    const ok = (b.screenings as ScreeningResult[]).filter((s) => s && (s.key === 'dev' || s.key === 'autism'))
      .map((s) => ({ key: s.key, result: s.result === 'ok' || s.result === 'follow-up' ? s.result : null, note: text(s.note, 300) }));
    screenings = ok.length ? JSON.stringify(ok) : null;
  } else if (typeof b.screenings === 'string') screenings = b.screenings.slice(0, 2000) || null;
  return {
    client_id: b.client_id, kind, well_key, visit_on: b.visit_on, visit_time, doctor: text(b.doctor, 80), questions: text(b.questions, 2000),
    notes: text(b.notes, 4000), screenings, growth_cid: isCid(b.growth_cid) ? b.growth_cid : null, done: b.done ? 1 : 0, deleted: 0,
  };
}

export function screeningsOf(v: Pick<Visit, 'screenings'>): ScreeningResult[] {
  try { return v.screenings ? JSON.parse(v.screenings) : []; } catch { return []; }
}

/** The well visits with whatever's been booked or recorded for each. */
export function wellPlan(birth: string, visits: Visit[], today: string) {
  const live = visits.filter((v) => !v.deleted);
  return WELL_VISITS.map((w) => {
    const visit = live.find((v) => v.well_key === w.key) ?? null;
    const due = dueOn(birth, w);
    const state = visit?.done ? 'done' : visit ? 'booked' : due < today ? 'missed' : 'upcoming';
    return { w, due, visit, state } as const;
  });
}

/** The next visit to show on Today: one booked in the next 7 days, or a well visit due within 7 days and not booked. */
export function nextVisitAlert(birth: string | null, visits: Visit[], today: string) {
  const soon = (d: string) => d >= today && Date.parse(`${d}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`) <= 7 * 86_400_000;
  const booked = visits.filter((v) => !v.deleted && !v.done && soon(v.visit_on)).sort((a, b) => (a.visit_on + (a.visit_time ?? '')).localeCompare(b.visit_on + (b.visit_time ?? '')))[0];
  if (booked) return { kind: 'booked' as const, visit: booked, w: wellVisit(booked.well_key) };
  if (!birth) return null;
  const unbooked = wellPlan(birth, visits, today).find((x) => x.state === 'upcoming' && soon(x.due));
  return unbooked ? { kind: 'due' as const, due: unbooked.due, w: unbooked.w } : null;
}

// ── vaccines (AAP 2026 schedule, birth to 6) ───────────────────────────────
export interface VaccineDef { key: string; name: string; doses: { from: number; to: number; note?: string }[]; note?: string }
const d = (from: number, to = from, note?: string) => ({ from, to, note });
/** Ages in months. Brands and their pediatrician's plan can change the exact doses. */
export const VACCINES: readonly VaccineDef[] = [
  { key: 'hepb', name: 'Hepatitis B', doses: [d(0, 0, 'Within a day of birth'), d(1, 2), d(6, 18)] },
  { key: 'rsv', name: 'RSV antibody', doses: [d(0, 8, 'One dose in {their} first RSV season (Oct–Mar), unless the RSV vaccine in pregnancy covers {them}')] },
  { key: 'rv', name: 'Rotavirus', doses: [d(2), d(4), d(6, 6, 'Only for the 3-dose brand')], note: 'By mouth; 2 or 3 doses depending on the brand' },
  { key: 'dtap', name: 'DTaP', doses: [d(2), d(4), d(6), d(15, 18), d(48, 72)], note: 'Diphtheria, tetanus, whooping cough' },
  { key: 'hib', name: 'Hib', doses: [d(2), d(4), d(6, 6, 'Depends on the brand'), d(12, 15)] },
  { key: 'pcv', name: 'Pneumococcal', doses: [d(2), d(4), d(6), d(12, 15)] },
  { key: 'ipv', name: 'Polio', doses: [d(2), d(4), d(6, 18), d(48, 72)] },
  { key: 'flu', name: 'Flu', doses: [d(6, 6, 'Every fall from 6 months; the first time, 2 doses 4 weeks apart')] },
  { key: 'mmr', name: 'MMR', doses: [d(12, 15), d(48, 72)], note: 'Measles, mumps, rubella' },
  { key: 'var', name: 'Chickenpox', doses: [d(12, 15), d(48, 72)] },
  { key: 'hepa', name: 'Hepatitis A', doses: [d(12, 23), d(18, 23, '6 months after the first')] },
];
export const vaccineName = (key: string, name?: string | null) => VACCINES.find((v) => v.key === key)?.name ?? name ?? 'Vaccine';

export interface VaccineDose { client_id: string; vaccine: string; dose_no: number | null; name: string | null; given_on: string; visit_cid: string | null; reaction: string | null; note: string | null; deleted: number }

export function validateVaccineDose(b: Record<string, unknown>, today?: string): VaccineDose {
  if (!isCid(b.client_id)) throw new CareError('Missing an id from the phone');
  const vaccine = String(b.vaccine ?? '');
  const def = VACCINES.find((v) => v.key === vaccine);
  if (!def && vaccine !== 'other') throw new CareError('Pick a vaccine');
  const name = vaccine === 'other' ? text(b.name, 60) : null;
  if (vaccine === 'other' && !name) throw new CareError('Add the vaccine’s name');
  const n = b.dose_no === null || b.dose_no === undefined || b.dose_no === '' ? null : Number(b.dose_no);
  if (n !== null && (!Number.isInteger(n) || n < 1 || n > 12)) throw new CareError('That dose number doesn’t look right');
  if (!isYmd(b.given_on)) throw new CareError('Pick the date it was given');
  if (today && b.given_on > today) throw new CareError('That date is in the future');
  return { client_id: b.client_id, vaccine, dose_no: n, name, given_on: b.given_on, visit_cid: isCid(b.visit_cid) ? b.visit_cid : null, reaction: text(b.reaction, 300), note: text(b.note, 500), deleted: 0 };
}

const monthsOld = (birth: string, on: string) => {
  const [by, bm, bd] = birth.split('-').map(Number);
  const [y, m, dd] = on.split('-').map(Number);
  return (y - by) * 12 + (m - bm) - (dd < bd ? 1 : 0);
};

export interface DoseState { def: VaccineDef; n: number; window: { from: number; to: number; note?: string }; given: VaccineDose | null; state: 'given' | 'due' | 'late' | 'upcoming' }

/** Every scheduled dose, given or not: due once they reach the start of its window, late after it closes. */
export function vaccinePlan(birth: string, doses: VaccineDose[], today: string): DoseState[] {
  const age = monthsOld(birth, today);
  const live = doses.filter((x) => !x.deleted);
  const out: DoseState[] = [];
  for (const def of VACCINES) {
    const mine = live.filter((x) => x.vaccine === def.key).sort((a, b) => a.given_on.localeCompare(b.given_on));
    def.doses.forEach((w, i) => {
      // A dose counts by its number, or else in the order given.
      const given = mine.find((x) => x.dose_no === i + 1) ?? mine.filter((x) => x.dose_no === null)[i - mine.filter((x) => x.dose_no !== null && x.dose_no <= i).length] ?? null;
      const state = given ? 'given' : age > w.to ? 'late' : age >= w.from ? 'due' : 'upcoming';
      out.push({ def, n: i + 1, window: w, given, state });
    });
  }
  return out;
}

/** Doses that will be due by a visit (their age on that date), not yet given. */
export const dueBy = (birth: string, doses: VaccineDose[], on: string) =>
  vaccinePlan(birth, doses, on).filter((x) => x.state === 'due' || x.state === 'late');

/** "Birth", "2 months", "12–15 months", "4–6 years". */
export function windowLabel(w: { from: number; to: number }): string {
  const one = (m: number) => (m === 0 ? 'birth' : m % 12 === 0 && m >= 24 ? `${m / 12}` : `${m}`);
  const unit = (m: number) => (m >= 24 && m % 12 === 0 ? 'years' : 'months');
  if (w.from === 0 && w.to === 0) return 'Birth';
  if (w.from === w.to) return `${one(w.from)} ${unit(w.from)}`;
  const label = `${w.from === 0 ? 'Birth' : one(w.from)}–${one(w.to)} ${unit(w.to)}`;
  return label.charAt(0).toUpperCase() + label.slice(1);
}
