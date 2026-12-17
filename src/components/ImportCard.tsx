// Settings → Import from Huckleberry. Pick the CSV that Huckleberry exports;
// the phone reads it, shows what it found, and adds it only when you say so.
// Importing the same file again adds nothing new (see shared/import.ts).
import { useState } from 'preact/hooks';
import { api } from '../api';
import { useApp } from '../App';
import { poke } from '../sync';
import { Icon } from '../icons';
import { clock, pretty, relLower } from '../dates';
import { ImportError, planHuckleberry, type ImportPlan } from '../../shared/import.ts';
import { keyOfLocal } from '../../shared/calendar.ts';

const CHUNK = 500;
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const dayOf = (iso: string) => pretty(keyOfLocal(new Date(iso)));
/** Huckleberry's "2026-11-17 15:30" (local), as "Nov 17 · 3:30 PM". */
function when(at: string) {
  const d = new Date(at.replace(' ', 'T'));
  return Number.isNaN(d.getTime()) ? at : `${dayOf(d.toISOString())} · ${clock(d.toISOString())}`;
}

export function ImportCard() {
  const { caregivers, me, toast, settings } = useApp();
  const feeder = settings.feeding_parent === 'any' ? null : caregivers.find((c) => c.role === settings.feeding_parent)?.name;
  const [plan, setPlan] = useState<ImportPlan | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ added: number; existing: number } | null>(null);
  const meName = caregivers.find((c) => c.id === me)?.name;

  async function read(files: FileList | null) {
    const file = files?.[0];
    setError(null);
    setDone(null);
    setPlan(null);
    if (!file) return;
    try {
      setPlan(planHuckleberry(await file.text(), { caregiver: me, caregivers }));
    } catch (e) {
      setError(e instanceof ImportError ? e.message : 'Couldn’t read that file.');
    }
  }

  async function run(p: ImportPlan) {
    setBusy(true);
    setError(null);
    let added = 0, existing = 0;
    try {
      for (let i = 0; i < p.events.length; i += CHUNK) {
        const r = await api<{ added: number; existing: number }>('/api/import', { body: { events: p.events.slice(i, i + CHUNK) } });
        added += r.added;
        existing += r.existing;
      }
      setDone({ added, existing });
      setPlan(null);
      poke();
      toast(`Imported ${plural(added, 'entry', 'entries')}`);
    } catch (e: any) {
      // Parts already sent stay; sending the file again only adds the rest.
      setError(`${e.message}${added ? ` (${added} were added; import the file again to finish)` : ''}`);
    } finally {
      setBusy(false);
    }
  }

  const c = plan?.counts ?? {};
  const parts = [
    c.bottle && plural(c.bottle, 'bottle', 'bottles'),
    c.pump && plural(c.pump, 'pumping session', 'pumping sessions'),
    c.diaper && plural(c.diaper, 'diaper', 'diapers'),
  ].filter(Boolean);

  return (
    <section class="card import-card">
      <h2 class="h-icon"><Icon name="settings/import" />Import from Huckleberry</h2>
      <p class="muted small">
        In Huckleberry, export your data as a CSV and save it to Files. Pick it here to see what it holds before anything is added.
        Bottles, pumping and diapers come across; anything already imported is skipped, so you can import a newer export later.
      </p>
      <label class="btn file-btn">
        <Icon name="settings/import" />{plan ? 'Choose a different file' : 'Choose the CSV file'}
        <input id="import-file" type="file" accept=".csv,text/csv,text/comma-separated-values" onChange={(e) => read(e.currentTarget.files)} />
      </label>

      {plan && (
        <div class="import-preview" aria-live="polite">
          {plan.events.length ? (
            <>
              <p>
                <b>{plural(plan.events.length, 'entry', 'entries')}</b>
                {plan.from && plan.to && <> from {relLower(dayOf(plan.from))} to {relLower(dayOf(plan.to))}</>}: {parts.join(', ')}.
              </p>
              {meName && <p class="muted small">Huckleberry doesn’t say who logged each one, so they’ll be tagged {meName}{feeder ? ` (pumping is always ${feeder})` : ''}.</p>}
            </>
          ) : <p>Nothing in this file can be imported.</p>}
          {plan.skipped.length > 0 && (
            <details class="import-skipped">
              <summary>{plural(plan.skipped.length, 'row', 'rows')} left out</summary>
              <ul class="plain-list small">
                {plan.skipped.map((s) => (
                  <li key={s.line}>
                    <span><span><b>{s.type}</b>{s.at && ` · ${when(s.at)}`}</span><small class="muted">{s.reason}</small></span>
                  </li>
                ))}
              </ul>
            </details>
          )}
          {plan.events.length > 0 && (
            <div class="form-actions">
              <button type="button" class="btn btn-danger-link" onClick={() => setPlan(null)}>Cancel</button>
              <button type="button" class="btn btn-primary btn-grow" disabled={busy} onClick={() => run(plan)}>
                {busy ? 'Importing…' : `Import ${plural(plan.events.length, 'entry', 'entries')}`}
              </button>
            </div>
          )}
        </div>
      )}
      {done && (
        <p class="import-done" aria-live="polite">
          <Icon name="actions/check" />Added {plural(done.added, 'entry', 'entries')}.{done.existing ? ` ${done.existing} were already here.` : ''} They’re in Today and Reports.
        </p>
      )}
      {error && <p class="error">{error}</p>}
    </section>
  );
}
