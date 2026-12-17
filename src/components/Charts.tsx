// Charts for Reports and the Baby page, drawn as plain SVG in the kind
// colours. Following the dataviz rules: thin marks with 4 px rounded ends on
// the baseline and a 2 px gap, recessive grid, numbers in text colours (never
// the series colour), tap a mark for its value, and a table view for every
// chart so nothing depends on colour alone.
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { niceScale } from '../../shared/charts.ts';

/** The drawing width, following the card. */
function useWidth(fallback = 320) {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(fallback);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    setW(el.clientWidth || fallback);
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => setW(el.clientWidth || fallback));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

/** A chart card: title, one-line takeaway, the chart, and a table view behind a button. */
export function ChartCard({ title, sub, table, children }: { title: string; sub?: ComponentChildren; table: { head: string[]; rows: (string | number)[][] }; children: ComponentChildren }) {
  const [showTable, setShowTable] = useState(false);
  return (
    <section class="card chart-card">
      <div class="chart-head">
        <h2>{title}</h2>
        <button type="button" class="btn btn-sm" onClick={() => setShowTable(!showTable)} aria-pressed={showTable}>{showTable ? 'Chart' : 'Table'}</button>
      </div>
      {sub && <p class="chart-sub">{sub}</p>}
      {showTable ? (
        <div class="chart-table-wrap">
          <table class="chart-table">
            <thead><tr>{table.head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
            <tbody>{table.rows.map((r, i) => <tr key={i}>{r.map((c, j) => (j === 0 ? <th key={j} scope="row">{c}</th> : <td key={j}>{c}</td>))}</tr>)}</tbody>
          </table>
        </div>
      ) : children}
    </section>
  );
}

const PAD = { l: 34, r: 8, t: 10, b: 22 };

interface Bar { key: string; label: string; value: number; value2?: number; value3?: number; tip: string }
type Fill = 'solid' | 'dots' | 'tex';
export type LegendItem = [string, Fill];

/**
 * Daily bars in one kind's colour. `value2` stacks on top with the texture
 * fill (e.g. dirty diapers over wet); `value3` sits between them, dotted
 * (formula). `avg` draws a labelled dashed line.
 */
export function BarChart({ bars, kind, height = 170, avg, avgLabel, target, targetLabel, fmtTick = (v: number) => String(v), legend }: {
  bars: Bar[]; kind: string; height?: number; avg?: number; avgLabel?: string;
  /** A goal line (the daily feeding target), drawn solid and labelled on the left so it never reads as the average. */
  target?: number; targetLabel?: string;
  fmtTick?: (v: number) => string; legend?: LegendItem[];
}) {
  const [ref, w] = useWidth();
  const [sel, setSel] = useState<number | null>(null);
  const max = Math.max(avg ?? 0, target ?? 0, ...bars.map((b) => b.value + (b.value2 ?? 0) + (b.value3 ?? 0)));
  const { top, step } = niceScale(max);
  const iw = w - PAD.l - PAD.r;
  const ih = height - PAD.t - PAD.b;
  const slot = iw / Math.max(1, bars.length);
  const bw = Math.max(2, Math.min(28, slot - 2)); // 2 px surface gap between bars
  const y = (v: number) => PAD.t + ih - (v / top) * ih;
  const base = y(0);
  const pid = `tex-${kind}-${bars.length}`;
  const every = bars.length <= 7 ? 1 : bars.length <= 31 ? 5 : Math.ceil(bars.length / 6);
  /** A bar segment from `yBottom` up to `yTop`, its top corners rounded 4 px. */
  const seg = (x: number, yTop: number, yBottom: number, round = true) => {
    if (yBottom - yTop < 0.5) return '';
    const r = round ? Math.min(4, bw / 2, yBottom - yTop) : 0;
    return `M${x} ${yBottom} V${yTop + r} Q${x} ${yTop} ${x + r} ${yTop} H${x + bw - r} Q${x + bw} ${yTop} ${x + bw} ${yTop + r} V${yBottom} Z`;
  };

  return (
    <div class={`chart ${kind}`} ref={ref} onClick={(e) => (e.target as Element).tagName === 'svg' && setSel(null)}>
      <svg width={w} height={height} role="img" aria-label={bars.map((b) => b.tip).join('; ')}>
        <defs>
          <pattern id={pid} patternUnits="userSpaceOnUse" width="6" height="6" patternTransform="rotate(45)">
            <rect width="6" height="6" class="tex-bg" />
            <line x1="0" y1="0" x2="0" y2="6" class="tex-line" />
          </pattern>
          <pattern id={`${pid}-dots`} patternUnits="userSpaceOnUse" width="5" height="5">
            <rect width="5" height="5" class="tex-bg" />
            <circle cx="2.5" cy="2.5" r="1.4" class="tex-dot" />
          </pattern>
        </defs>
        {Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step).map((v) => (
          <g key={v}>
            <line x1={PAD.l} x2={w - PAD.r} y1={y(v)} y2={y(v)} class={v === 0 ? 'axis' : 'grid'} />
            <text x={PAD.l - 6} y={y(v) + 4} class="tick" text-anchor="end">{fmtTick(v)}</text>
          </g>
        ))}
        {bars.map((b, i) => {
          const x = PAD.l + i * slot + (slot - bw) / 2;
          // Bottom to top: solid, dotted, textured. Each segment above another
          // starts 2 px higher (the surface gap); only the top one is rounded.
          const parts = ([[b.value, 'solid'], [b.value3 ?? 0, 'dots'], [b.value2 ?? 0, 'tex']] as [number, Fill][]).filter(([v]) => v > 0);
          let sum = 0;
          return (
            <g key={b.key}>
              {parts.map(([v, fill], k) => {
                const bottom = k === 0 ? base : y(sum) - 2;
                sum += v;
                return <path key={fill} d={seg(x, y(sum), bottom, k === parts.length - 1)}
                  {...(fill === 'solid' ? { class: 'bar' } : { class: 'bar-tex', fill: `url(#${fill === 'dots' ? `${pid}-dots` : pid})` })} />;
              })}
              {sel === i && <rect x={x - 2} y={PAD.t} width={bw + 4} height={ih} class="sel" />}
              <rect x={PAD.l + i * slot} y={PAD.t} width={slot} height={ih + PAD.b} class="hit" onClick={() => setSel(sel === i ? null : i)} />
              {(i % every === 0 || i === bars.length - 1) && (bars.length <= 7 || i === bars.length - 1 || bars.length - 1 - i >= every / 2) && (
                <text x={x + bw / 2} y={height - 6} class="tick" text-anchor="middle">{b.label}</text>
              )}
            </g>
          );
        })}
        {target !== undefined && target > 0 && (
          <g>
            <line x1={PAD.l} x2={w - PAD.r} y1={y(target)} y2={y(target)} class="target" />
            <text x={PAD.l + 4} y={y(target) - 5} class="avg-label" text-anchor="start">{targetLabel}</text>
          </g>
        )}
        {avg !== undefined && avg > 0 && (
          <g>
            <line x1={PAD.l} x2={w - PAD.r} y1={y(avg)} y2={y(avg)} class="avg" />
            <text x={w - PAD.r} y={y(avg) - 5} class="avg-label" text-anchor="end">{avgLabel}</text>
          </g>
        )}
      </svg>
      {sel !== null && bars[sel] && (
        <div class="tip" style={{ left: `${Math.min(w - 150, Math.max(0, PAD.l + sel * slot + slot / 2 - 75))}px` }} role="status">{bars[sel].tip}</div>
      )}
      {legend && (
        <p class="chart-legend">
          {legend.map(([label, fill]) => <span key={label}><i class={`sw-${fill}`} />{label}</span>)}
        </p>
      )}
    </div>
  );
}

