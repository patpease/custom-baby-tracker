// The three calendar views in Reports. Day: a 24-hour timeline, an hour a
// row, timed entries as blocks and bottles and diapers as marks, each in its
// kind's colour. Week: seven 24-hour strips side by side so rhythms show up as
// a pattern, with totals under each day. Month: a calendar of daily totals.
import { useEffect, useRef } from 'preact/hooks';
import { useApp } from '../App';
import { Icon, Art, avatarName } from '../icons';
import { KIND, eventText, shortText } from '../kinds';
import { clock, durText } from '../dates';
import { formatVolume, mlToVolume } from '../../shared/units.ts';
import { layoutDay, monthGrid, keyOfLocal, type DayKey, type DayTotals } from '../../shared/calendar.ts';
import type { LogEvent, StashBag } from '../../shared/log.ts';

const HOUR_PX = 44;
const ITEM_PX = 30; // the shortest an entry is drawn
const hourLabel = (h: number) => (h === 0 ? '12 AM' : h < 12 ? `${h} AM` : h === 12 ? '12 PM' : `${h - 12} PM`);
const shortHour = (h: number) => (h === 0 ? '12a' : h < 12 ? `${h}a` : h === 12 ? '12p' : `${h - 12}p`);

/** The four day totals, as tiles (same look as Today). */
export function TotalsTiles({ t, label }: { t: DayTotals; label?: string }) {
  const { units, settings } = useApp();
  const v = (ml: number) => formatVolume(ml, units.volume_unit);
  return (
    <div class="stats" aria-label={label}>
      <div class="k-bottle"><span class="stat-label">Fed</span><span class="stat-value">{v(t.fedMl)}</span><small>{t.bottles} {t.bottles === 1 ? 'bottle' : 'bottles'}{settings.show_nursing && t.nurses ? ` · ${t.nurses} nursing (${t.nurseMl ? `~${v(t.nurseMl)}, ` : ''}${durText(t.nurseSec)})` : ''}</small></div>
      <div class="k-pump"><span class="stat-label">Pumped</span><span class="stat-value">{v(t.pumpedMl)}</span><small>{t.pumps} {t.pumps === 1 ? 'session' : 'sessions'}</small></div>
      <div class="k-diaper"><span class="stat-label">Diapers</span><span class="stat-value">{t.wet} wet · {t.dirty} dirty</span></div>
      <div class="k-activity"><span class="stat-label">Activities</span><span class="stat-value">{durText(t.activityMin * 60)}</span></div>
      {settings.show_sleep && <SleepTile t={t} />}
    </div>
  );
}

/** Sleep across the whole row: the total, then night and naps (a day's or an average day's). */
export function SleepTile({ t, avg = false }: { t: Pick<DayTotals, 'sleepMin' | 'nightMin' | 'napMin' | 'naps'>; avg?: boolean }) {
  const naps = avg ? t.naps.toFixed(1) : String(Math.round(t.naps));
  return (
    <div class="k-sleep stat-wide">
      <span class="stat-label">Sleep</span>
      <span class="stat-value">{t.sleepMin >= 1 ? durText(t.sleepMin * 60) : '—'}</span>
      <small>{t.sleepMin >= 1 ? `night ${durText(t.nightMin * 60)} · ${naps} ${naps === '1' ? 'nap' : 'naps'} ${durText(t.napMin * 60)}` : 'none logged'}</small>
    </div>
  );
}

