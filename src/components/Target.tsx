// The daily feeding target: the progress bar on the Today card,
// and the Settings card that sets it. Rules in shared/target.ts.
import { useEffect, useRef, useState } from 'preact/hooks';
import { api } from '../api';
import { Say, useApp, useSay } from '../App';
import { poke } from '../sync';
import { pretty, relLower } from '../dates';
import { Icon } from '../icons';
import { VolumeField } from './Fields';
import { useGrowth } from './Growth';
import { formatVolume, formatWeight, type VolumeUnit } from '../../shared/units.ts';
import { isMet, latestWeight, paceOf, suggestedTarget, targetOf, type Target } from '../../shared/target.ts';

/** Today's target: their own number, or the suggestion from their latest weight. */
export function useTarget(): Target | null {
  const { settings } = useApp();
  const { growth } = useGrowth();
  return targetOf(settings.feed_target_ml, latestWeight(growth)?.weight_g);
}

/**
 * a burst of confetti when today's feeds cross the target while
 * Today is open, on whichever phone sees it (the other picks the feed up within
 * ~15 s). The first reading after the log loads is only remembered, so opening
 * the app on a day already met doesn't fire it; once fired, not again that day.
 * Returns the trigger for <Celebrate>.
 */
export function useTargetBurst(fedMl: number, target: Target | null, day: string, ready: boolean): number {
  const seen = useRef<{ day: string; met: boolean; fired: boolean } | null>(null);
  const [burst, setBurst] = useState(0);
  const met = !!target && isMet(fedMl, target.ml);
  useEffect(() => {
    if (!ready || !target) return;
    const s = seen.current;
    if (!s || s.day !== day) { seen.current = { day, met, fired: met }; return; }
    if (met && !s.met && !s.fired) { s.fired = true; setBurst((n) => n + 1); }
    s.met = met;
  }, [ready, met, day, !!target]);
  return burst;
}

/** Under "Fed today": a bar to the target with a mark where they'd be by now (hidden before 6 AM). */
export function TargetProgress({ fedMl, target }: { fedMl: number; target: Target }) {
  const { units } = useApp();
  const v = (ml: number) => formatVolume(ml, units.volume_unit);
  const d = new Date();
  const pace = paceOf(fedMl, target.ml, d.getHours() * 60 + d.getMinutes());
  if (!pace.show) return <small class="target-text">Target {v(target.ml)}</small>;
  return (
    <>
      <span class="target-bar" role="img" aria-label={`${Math.round(pace.done * 100)} percent of the ${v(target.ml)} target; ${pace.word}`}>
        <i class="target-fill" style={{ width: `${Math.min(1, pace.done) * 100}%` }} />
        <i class="target-mark" style={{ left: `${pace.expected * 100}%` }} />
      </span>
      <small class="target-text">of {v(target.ml)} · <b class={`pace pace-${pace.word!.replace(/ /g, '-')}`}>{pace.word === 'met' ? 'target met' : pace.word}</b></small>
    </>
  );
}

/** Settings → Feeding target: the suggestion from their weight, or their own number. */
export function TargetCard() {
  const { settings, units, refreshSettings, toast, baby } = useApp();
  const { growth } = useGrowth();
  const w = latestWeight(growth);
  const suggested = suggestedTarget(w?.weight_g);
  const own = settings.feed_target_ml;
  const [editing, setEditing] = useState<number | null>(null);
  const [unit, setUnit] = useState<VolumeUnit>(units.volume_unit);
  const v = (ml: number) => formatVolume(ml, units.volume_unit);
  const name = baby?.name || 'your baby';
  const say = useSay();

  async function save(ml: number | null) {
    try {
      await api('/api/settings/units', { method: 'PUT', body: { feed_target_ml: ml } });
      await refreshSettings();
      poke();
      toast(ml ? `Target set to ${v(ml)} a day` : suggested ? say(`Target follows {their} weight: ${v(suggested)} a day`) : say('Target follows {their} weight'));
      setEditing(null);
    } catch (e: any) {
      toast(e.message);
    }
  }

  return (
    <section class="card">
      <h2 class="h-icon"><Icon name="log/bottle" />Feeding target</h2>
      <p class="muted small">
        {suggested && w
          ? <>Suggested: <b>{v(suggested)}</b> a day, from {name}’s weight {relLower(pretty(w.measured_on))} ({formatWeight(w.weight_g!, units.weight_unit)}). That’s about 2½ oz per pound, up to 32 oz; it goes up with each weigh-in.</>
          : <>Add a weight on the Baby tab for a suggested target (about 2½ oz a day per pound, up to 32 oz).</>}
        {' '}It’s a formula guide: breast-milk intake tends to level off at about 25–30 oz a day from 1 to 6 months, so set your own if that fits <Say t="{them}" /> better.
      </p>
      <label class="switch-row">
        <span>
          <b>Use my own target</b>
          <small class="muted">{own ? `${v(own)} a day, until you change it` : say('Off: the target follows {their} weight')}</small>
        </span>
        <span class="switch"><input id="own-target" type="checkbox" checked={!!own || editing !== null}
          onChange={(e) => (e.currentTarget.checked ? setEditing(own ?? suggested ?? null) : (setEditing(null), own && save(null)))} /><span aria-hidden="true" /></span>
      </label>
      {editing !== null && (
        <form class="form" onSubmit={(e) => { e.preventDefault(); editing && save(editing); }}>
          <VolumeField id="target-amount" label="Daily target" ml={editing} unit={unit} presets={unit === 'oz' ? [16, 18, 20, 24] : [480, 540, 600, 720]} onChange={(m, u) => { setEditing(m ?? 0); setUnit(u); }} />
          <div class="form-actions">
            <button type="button" class="btn" onClick={() => setEditing(null)}>Cancel</button>
            <button class="btn btn-primary btn-grow" disabled={!editing}>Save target</button>
          </div>
        </form>
      )}
      {own && editing === null && <button type="button" class="btn btn-sm" onClick={() => setEditing(own)}><Icon name="actions/edit" />Change</button>}
    </section>
  );
}