interface Dot { x: number; y: number; tip: string }

/** Dots on a fixed x range (e.g. hour of day 0–24), with an optional band to highlight. */
export function DotChart({ dots, kind, xMax, xTicks, fmtX, fmtTick, height = 180, band }: {
  dots: Dot[]; kind: string; xMax: number; xTicks: number[]; fmtX: (x: number) => string; fmtTick: (v: number) => string; height?: number;
  band?: { from: number; to: number; label: string } | null;
}) {
  const [ref, w] = useWidth();
  const [sel, setSel] = useState<number | null>(null);
  const { top, step } = niceScale(Math.max(...dots.map((d) => d.y), 0));
  const iw = w - PAD.l - PAD.r;
  const ih = height - PAD.t - PAD.b;
  const x = (v: number) => PAD.l + (v / xMax) * iw;
  const y = (v: number) => PAD.t + ih - (v / top) * ih;
  return (
    <div class={`chart ${kind}`} ref={ref}>
      <svg width={w} height={height} role="img" aria-label={dots.map((d) => d.tip).join('; ')}>
        {band && <rect x={x(band.from)} y={PAD.t} width={x(band.to) - x(band.from)} height={ih} class="band" />}
        {band && <text x={(x(band.from) + x(band.to)) / 2} y={PAD.t + 12} class="band-label" text-anchor="middle">{band.label}</text>}
        {Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step).map((v) => (
          <g key={v}>
            <line x1={PAD.l} x2={w - PAD.r} y1={y(v)} y2={y(v)} class={v === 0 ? 'axis' : 'grid'} />
            <text x={PAD.l - 6} y={y(v) + 4} class="tick" text-anchor="end">{fmtTick(v)}</text>
          </g>
        ))}
        {xTicks.map((t) => <text key={t} x={x(t)} y={height - 6} class="tick" text-anchor={t === 0 ? 'start' : t === xMax ? 'end' : 'middle'}>{fmtX(t)}</text>)}
        {dots.map((d, i) => (
          <g key={i}>
            <circle cx={x(d.x)} cy={y(d.y)} r={sel === i ? 6.5 : 4.5} class="dot" />
            <circle cx={x(d.x)} cy={y(d.y)} r={14} class="hit" onClick={() => setSel(sel === i ? null : i)} />
          </g>
        ))}
      </svg>
      {sel !== null && dots[sel] && (
        <div class="tip" style={{ left: `${Math.min(w - 150, Math.max(0, x(dots[sel].x) - 75))}px` }} role="status">{dots[sel].tip}</div>
      )}
    </div>
  );
}

