// The recap on Reports: for a week after each month-birthday a
// big card for the new month, then a row of every month so far. A push opens
// it with #/reports?recap=N.
import { useEffect, useState } from 'preact/hooks';
import { useApp } from '../App';
import { Art } from '../icons';
import { createPortal } from 'preact/compat';
import { RecapViewer } from './RecapViewer';
import { addDays, keyOfLocal } from '../../shared/calendar.ts';
import { monthBirthday, readyMonths, recapPeriod } from '../../shared/recap.ts';

const fromHash = () => {
  const n = Number(new URLSearchParams(location.hash.split('?')[1] ?? '').get('recap'));
  return Number.isInteger(n) && n > 0 ? n : null;
};
const short = (k: string) => new Date(`${k}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

export function RecapCard() {
  const { baby } = useApp();
  const birth = baby?.birth_date ?? null;
  const today = keyOfLocal(new Date());
  const ready = readyMonths(birth, today);
  const [open, setOpen] = useState<number | null>(null);

  useEffect(() => {
    const check = () => {
      const n = fromHash();
      if (n && n <= ready) setOpen(n);
    };
    check();
    addEventListener('hashchange', check);
    return () => removeEventListener('hashchange', check);
  }, [ready]);

  const close = () => {
    setOpen(null);
    if (fromHash()) history.replaceState(null, '', '#/reports');
  };

  if (!birth || !ready) return null;
  const { start, end } = recapPeriod(birth, ready);
  const fresh = today < addDays(monthBirthday(birth, ready), 7);
  return (
    <section class="recap-section">
      {fresh && (
        <div class="recap-card">
          <Art name="illustrations/mascot" />
          <div>
            <h2>Month {ready} recap</h2>
            <p>{short(start)} – {short(end)}</p>
          </div>
          <button type="button" class="btn" onClick={() => setOpen(ready)}>Watch</button>
        </div>
      )}
      {(!fresh || ready > 1) && (
        <div class="recap-past" role="group" aria-label="Monthly recaps">
          {Array.from({ length: ready }, (_, k) => ready - k).filter((m) => !fresh || m !== ready).map((m) => (
            <button type="button" key={m} class="chip" onClick={() => setOpen(m)}>Month {m} recap</button>
          ))}
        </div>
      )}
      {/* On <body>, not in #scroller: iOS clips a fixed layer inside a touch-scrolling box. */}
      {open !== null && createPortal(<RecapViewer n={open} onClose={close} />, document.body)}
    </section>
  );
}
