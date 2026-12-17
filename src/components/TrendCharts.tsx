// Reports → Charts: trends over 7 days, 30 days or since birth. Each chart is
// one measure in one kind's colour, with a one-line takeaway and a table view.
import { useApp } from '../App';
import { BarChart, ChartCard, DotChart, type LegendItem } from './Charts';
import { GrowthChart, useGrowth } from './Growth';
import { durText } from '../dates';
import { formatVolume, mlToVolume, trim } from '../../shared/units.ts';
import { meanOver, pumpSessions, series, sideSplit, windows } from '../../shared/charts.ts';
import { keyOfLocal, type DayKey } from '../../shared/calendar.ts';
import { daysMet } from '../../shared/target.ts';
import { useTarget } from './Target';
import type { LogEvent } from '../../shared/log.ts';

const hourText = (h: number) => (h % 24 === 0 ? '12 AM' : h < 12 ? `${h} AM` : h === 12 ? '12 PM' : `${h - 12} PM`);

export function TrendCharts({ events, days }: { events: LogEvent[]; days: DayKey[] }) {
  const { units, settings } = useApp();
  const { growth } = useGrowth();
  const u = units.volume_unit;
  const v = (ml: number) => formatVolume(ml, u);
  const num = (ml: number) => Number(trim(mlToVolume(ml, u), u === 'oz' ? 1 : 0));
  const pts = series(events, days);
  const label = (d: DayKey, i: number) =>
    days.length <= 7 ? new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { weekday: 'narrow' }) : String(Number(d.slice(8)) === 1 || i === 0 ? `${Number(d.slice(5, 7))}/${Number(d.slice(8))}` : Number(d.slice(8)));
  // Today's bar is shown but marked "so far"; averages count full days only.
  const today = keyOfLocal(new Date());
  const long = (d: DayKey) => new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }) + (d === today ? ' (so far)' : '');
  const over = (n: number) => `over ${n} full ${n === 1 ? 'day' : 'days'}`;
  /** What to say when there's no average yet: nothing at all, or only today so far. */
  const none = (has: (p: (typeof pts)[number]) => boolean, nothing: string) => (pts.some(has) ? 'Averages count full days, so today joins them tomorrow.' : nothing);

  const fed = meanOver(pts, (t) => t.fedMl, (t) => t.bottles > 0 || t.nurseMl > 0, today);
  // Breast-milk bottles solid, formula dotted, nursing estimates textured, with the daily target as a line.
  const target = useTarget();
  const met = target ? daysMet(pts.map((p) => ({ day: p.day, fedMl: p.t.fedMl })), target.ml, today) : null;
  const anyEst = pts.some((p) => p.t.nurseMl > 0);
  const anyFormula = pts.some((p) => p.t.formulaMl > 0);
  const pumped = meanOver(pts, (t) => t.pumpedMl, (t) => t.pumps > 0, today);
  const nursed = meanOver(pts, (t) => t.nurseSec, (t) => t.nurses > 0, today);
  const diapers = meanOver(pts, (t) => t.diapers, (t) => t.diapers > 0, today);
  // Wet and dirty averages over the same full days; a diaper with both counts in each.
  const wet = meanOver(pts, (t) => t.wet, (t) => t.diapers > 0, today);
  const dirty = meanOver(pts, (t) => t.dirty, (t) => t.diapers > 0, today);
  const slept = meanOver(pts, (t) => t.sleepMin, (t) => t.sleepMin >= 1, today);
  const h1 = (min: number) => Math.round(min / 6) / 10;
  const sessions = pumpSessions(events, days);
  const win = windows(sessions);
  const split = sideSplit(sessions);
  const perSession = sessions.length ? sessions.reduce((a, s) => a + s.ml, 0) / sessions.length : 0;

  return (
    <>
      <ChartCard title="Fed per day"
        sub={fed.days ? <>Average <b>{v(fed.mean)}</b> a day {over(fed.days)}{met && met.of ? <>; target met on <b>{met.met} of {met.of}</b></> : ''}</> : none((p) => p.t.bottles > 0 || p.t.nurseMl > 0, 'No bottles in these days.')}
        table={{
          head: ['Day', `Fed (${u})`, 'Bottles', ...(anyFormula ? [`Formula (${u})`] : []), ...(anyEst ? [`Nursing est. (${u})`] : []), ...(target ? ['Target met'] : [])],
          rows: pts.map((p) => [long(p.day), num(p.t.fedMl), p.t.bottles, ...(anyFormula ? [p.t.formulaMl ? num(p.t.formulaMl) : '–'] : []), ...(anyEst ? [p.t.nurseMl ? num(p.t.nurseMl) : '–'] : []),
            ...(target ? [p.day === today ? 'so far' : p.t.fedMl >= target.ml - 0.5 ? 'Yes' : p.t.fedMl > 0 ? 'No' : '–'] : [])]),
        }}>
        <BarChart kind="k-bottle" legend={anyEst || anyFormula
          ? [[anyFormula ? 'Breast milk' : 'Bottles', 'solid'], ...(anyFormula ? [['Formula', 'dots'] as LegendItem] : []), ...(anyEst ? [['Nursing (est.)', 'tex'] as LegendItem] : [])] : undefined}
          bars={pts.map((p, i) => ({ key: p.day, label: label(p.day, i), value: num(p.t.fedMl - p.t.nurseMl - p.t.formulaMl),
            value3: p.t.formulaMl ? num(p.t.formulaMl) : undefined, value2: p.t.nurseMl ? num(p.t.nurseMl) : undefined,
            tip: `${long(p.day)} · ${v(p.t.fedMl)} · ${p.t.bottles} ${p.t.bottles === 1 ? 'bottle' : 'bottles'}${p.t.formulaMl ? ` (${v(p.t.formulaMl)} formula)` : ''}${p.t.nurseMl ? ` + ~${v(p.t.nurseMl)} nursing` : ''}` }))}
          avg={fed.days ? num(fed.mean) : undefined} avgLabel={`avg ${v(fed.mean)}`}
          target={target ? num(target.ml) : undefined} targetLabel={target ? `target ${v(target.ml)}` : undefined} />
      </ChartCard>

      {settings.show_nursing && (
        <ChartCard title="Nursing per day" sub={nursed.days ? <>Average <b>{durText(nursed.mean)}</b> a day {over(nursed.days)}</> : none((p) => p.t.nurses > 0, 'No nursing in these days.')}
          table={{ head: ['Day', 'Minutes', 'Feeds'], rows: pts.map((p) => [long(p.day), Math.round(p.t.nurseSec / 60), p.t.nurses]) }}>
          <BarChart kind="k-nurse" bars={pts.map((p, i) => ({ key: p.day, label: label(p.day, i), value: Math.round(p.t.nurseSec / 60), tip: `${long(p.day)} · ${durText(p.t.nurseSec)} · ${p.t.nurses} feeds` }))}
            avg={nursed.days ? Math.round(nursed.mean / 60) : undefined} avgLabel={`avg ${durText(nursed.mean)}`} />
        </ChartCard>
      )}

      <ChartCard title="Pumped per day" sub={pumped.days ? <>Average <b>{v(pumped.mean)}</b> a day {over(pumped.days)}, <b>{v(perSession)}</b> a session</> : none((p) => p.t.pumps > 0, 'No pumping in these days.')}
        table={{ head: ['Day', `Pumped (${u})`, 'Sessions'], rows: pts.map((p) => [long(p.day), num(p.t.pumpedMl), p.t.pumps]) }}>
        <BarChart kind="k-pump" bars={pts.map((p, i) => ({ key: p.day, label: label(p.day, i), value: num(p.t.pumpedMl), tip: `${long(p.day)} · ${v(p.t.pumpedMl)} · ${p.t.pumps} ${p.t.pumps === 1 ? 'session' : 'sessions'}` }))}
          avg={pumped.days ? num(pumped.mean) : undefined} avgLabel={`avg ${v(pumped.mean)}`} />
        {split.sessions > 0 && (
          <div class="split" aria-label="Left and right">
            <div class="split-bar k-pump" role="img" aria-label={`Left ${Math.round(split.leftShare * 100)} percent, right ${Math.round((1 - split.leftShare) * 100)} percent`}>
              <i style={{ width: `${split.leftShare * 100}%` }} /><i class="tex" style={{ width: `${(1 - split.leftShare) * 100}%` }} />
            </div>
            <p class="split-text">
              <span><b>Left</b> {v(split.left)} a session ({Math.round(split.leftShare * 100)}%)</span>
              <span><b>Right</b> {v(split.right)} ({Math.round((1 - split.leftShare) * 100)}%)</span>
            </p>
          </div>
        )}
      </ChartCard>

      <ChartCard title="Pumping by time of day"
        sub={win.best ? <>Most per session <b>{hourText(win.best.from)}–{hourText(win.best.to)}</b>: {v(win.best.mean)} on average over {win.best.count} sessions</> : sessions.length ? 'A few more sessions will show which times give the most.' : 'No pumping in these days.'}
        table={{ head: ['Time', 'Sessions', `Average (${u})`], rows: win.windows.map((w) => [`${hourText(w.from)}–${hourText(w.to)}`, w.count, w.count ? num(w.mean) : '–']) }}>
        <DotChart kind="k-pump" xMax={24} xTicks={[0, 6, 12, 18, 24]} fmtX={(h) => ({ 0: '12a', 6: '6a', 12: '12p', 18: '6p', 24: '12a' } as Record<number, string>)[h]}
          fmtTick={(x) => trim(x, 1)} band={win.best ? { from: win.best.from, to: win.best.to, label: 'best' } : null}
          dots={sessions.map((s) => ({ x: s.minute / 60, y: num(s.ml), tip: `${long(new Date(Date.parse(s.at)).toISOString().slice(0, 10))} · ${new Date(s.at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })} · ${v(s.ml)}` }))} />
      </ChartCard>

      <ChartCard title="Diapers per day" sub={diapers.days ? <>Average <b>{trim(diapers.mean, 1)}</b> a day: <b>{trim(wet.mean, 1)}</b> wet, <b>{trim(dirty.mean, 1)}</b> dirty, {over(diapers.days)}</> : none((p) => p.t.diapers > 0, 'No diapers in these days.')}
        table={{ head: ['Day', 'Diapers', 'Wet', 'Dirty'], rows: pts.map((p) => [long(p.day), p.t.diapers, p.t.wet, p.t.dirty]) }}>
        <BarChart kind="k-diaper" legend={[['Wet only', 'solid'], ['Dirty (or both)', 'tex']]} fmtTick={(x) => String(Math.round(x))}
          bars={pts.map((p, i) => ({ key: p.day, label: label(p.day, i), value: p.t.diapers - p.t.dirty, value2: p.t.dirty, tip: `${long(p.day)} · ${p.t.diapers} diapers · ${p.t.wet} wet · ${p.t.dirty} dirty` }))}
          avg={diapers.days ? diapers.mean : undefined} avgLabel={`avg ${trim(diapers.mean, 1)}`} />
      </ChartCard>

      {settings.show_sleep && (
      <ChartCard title="Sleep per day" sub={slept.days ? <>Average <b>{durText(slept.mean * 60)}</b> a day {over(slept.days)}</> : none((p) => p.t.sleepMin >= 1, 'No sleep logged in these days.')}
        table={{ head: ['Day', 'Hours', 'Night', 'Naps', 'Nap hours'], rows: pts.map((p) => [long(p.day), h1(p.t.sleepMin), h1(p.t.nightMin), p.t.naps, h1(p.t.napMin)]) }}>
        <BarChart kind="k-sleep" legend={[['Night', 'solid'], ['Naps', 'tex']]} fmtTick={(x) => `${trim(x, 1)}h`}
          bars={pts.map((p, i) => ({ key: p.day, label: label(p.day, i), value: h1(p.t.nightMin), value2: h1(p.t.napMin), tip: `${long(p.day)} · ${durText(p.t.sleepMin * 60)} · night ${durText(p.t.nightMin * 60)} · ${p.t.naps} ${p.t.naps === 1 ? 'nap' : 'naps'}` }))}
          avg={slept.days ? h1(slept.mean) : undefined} avgLabel={`avg ${durText(slept.mean * 60)}`} />
      </ChartCard>
      )}

      {growth && <GrowthChart growth={growth} compact />}
    </>
  );
}