interface Curve { label: string; points: { x: number; y: number }[]; main?: boolean }
/** A measured point; `hollow` points are a second group (e.g. measured at home), drawn as rings with their own line. */
export interface CurveDot extends Dot { hollow?: boolean }
export interface XTicks { at: number[]; fmt: (x: number) => string }

/** Narrowest view a pinch can reach, in x units (days on the growth chart). */
const MIN_SPAN = 7;
let clipSeq = 0;

/** A curve's value at x, along the straight segments it's drawn with. */
function curveAt(pts: { x: number; y: number }[], at: number): number | null {
  if (!pts.length || at < pts[0].x || at > pts[pts.length - 1].x) return null;
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i - 1], q = pts[i];
    if (at <= q.x) return q.x === p.x ? q.y : p.y + ((at - p.x) / (q.x - p.x)) * (q.y - p.y);
  }
  return pts[pts.length - 1].y;
}

/** Decimal places a tick step needs (0.25 → 2). */
const decimalsOf = (step: number) => (String(+step.toFixed(6)).split('.')[1] ?? '').length;

/**
 * Reference curves (recessive, labelled where they leave the right edge) with
 * the points on top. Pinch to zoom the x axis; zoomed in, drag
 * sideways to move, double-tap or Reset to see it all. Zoomed, the y axis fits
 * the points in view so close ones spread apart.
 */
