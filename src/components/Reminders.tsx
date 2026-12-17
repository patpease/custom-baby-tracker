// Settings → Reminders, for this phone only. iPhones show push notifications
// from a home-screen web app (iOS 16.4+) once you allow them from a tap here.
// The server works out when each is due (shared/reminders.ts).
import { useEffect, useState } from 'preact/hooks';
import { api } from '../api';
import { useApp } from '../App';
import { APP_NAME, APP_SHORT_NAME } from '../appName';
import { Icon } from '../icons';
import { Seg } from './Seg';
import { unb64u } from '../../shared/push.ts';
import { FEED_CHOICES, PUMP_CHOICES } from '../../shared/reminders.ts';

interface Prefs { feed_minutes: number | null; pump_minutes: number | null; timer_alert: number; med_alert: number; recap_alert: number }
interface Info { publicKey: string | null; sub: (Prefs & { endpoint: string }) | null }

const hours = (m: number) => `${Math.floor(m / 60)}${m % 60 ? '½' : ''}`;
const opts = (list: readonly number[]) => [{ value: 'off', label: 'Off' }, ...list.map((m) => ({ value: String(m), label: hours(m) }))];
const DEFAULTS: Prefs = { feed_minutes: 180, pump_minutes: null, timer_alert: 1, med_alert: 1, recap_alert: 1 };

const supported = () => typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const standalone = () => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;

export function RemindersCard() {
  const { toast } = useApp();
  const [info, setInfo] = useState<Info | null>(null);
  const [on, setOn] = useState(false);
  const [prefs, setPrefs] = useState<Prefs>(DEFAULTS);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!supported()) return;
    (async () => {
      const i = await api<Info>('/api/push');
      setInfo(i);
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = await reg?.pushManager.getSubscription();
      // On only when this phone's subscription is the one the server has.
      if (i.sub && sub && sub.endpoint === i.sub.endpoint) {
        setOn(true);
        setPrefs({ feed_minutes: i.sub.feed_minutes, pump_minutes: i.sub.pump_minutes, timer_alert: i.sub.timer_alert, med_alert: i.sub.med_alert ?? 1, recap_alert: i.sub.recap_alert ?? 1 });
      }
    })().catch(() => {});
  }, []);

  async function save(p: Prefs) {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (!sub) throw new Error('This phone’s subscription is gone. Turn reminders on again.');
    const j = sub.toJSON();
    await api('/api/push', { method: 'PUT', body: { endpoint: j.endpoint, keys: j.keys, ...p } });
  }

  async function turnOn() {
    setError(null);
    // Asked straight from the tap: iOS only shows the prompt then.
    const asked = Notification.requestPermission();
    setBusy(true);
    try {
      if ((await asked) !== 'granted') {
        setError(`Notifications are off for this app. Turn them on in iPhone Settings → Notifications → ${APP_SHORT_NAME}, then try again.`);
        return;
      }
      if (!info?.publicKey) throw new Error('Couldn’t reach the server. Try again?');
      const reg = await navigator.serviceWorker.ready;
      if (!(await reg.pushManager.getSubscription())) await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: unb64u(info.publicKey) });
      await save(prefs);
      setOn(true);
      toast('Reminders on for this phone');
    } catch (e: any) {
      setError(e.message ?? 'Couldn’t turn reminders on.');
    } finally {
      setBusy(false);
    }
  }

  async function turnOff() {
    setError(null);
    try {
      const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
      await sub?.unsubscribe();
      await api('/api/push', { method: 'DELETE' });
      setOn(false);
      toast('Reminders off for this phone');
    } catch (e: any) {
      setError(e.message);
    }
  }

  async function change(p: Prefs) {
    const before = prefs;
    setPrefs(p);
    try {
      await save(p);
    } catch (e: any) {
      setPrefs(before);
      setError(e.message);
    }
  }

  async function test() {
    setError(null);
    try {
      await api('/api/push/test', { method: 'POST' });
      toast('Sent. It should arrive in a few seconds.');
    } catch (e: any) {
      setError(e.message);
    }
  }

  return (
    <section class="card reminders-card">
      <h2 class="h-icon"><Icon name="settings/reminders" />Reminders</h2>
      {!supported() || !standalone() ? (
        <p class="muted small">
          Reminders need the app opened from its home-screen icon (and iOS 16.4 or later). Open {APP_NAME} from the home screen, then come back here.
        </p>
      ) : !on ? (
        <>
          <p class="muted small">
            A nudge on this phone when it’s been a while since the last feed or pumping, a timer was left running, a medicine dose is due, or a new monthly recap is ready. Each phone chooses its own.
          </p>
          <button class="btn btn-primary" onClick={turnOn} disabled={busy}>{busy ? 'Turning on…' : 'Turn on reminders'}</button>
        </>
      ) : (
        <div class="reminder-rows">
          <div class="field">
            <span class="field-name">Feed: hours after the last one started</span>
            <Seg id="remind-feed" label="Feed reminder" wide value={prefs.feed_minutes ? String(prefs.feed_minutes) : 'off'} options={opts(FEED_CHOICES)}
              onChange={(v) => change({ ...prefs, feed_minutes: v === 'off' ? null : Number(v) })} />
          </div>
          <div class="field">
            <span class="field-name">Pumping: hours after the last session</span>
            <Seg id="remind-pump" label="Pumping reminder" wide value={prefs.pump_minutes ? String(prefs.pump_minutes) : 'off'} options={opts(PUMP_CHOICES)}
              onChange={(v) => change({ ...prefs, pump_minutes: v === 'off' ? null : Number(v) })} />
          </div>
          <label class="switch-row">
            <span>
              <b>Timer left running</b>
              <small class="muted">After an hour of pumping or nursing, or two of an activity</small>
            </span>
            <span class="switch"><input id="remind-timer" type="checkbox" checked={!!prefs.timer_alert} onChange={(e) => change({ ...prefs, timer_alert: e.currentTarget.checked ? 1 : 0 })} /><span aria-hidden="true" /></span>
          </label>
          <label class="switch-row">
            <span>
              <b>Medicines</b>
              <small class="muted">At each dose time, and an hour later if it hasn’t been given</small>
            </span>
            <span class="switch"><input id="remind-med" type="checkbox" checked={!!prefs.med_alert} onChange={(e) => change({ ...prefs, med_alert: e.currentTarget.checked ? 1 : 0 })} /><span aria-hidden="true" /></span>
          </label>
          <label class="switch-row">
            <span>
              <b>Monthly recap</b>
              <small class="muted">On each month-birthday, when the new recap is ready</small>
            </span>
            <span class="switch"><input id="remind-recap" type="checkbox" checked={!!prefs.recap_alert} onChange={(e) => change({ ...prefs, recap_alert: e.currentTarget.checked ? 1 : 0 })} /><span aria-hidden="true" /></span>
          </label>
          <div class="form-actions">
            <button type="button" class="btn btn-danger-link" onClick={turnOff}>Turn off</button>
            <button type="button" class="btn btn-grow" onClick={test}>Send a test</button>
          </div>
        </div>
      )}
      {error && <p class="error">{error}</p>}
    </section>
  );
}
