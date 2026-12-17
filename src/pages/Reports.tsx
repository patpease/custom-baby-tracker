import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { api } from '../api';
import { useApp } from '../App';
import { Art, Icon } from '../icons';
import { Seg } from '../components/Seg';
import { Sheet } from '../components/Sheet';
import { EntrySheet } from '../components/EntrySheet';
import { DayView, MonthView, SleepTile, TotalsTiles, WeekView } from '../components/Calendar';
import { TrendCharts } from '../components/TrendCharts';
import { RecapCard } from '../recap/RecapCard';
import { useMilestones } from '../components/Milestones';
import { MedicineDay, useHealth } from '../components/Health';
import { CareDay, useCare } from '../components/Care';
import { doseDay } from '../../shared/health.ts';
import { STICKERS } from '../../shared/stickers.ts';
import { KIND, logKinds } from '../kinds';
import { load, save } from '../storage';
import { formatVolume } from '../../shared/units.ts';
import { addDays, addMonths, averages, dailyTotals, keyOfLocal, monthGrid, rangeFor, weekOf, type DayKey } from '../../shared/calendar.ts';
import { rangeDays, type Range } from '../../shared/charts.ts';
import type { Kind, LogEvent, LogState } from '../../shared/log.ts';

type View = 'day' | 'week' | 'month' | 'charts';
const VIEW_KEY = 'ct.reports.view';
const RANGE_KEY = 'ct.reports.range';
const isView = (v: unknown): v is View => v === 'day' || v === 'week' || v === 'month' || v === 'charts';
const long = (k: DayKey, o: Intl.DateTimeFormatOptions) => new Date(`${k}T12:00:00`).toLocaleDateString(undefined, o);

/** Reports: the log as a calendar (day by hour, week, month) and as trend charts. */
/** Marks the sticky bar once it's pinned to the top, so it gets a backdrop under the status bar. */
function useStuck() {
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const scroller = document.getElementById('scroller');
    const el = bar.current;
    if (!scroller || !el) return;
    const check = () => el.classList.toggle('is-stuck', scroller.scrollTop > 0 && el.getBoundingClientRect().top <= parseFloat(getComputedStyle(el).top) + 0.5);
    check();
    scroller.addEventListener('scroll', check, { passive: true });
    return () => scroller.removeEventListener('scroll', check);
  }, []);
  return bar;
}

