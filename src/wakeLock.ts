// Keeps the screen on while `active` (a timer is running), so pausing or
// switching sides doesn't mean unlocking the phone first. The browser drops the
// lock whenever the app goes to the background; it's asked for again when the
// app comes back. Home-screen apps on iOS 18.4+; elsewhere this does nothing.
import { useEffect } from 'preact/hooks';

export const canKeepAwake = () => typeof navigator !== 'undefined' && 'wakeLock' in navigator;

export function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || !canKeepAwake()) return;
    let lock: WakeLockSentinel | null = null;
    let live = true;
    const take = async () => {
      if (document.visibilityState !== 'visible' || (lock && !lock.released)) return;
      try {
        const l = await navigator.wakeLock.request('screen');
        if (live) lock = l;
        else l.release().catch(() => {});
      } catch {
        // Refused (Low Power Mode, or not allowed right now): the screen just sleeps as usual.
      }
    };
    take();
    document.addEventListener('visibilitychange', take);
    return () => {
      live = false;
      document.removeEventListener('visibilitychange', take);
      lock?.release().catch(() => {});
    };
  }, [active]);
}