export function CurveChart({ curves, points, xMax, ticksFor, fmtTick, height = 220 }: {
  curves: Curve[]; points: CurveDot[]; xMax: number; ticksFor: (a: number, b: number) => XTicks;
  fmtTick: (v: number, decimals: number) => string; height?: number;
}) {
  const [ref, w] = useWidth();
  const svgRef = useRef<SVGSVGElement>(null);
  const [sel, setSel] = useState<number | null>(null);
  const [win, setWin] = useState<[number, number] | null>(null);
  const [clipId] = useState(() => `curve-clip-${++clipSeq}`);
  const padR = 34; // room for the curve labels
  const iw = w - PAD.l - padR;
  const ih = height - PAD.t - PAD.b;
  // The window in view, kept inside [0, xMax] (xMax changes with the measurement).
  let [a, b] = win ?? [0, xMax];
  if (b - a >= xMax) [a, b] = [0, xMax];
  else if (b > xMax) [a, b] = [xMax - (b - a), xMax];
  const zoomed = a > 0 || b < xMax;
  const inView = (v: number) => v >= a - 1e-9 && v <= b + 1e-9;

  // y: the whole chart fits curves and points; zoomed, it fits the points in view.
  const fullYs = [...curves.flatMap((c) => c.points.map((p) => p.y)), ...points.map((p) => p.y)];
  const fullLo = Math.min(...fullYs);
  const fullHi = Math.max(...fullYs);
  let lo = fullLo, hi = fullHi;
  if (zoomed) {
    const seen = points.filter((p) => inView(p.x)).map((p) => p.y);
    const ys = seen.length ? seen : curves.flatMap((c) => [a, b].map((v) => curveAt(c.points, v)).filter((v): v is number => v !== null));
    if (ys.length) {
      lo = Math.min(...ys);
      hi = Math.max(...ys);
      const pad = Math.max((hi - lo) * 0.2, (fullHi - fullLo) * 0.04);
      lo -= pad;
      hi += pad;
    }
  }
  const s = niceScale(hi - lo, 4);
  const yMin = Math.floor(lo / s.step) * s.step;
  const yMax = Math.ceil(hi / s.step) * s.step;
  const dec = decimalsOf(s.step);
  const x = (v: number) => PAD.l + ((v - a) / (b - a)) * iw;
  const y = (v: number) => PAD.t + ih - ((v - yMin) / (yMax - yMin || 1)) * ih;
  const path = (pts: { x: number; y: number }[]) => pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.x).toFixed(1)} ${y(p.y).toFixed(1)}`).join(' ');
  const ticks: number[] = [];
  for (let v = yMin; v <= yMax + 1e-9; v += s.step) ticks.push(v);
  const xt = ticksFor(a, b);
  const groups = [points.filter((p) => !p.hollow), points.filter((p) => p.hollow)];

  // Touch: pinch zooms around the fingers, one finger pans sideways while
  // zoomed (up and down still scrolls the page), double-tap resets. Listeners
  // are added by hand so they can call preventDefault.
  const geo = useRef({ a, b, iw, xMax, zoomed });
  geo.current = { a, b, iw, xMax, zoomed };
  useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const setView = (na: number, nb: number) => {
      const max = geo.current.xMax;
      const span = Math.min(max, Math.max(MIN_SPAN, nb - na));
      if (span >= max - 0.5) return setWin(null);
      const start = Math.min(max - span, Math.max(0, na));
      setWin([start, start + span]);
    };
    const left = () => el.getBoundingClientRect().left;
    const dist = (t: TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY) || 1;
    const midX = (t: TouchList) => (t[0].clientX + t[1].clientX) / 2 - left();
    let pinch: { d0: number; span0: number; at: number } | null = null;
    let pan: { x0: number; y0: number; a0: number; b0: number; dir: 'x' | 'y' | null } | null = null;
    let lastTap = 0;
    let wasPinch = false;
    const start = (e: TouchEvent) => {
      const g = geo.current;
      if (e.touches.length === 2) {
        e.preventDefault();
        const f = (midX(e.touches) - PAD.l) / g.iw;
        pinch = { d0: dist(e.touches), span0: g.b - g.a, at: g.a + f * (g.b - g.a) };
        pan = null;
        wasPinch = true;
      } else if (e.touches.length === 1) {
        wasPinch = false;
        pan = { x0: e.touches[0].clientX, y0: e.touches[0].clientY, a0: g.a, b0: g.b, dir: null };
      }
    };
    const move = (e: TouchEvent) => {
      const g = geo.current;
      if (pinch && e.touches.length === 2) {
        e.preventDefault();
        const span = pinch.span0 * (pinch.d0 / dist(e.touches));
        const f = (midX(e.touches) - PAD.l) / g.iw;
        const s2 = Math.min(g.xMax, Math.max(MIN_SPAN, span));
        setView(pinch.at - f * s2, pinch.at - f * s2 + s2);
      } else if (pan && e.touches.length === 1) {
        const dx = e.touches[0].clientX - pan.x0;
        const dy = e.touches[0].clientY - pan.y0;
        if (!pan.dir) {
          if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
          pan.dir = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
        }
        if (pan.dir !== 'x' || !g.zoomed) return;
        e.preventDefault();
        const shift = (-dx / g.iw) * (pan.b0 - pan.a0);
        setView(pan.a0 + shift, pan.b0 + shift);
      }
    };
    const end = (e: TouchEvent) => {
      if (e.touches.length < 2) pinch = null;
      if (e.touches.length) return;
      const tapped = pan && !pan.dir && !wasPinch;
      pan = null;
      if (!tapped) {
        lastTap = 0;
        return;
      }
      const now = Date.now();
      if (now - lastTap < 320 && geo.current.zoomed) {
        lastTap = 0;
        setWin(null);
      } else lastTap = now;
    };
    // iOS Safari's own pinch-to-zoom of the page.
    const gesture = (e: Event) => e.preventDefault();
    el.addEventListener('touchstart', start, { passive: false });
    el.addEventListener('touchmove', move, { passive: false });
    el.addEventListener('touchend', end);
    el.addEventListener('touchcancel', end);
    el.addEventListener('gesturestart', gesture);
    el.addEventListener('gesturechange', gesture);
    return () => {
      el.removeEventListener('touchstart', start);
      el.removeEventListener('touchmove', move);
      el.removeEventListener('touchend', end);
      el.removeEventListener('touchcancel', end);
      el.removeEventListener('gesturestart', gesture);
      el.removeEventListener('gesturechange', gesture);
    };
  }, []);

  const selected = sel !== null && points[sel] && inView(points[sel].x) ? points[sel] : null;
  return (
    <div class="chart k-growth curve-chart" ref={ref}>
      <svg ref={svgRef} width={w} height={height} role="img" aria-label={points.map((p) => p.tip).join('; ') || 'No measurements yet'}>
        <defs><clipPath id={clipId}><rect x={PAD.l} y={PAD.t - 8} width={iw} height={ih + 16} /></clipPath></defs>
        {ticks.map((v) => (
          <g key={v}>
            <line x1={PAD.l} x2={w - padR} y1={y(v)} y2={y(v)} class="grid" />
            <text x={PAD.l - 6} y={y(v) + 4} class="tick" text-anchor="end">{fmtTick(v, dec)}</text>
          </g>
        ))}
        {xt.at.map((t) => {
          const px = x(t);
          return <text key={t} x={px} y={height - 6} class="tick" text-anchor={px < PAD.l + 12 ? 'start' : px > w - padR - 12 ? 'end' : 'middle'}>{xt.fmt(t)}</text>;
        })}
        <g clip-path={`url(#${clipId})`}>
          {curves.map((c) => <path key={c.label} d={path(c.points)} class={c.main ? 'curve curve-main' : 'curve'} />)}
          {groups.map((g, i) => g.length > 1 && <path key={i} d={path(g)} class={i && groups[0].length ? 'series-line series-line-2' : 'series-line'} />)}
        </g>
        {curves.map((c) => {
          const v = curveAt(c.points, b);
          return v !== null && v >= yMin && v <= yMax ? <text key={c.label} x={w - padR + 4} y={y(v) + 4} class="curve-label">{c.label}</text> : null;
        })}
        {points.map((p, i) => inView(p.x) && (
          <g key={i}>
            <circle cx={x(p.x)} cy={y(p.y)} r={sel === i ? 6.5 : 5} class={p.hollow ? 'point hollow' : 'point'} />
            <circle cx={x(p.x)} cy={y(p.y)} r={14} class="hit" onClick={() => setSel(sel === i ? null : i)} />
          </g>
        ))}
      </svg>
      {zoomed && <button type="button" class="btn btn-sm chart-reset" onClick={() => setWin(null)}>Reset</button>}
      {selected && (
        <div class="tip" style={{ left: `${Math.min(w - 170, Math.max(0, x(selected.x) - 85))}px` }} role="status">{selected.tip}</div>
      )}
    </div>
  );
}