// ── Day ─────────────────────────────────────────────────────────────────────
export function DayView({ day, events, bags, onOpen, onAddAt }: {
  day: DayKey; events: LogEvent[]; bags: StashBag[]; onOpen: (e: LogEvent) => void; onAddAt: (iso: string) => void;
}) {
  const { units, caregivers } = useApp();
  const placed = layoutDay(events, day, Date.now(), (ITEM_PX / HOUR_PX) * 60 + 1);
  const isToday = day === keyOfLocal(new Date());
  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const tl = useRef<HTMLDivElement>(null);

  // Bring the part of the day that matters into view: now, or the first
  // entry, or 6 a.m. The whole page scrolls (the date bar stays pinned at the
  // top), and only as far as needed: if it's already on screen, nothing moves.
  useEffect(() => {
    const scroller = document.getElementById('scroller');
    const el = tl.current;
    if (!scroller || !el) return;
    const target = isToday ? nowMin : placed[0]?.start ?? 360;
    const box = scroller.getBoundingClientRect();
    const barBottom = document.querySelector('.report-bar')?.getBoundingClientRect().bottom ?? box.top;
    const y = el.getBoundingClientRect().top + (target / 60) * HOUR_PX; // on screen now
    if (y > barBottom + 20 && y < box.bottom - 80) return;
    const visible = box.bottom - barBottom;
    scroller.scrollTop += y - barBottom - visible / 3;
  }, [day]);

  const roleOf = (id: number | null) => caregivers.find((c) => c.id === id)?.role;
  const addAt = (h: number) => {
    const [y, m, d] = day.split('-').map(Number);
    const t = new Date(y, m - 1, d, h, 0);
    if (t.getTime() <= Date.now()) onAddAt(t.toISOString());
  };

  return (
    <div class="tl-scroll">
    <div class="timeline" ref={tl} style={{ height: `${24 * HOUR_PX}px` }}>
      {Array.from({ length: 24 }, (_, h) => (
        <button type="button" key={h} class="tl-hour" style={{ top: `${h * HOUR_PX}px`, height: `${HOUR_PX}px` }}
          onClick={() => addAt(h)} aria-label={`Log something at ${hourLabel(h)}`}>
          <span>{hourLabel(h)}</span>
        </button>
      ))}
      {isToday && <div class="tl-now" style={{ top: `${(nowMin / 60) * HOUR_PX}px` }} aria-hidden="true" />}
      {placed.map((p) => {
        const top = (p.start / 60) * HOUR_PX;
        const height = p.block ? Math.max(((p.end - p.start) / 60) * HOUR_PX, ITEM_PX) : ITEM_PX;
        const role = roleOf(p.ev.caregiver_id);
        return (
          <button type="button" key={p.ev.client_id} class={`tl-item ${KIND[p.ev.kind].cls} ${p.block ? 'tl-block' : 'tl-mark'}`}
            style={{ top: `${top}px`, height: `${height}px`, '--lane': p.lane, '--lanes': p.lanes }} onClick={() => onOpen(p.ev)}>
            <Icon name={KIND[p.ev.kind].icon} />
            <span class="tl-text">
              <b>{p.lanes > 1 ? shortText(p.ev, units) : eventText(p.ev, units, bags)}</b>
              {p.lanes < 3 && <small>{clock(p.ev.started_at)}</small>}
            </span>
            {role && p.lanes === 1 && <Art name={avatarName(role)} class="avatar-xs" alt="" />}
          </button>
        );
      })}
    </div>
    </div>
  );
}

// ── Week ────────────────────────────────────────────────────────────────────
const STRIP_PX = 12; // per hour

export function WeekView({ days, events, totals, onDay, medCounts }: { days: DayKey[]; events: LogEvent[]; totals: Map<DayKey, DayTotals>; onDay: (d: DayKey) => void; medCounts?: Map<DayKey, number> }) {
  const { units, settings } = useApp();
  const shown = settings.show_sleep ? events : events.filter((e) => e.kind !== 'sleep');
  const today = keyOfLocal(new Date());
  const n = (ml: number) => Math.round(mlToVolume(ml, units.volume_unit));
  return (
    <div class="week">
      <div class="week-grid">
        <div class="week-hours" aria-hidden="true">
          <span class="week-head-spacer" />
          <div class="week-hour-col" style={{ height: `${24 * STRIP_PX}px` }}>
            {[0, 6, 12, 18].map((h) => <span key={h} style={{ top: `${h * STRIP_PX}px` }}>{shortHour(h)}</span>)}
          </div>
        </div>
        {days.map((d) => {
          const [, , dd] = d.split('-').map(Number);
          const wd = new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { weekday: 'narrow' });
          const placed = layoutDay(shown, d);
          const future = d > today;
          return (
            <button type="button" key={d} class={`week-col ${d === today ? 'is-today' : ''}`} onClick={() => onDay(d)} disabled={future}
              aria-label={new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}>
              <span class="week-head"><small>{wd}</small><b>{dd}</b></span>
              <span class="week-strip" style={{ height: `${24 * STRIP_PX}px` }}>
                {[6, 12, 18].map((h) => <i key={h} class="week-rule" style={{ top: `${h * STRIP_PX}px` }} />)}
                {placed.map((p) => (
                  <i key={p.ev.client_id} class={`week-mark ${KIND[p.ev.kind].cls} ${p.block ? 'is-block' : ''}`}
                    style={{ top: `${(p.start / 60) * STRIP_PX}px`, height: p.block ? `${Math.max(((p.end - p.start) / 60) * STRIP_PX, 3)}px` : '3px' }} />
                ))}
              </span>
            </button>
          );
        })}
      </div>
      <table class="week-totals">
        <tbody>
          <tr class="k-bottle"><th scope="row">Fed {units.volume_unit}</th>{days.map((d) => <td key={d}>{d > today ? '' : n(totals.get(d)?.fedMl ?? 0)}</td>)}</tr>
          <tr class="k-pump"><th scope="row">Pumped</th>{days.map((d) => <td key={d}>{d > today ? '' : n(totals.get(d)?.pumpedMl ?? 0)}</td>)}</tr>
          <tr class="k-diaper"><th scope="row">Wet</th>{days.map((d) => <td key={d}>{d > today ? '' : totals.get(d)?.wet ?? 0}</td>)}</tr>
          <tr class="k-diaper"><th scope="row">Dirty</th>{days.map((d) => <td key={d}>{d > today ? '' : totals.get(d)?.dirty ?? 0}</td>)}</tr>
          {settings.show_sleep && <tr class="k-sleep"><th scope="row">Sleep h</th>{days.map((d) => <td key={d}>{d > today ? '' : hrs(totals.get(d)?.sleepMin ?? 0)}</td>)}</tr>}
          {medCounts && (
            <tr class="k-health"><th scope="row">Medicines</th>{days.map((d) => <td key={d}>{d > today ? '' : medCounts.get(d) ?? 0}</td>)}</tr>
          )}
        </tbody>
      </table>
      <p class="month-key" aria-hidden="true">
        <span class="k-bottle"><i />Fed {units.volume_unit} (ticks)</span>
        <span class="k-pump"><i />Pumped {units.volume_unit} (blocks)</span>
        <span class="k-diaper"><i />Wet / <i class="ring" /> dirty (dots)</span>
        {settings.show_sleep && <span class="k-sleep"><i />Sleep (left rail)</span>}
        {medCounts && <span class="k-health"><i />Medicines given</span>}
      </p>
    </div>
  );
}

