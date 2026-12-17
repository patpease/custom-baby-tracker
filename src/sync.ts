import { useEffect, useRef } from 'preact/hooks';
import { api } from './api';
import type { Area } from '../shared/areas';

const POLL_MS = 15_000;
/** While a timer runs on either phone, check more often so both clocks agree. */
const FAST_POLL_MS = 5_000;

/**
 * Live updates between the two phones. While the app is visible it asks the
 * server every 15 s (5 s while a timer runs) what changed since its last look, and immediately when the
 * app comes back to the foreground. Call `poke()` after your own writes.
 */
export function useLiveUpdates(enabled: boolean, onChange: (areas: Area[]) => void, fast = false) {
  const fastRef = useRef(fast);
  fastRef.current = fast;
  const cursor = useRef<number | null>(null);
  const cb = useRef(onChange);
  cb.current = onChange;

  useEffect(() => {
    if (!enabled) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;

    async function check() {
      clearTimeout(timer);
      if (stopped || document.visibilityState !== 'visible') return;
      try {
        const q = cursor.current === null ? '' : `?since=${cursor.current}`;
        const r = await api<{ cursor: number; areas: Area[] }>(`/api/changes${q}`);
        if (cursor.current !== null && r.areas.length) cb.current(r.areas);
        cursor.current = r.cursor;
      } catch {
        /* offline or asleep: try again next tick */
      }
      if (!stopped) timer = setTimeout(check, fastRef.current ? FAST_POLL_MS : POLL_MS);
    }

    const onVisible = () => document.visibilityState === 'visible' && check();
    const onPoke = () => check();
    document.addEventListener('visibilitychange', onVisible);
    addEventListener('ct:poke', onPoke);
    check();
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
      removeEventListener('ct:poke', onPoke);
    };
  }, [enabled]);
}

export const poke = () => dispatchEvent(new Event('ct:poke'));
