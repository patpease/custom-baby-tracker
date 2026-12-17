// A running timer, on both phones. Either phone can switch side, pause or stop
// it; the server keeps the clock, so closing the app loses nothing.
import { useEffect, useState } from 'preact/hooks';
import { useApp } from '../App';
import { Icon } from '../icons';
import { KIND, ACTIVITY_ICON } from '../kinds';
import { stopwatch } from '../dates';
import { canKeepAwake } from '../wakeLock';
import { ACTIVITY_LABEL, applyTimer, newCid, timerSeconds, type LogEvent } from '../../shared/log.ts';

export function TimerCard({ ev, onStopped }: { ev: LogEvent; onStopped: (ev: LogEvent) => void }) {
  const { send, toast } = useApp();
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const t = timerSeconds(ev, now);
  const paused = ev.kind === 'nurse' && !ev.timer_segment_at;
  const at = () => new Date().toISOString();
  const step = (timer: Parameters<typeof applyTimer>[1]) => send({ id: newCid(), type: 'timer', cid: ev.client_id, timer });
  const name = ev.kind === 'activity' && ev.activity ? ACTIVITY_LABEL[ev.activity] : ev.kind === 'sleep' ? (ev.sleep_type === 'night' ? 'Asleep · night' : 'Asleep · nap') : KIND[ev.kind].label;
  const icon = ev.kind === 'activity' && ev.activity ? ACTIVITY_ICON[ev.activity] : KIND[ev.kind].icon;

  function stop() {
    const timer = { action: 'stop' as const, at: at() };
    step(timer);
    onStopped(applyTimer(ev, timer));
    // Stopped by mistake? Restart picks it back up.
    if (ev.kind === 'nurse' || ev.kind === 'sleep') {
      toast(ev.kind === 'sleep' ? 'Woke up' : 'Nursing stopped', { label: 'Restart', run: () => step({ action: 'restart', at: at() }) });
    }
  }

  return (
    <section class={`timer-card ${KIND[ev.kind].cls}`} aria-live="off">
      <div class="timer-head">
        <span class="timer-icon"><Icon name={icon} /></span>
        <b>{name}{paused ? ' · paused' : ''}</b>
        <span class="timer-clock">{stopwatch(t.total)}</span>
      </div>
      {ev.kind === 'nurse' && (
        <div class="timer-sides">
          {(['left', 'right'] as const).map((s) => (
            <button type="button" key={s} class={`timer-side ${ev.timer_side === s ? 'on' : ''}`} aria-pressed={ev.timer_side === s}
              onClick={() => step({ action: 'switch', to: s, at: at() })}>
              <Icon name={`options/side-${s}`} />
              <span>{s === 'left' ? 'Left' : 'Right'}</span>
              <small>{stopwatch(s === 'left' ? t.left : t.right)}</small>
            </button>
          ))}
        </div>
      )}
      <div class="timer-actions">
        {ev.kind === 'nurse' && (
          paused
            ? <button type="button" class="btn" onClick={() => step({ action: 'resume', at: at() })}><Icon name="actions/start" />Resume</button>
            : <button type="button" class="btn" onClick={() => step({ action: 'pause', at: at() })}><Icon name="actions/pause" />Pause</button>
        )}
        <button type="button" class="btn btn-primary" onClick={stop}><Icon name="actions/stop" />{ev.kind === 'pump' ? 'Stop and add amounts' : ev.kind === 'sleep' ? 'Woke up' : 'Stop'}</button>
      </div>
      {canKeepAwake() && ev.kind !== 'sleep' && <p class="timer-awake muted small">The screen stays on while the timer runs.</p>}
    </section>
  );
}