// ── Month ───────────────────────────────────────────────────────────────────
export function MonthView({ year, month, totals, onDay, stickers, medCounts }: { year: number; month: number; totals: Map<DayKey, DayTotals>; onDay: (d: DayKey) => void; stickers?: Map<DayKey, string[]>; medCounts?: Map<DayKey, number> }) {
  const { units, settings } = useApp();
  const sleepOn = settings.show_sleep;
  const today = keyOfLocal(new Date());
  const weeks = monthGrid(year, month);
  const n = (ml: number) => Math.round(mlToVolume(ml, units.volume_unit));
  const names = weeks[0].map((d) => new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { weekday: 'narrow' }));
  return (
    <div class="month">
      <div class="month-grid" role="grid">
        {names.map((w, i) => <span key={i} class="month-wd" role="columnheader">{w}</span>)}
        {weeks.flat().map((d) => {
          const inMonth = Number(d.slice(5, 7)) === month;
          const t = totals.get(d);
          const meds = medCounts?.get(d) ?? 0;
          const any = (t && (t.bottles + t.pumps + t.diapers + t.nurses > 0 || (sleepOn && t.sleepMin >= 1))) || meds > 0;
          const future = d > today;
          return (
            <button type="button" key={d} role="gridcell" class={`month-cell ${inMonth ? '' : 'is-out'} ${d === today ? 'is-today' : ''}`}
              disabled={future} onClick={() => onDay(d)}
              aria-label={`${new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { month: 'long', day: 'numeric' })}${any ? `: fed ${n(t?.fedMl ?? 0)} ${units.volume_unit}, pumped ${n(t?.pumpedMl ?? 0)}, ${t?.diapers ?? 0} diapers${sleepOn ? `, ${hrs(t?.sleepMin ?? 0)} hours asleep` : ''}` : ''}${meds ? `, ${meds} ${meds === 1 ? 'medicine' : 'medicines'} given` : ''}`}>
              <span class="month-day">{Number(d.slice(8))}</span>
              {stickers?.get(d)?.slice(0, 1).map((k) => <Art key={k} name={`stickers/${k}`} class="month-sticker" alt="" />)}
              {any && !future && (
                <span class="month-figs">
                  <span class="k-bottle">{n(t?.fedMl ?? 0)}</span>
                  <span class="k-pump">{n(t?.pumpedMl ?? 0)}</span>
                  <span class="k-diaper">{t?.diapers ?? 0}</span>
                  {sleepOn && (t?.sleepMin ?? 0) >= 1 && <span class="k-sleep">{hrs(t!.sleepMin)}h</span>}
                  {meds > 0 && <span class="k-health">{meds}</span>}
                </span>
              )}
            </button>
          );
        })}
      </div>
      <p class="month-key" aria-hidden="true">
        <span class="k-bottle"><i />Fed {units.volume_unit}</span>
        <span class="k-pump"><i />Pumped {units.volume_unit}</span>
        <span class="k-diaper"><i />Diapers</span>
        {sleepOn && <span class="k-sleep"><i />Sleep hours</span>}
        {medCounts && <span class="k-health"><i />Medicines given</span>}
      </p>
    </div>
  );
}

/** Hours to one decimal, whole when it's whole: 9.5, 14. */
const hrs = (min: number) => { const h = Math.round(min / 6) / 10; return Number.isInteger(h) ? String(h) : h.toFixed(1); };