export function ReportsPage() {
  const bar = useStuck();
  const { log, units, settings, baby } = useApp();
  const [view, setView] = useState<View>(() => {
    const v = load(VIEW_KEY);
    return isView(v) ? v : 'day';
  });
  const today = keyOfLocal(new Date());
  const [day, setDay] = useState<DayKey>(today);
  const [chartRange, setChartRange] = useState<Range>(() => {
    const r = load(RANGE_KEY);
    return r === '7' || r === '30' || r === 'all' ? r : '7';
  });
  const [range, setRange] = useState<LogState | null>(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState<{ existing?: LogEvent; kind?: Kind; at?: string; pick?: boolean } | null>(null);

  const pickView = (v: View) => {
    setView(v);
    save(VIEW_KEY, v);
  };

  const [y, m] = day.split('-').map(Number);
  const days: DayKey[] =
    view === 'charts' ? rangeDays(chartRange, today, baby?.birth_date ?? null)
    : view === 'day' ? [day] : view === 'week' ? weekOf(day) : monthGrid(y, m).flat();
  const first = days[0];
  const last = days[days.length - 1];

  // Medicines for the same days: Day lists them by name; Week and Month show
  // how many were given each day (the list will change a lot over the years).
  const { data: health } = useHealth(rangeFor(first, last).from);
  const care = useCare();
  const medCounts = health?.medicines.length ? new Map(days.map((d) => [d, health.doses.filter((x) => !x.deleted && doseDay(x) === d).length])) : undefined;

  useEffect(() => {
    let stale = false;
    const r = rangeFor(first, last);
    api<LogState>(`/api/log?from=${encodeURIComponent(r.from)}&to=${encodeURIComponent(r.to)}`)
      .then((res) => {
        if (!stale) {
          setRange(res);
          setFailed(false);
        }
      })
      .catch(() => !stale && setFailed(true));
    return () => {
      stale = true;
    };
  }, [first, last, log.version]);

  // What the server sent for this range, with this phone's newest view of the
  // last few days (including changes not sent yet) laid over it.
  const events = useMemo(() => {
    const mine = new Map(log.log.events.map((e) => [e.client_id, e]));
    const merged = (range?.events ?? []).filter((e) => !mine.has(e.client_id));
    return [...merged, ...log.log.events].filter((e) => !e.deleted);
  }, [range, log.log]);
  const bags = range ? [...range.bags, ...log.log.bags] : log.log.bags;
  const totals = useMemo(() => dailyTotals(events, days), [events, first, last]);
  const { reached } = useMilestones();
  const stickerDays = useMemo(() => {
    const out = new Map<DayKey, string[]>();
    for (const st of STICKERS) {
      const r = reached.get(st.key);
      if (r?.achieved_on) out.set(r.achieved_on, [...(out.get(r.achieved_on) ?? []), st.key]);
    }
    return out;
  }, [reached]);

  const step = (n: number) => {
    const next = view === 'day' ? addDays(day, n) : view === 'week' ? addDays(day, 7 * n) : addMonths(day, n);
    setDay(next > today ? today : next);
  };
  const atEnd = view === 'day' ? day >= today : view === 'week' ? weekOf(day)[6] >= today : `${y}-${String(m).padStart(2, '0')}` >= today.slice(0, 7);

  const label =
    view === 'day' ? (day === today ? 'Today' : day === addDays(today, -1) ? 'Yesterday' : long(day, { weekday: 'long', month: 'long', day: 'numeric' }))
    : view === 'week' ? `${long(weekOf(day)[0], { month: 'short', day: 'numeric' })} – ${long(weekOf(day)[6], { month: 'short', day: 'numeric' })}`
    : long(day, { month: 'long', year: 'numeric' });

  // Week and month averages count full days only: today is still filling in.
  const inMonth = view === 'month' ? days.filter((d) => Number(d.slice(5, 7)) === m && d < today) : view === 'week' ? days.filter((d) => d < today) : [day];
  const hasToday = view !== 'day' && days.includes(today);
  const avg = averages(inMonth.map((d) => totals.get(d)!).filter(Boolean));
  const v = (ml: number) => formatVolume(ml, units.volume_unit);
  const nothing = range !== null && avg.days === 0;

  return (
    <main class="page">
      <header class="page-head">
        <h1>Reports</h1>
      </header>
      <RecapCard />
      {/* Stays at the top while the page scrolls, so the date is always in view. */}
      <div class="report-bar" ref={bar}>
      <Seg id="report-view" label="Show" value={view} wide
        options={[{ value: 'day', label: 'Day' }, { value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }, { value: 'charts', label: 'Charts' }]} onChange={pickView} />

      {view === 'charts' ? (
        <div class="chips range-chips" role="radiogroup" aria-label="Range">
          {([['7', '7 days'], ['30', '30 days'], ['all', baby?.birth_date ? 'Since birth' : 'All']] as const).map(([r, t]) => (
            <button type="button" key={r} role="radio" aria-checked={chartRange === r} class={`chip ${chartRange === r ? 'on' : ''}`}
              onClick={() => { setChartRange(r); save(RANGE_KEY, r); }}>{t}</button>
          ))}
        </div>
      ) : (
      <nav class="date-nav" aria-label="Choose dates">
        <button type="button" class="icon-btn" onClick={() => step(-1)} aria-label={`Previous ${view}`}><Icon name="actions/back" /></button>
        <span class="date-label">{label}</span>
        <button type="button" class="icon-btn" onClick={() => step(1)} disabled={atEnd} aria-label={`Next ${view}`}><Icon name="actions/chevron" /></button>
        {!atEnd && <button type="button" class="btn btn-sm" onClick={() => setDay(today)}>Today</button>}
      </nav>
      )}
      </div>

      {failed && !range ? (
        <section class="empty card">
          <Art name="illustrations/spilled-milk" class="scene" alt="Spilled milk" />
          <h2>Couldn’t load these days</h2>
          <p class="muted">Check the signal and try again.</p>
        </section>
      ) : view === 'charts' ? (
        range ? <TrendCharts events={events} days={days} /> : <p class="loading">Loading…</p>
      ) : view === 'day' ? (
        <>
          <section class="card"><TotalsTiles t={totals.get(day) ?? avg} label="Totals for the day" /></section>
          {health && <MedicineDay day={day} data={health} />}
          {care.data && <CareDay day={day} data={care.data} />}
          {nothing && <p class="muted small center">Nothing logged on this day. Tap an hour to add something you forgot.</p>}
          <section class="card tl-card">
            <DayView day={day} events={events} bags={bags} onOpen={(e) => setOpen({ existing: e })} onAddAt={(at) => setOpen({ at, pick: true })} />
          </section>
        </>
      ) : view === 'week' ? (
        <>
          <section class="card"><WeekView days={days} events={events} totals={totals} medCounts={medCounts} onDay={(d) => { setDay(d); pickView('day'); }} /></section>
          <Averages avg={avg} v={v} nursing={settings.show_nursing} sleep={settings.show_sleep} hasToday={hasToday} />
        </>
      ) : (
        <>
          <section class="card"><MonthView year={y} month={m} totals={totals} stickers={stickerDays} medCounts={medCounts} onDay={(d) => { setDay(d); pickView('day'); }} /></section>
          <Averages avg={avg} v={v} nursing={settings.show_nursing} sleep={settings.show_sleep} hasToday={hasToday} />
        </>
      )}

      {open?.pick && (
        <Sheet title={`Log at ${new Date(open.at!).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`} onClose={() => setOpen(null)}>
          <div class="log-buttons">
            {logKinds(settings).map((k) => (
              <button type="button" key={k} class={`log-btn ${KIND[k].cls}`} onClick={() => setOpen({ kind: k, at: open.at })}>
                <Icon name={KIND[k].icon} /><span>{KIND[k].label}</span>
              </button>
            ))}
          </div>
        </Sheet>
      )}
      {open && !open.pick && (open.existing || open.kind) && (
        <EntrySheet key={open.existing?.client_id ?? `${open.kind}-${open.at}`} kind={open.existing?.kind ?? open.kind!} existing={open.existing} at={open.at} onClose={() => setOpen(null)} />
      )}
    </main>
  );
}

function Averages({ avg, v, nursing, sleep, hasToday }: { avg: ReturnType<typeof averages>; v: (ml: number) => string; nursing: boolean; sleep: boolean; hasToday: boolean }) {
  if (!avg.days) return <p class="muted small center">{hasToday ? 'Averages count full days, so today joins them tomorrow.' : 'Nothing logged in these days yet.'}</p>;
  return (
    <section class="card">
      <h2>Average day <small class="muted">over {avg.days} full {avg.days === 1 ? 'day' : 'days'}{hasToday ? ', not today' : ''}</small></h2>
      <div class="stats">
        <div class="k-bottle"><span class="stat-label">Fed</span><span class="stat-value">{v(avg.fedMl)}</span><small>{avg.bottles.toFixed(1)} bottles{nursing && avg.nurses ? ` · ${avg.nurses.toFixed(1)} nursing${avg.nurseMl ? ` (~${v(avg.nurseMl)})` : ''}` : ''}</small></div>
        <div class="k-pump"><span class="stat-label">Pumped</span><span class="stat-value">{v(avg.pumpedMl)}</span><small>{avg.pumps.toFixed(1)} sessions</small></div>
        <div class="k-diaper"><span class="stat-label">Diapers</span><span class="stat-value">{avg.wet.toFixed(1)} wet · {avg.dirty.toFixed(1)} dirty</span></div>
        <div class="k-activity"><span class="stat-label">Activities</span><span class="stat-value">{Math.round(avg.activityMin)} m</span></div>
        {sleep && <SleepTile t={avg} avg />}
      </div>
    </section>
  );
}
