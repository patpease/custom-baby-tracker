import { useEffect, useState } from 'preact/hooks';
import { api, setToken, type Device, type Units } from '../api';
import { Say, useApp, useFriend } from '../App';
import { APP_NAME } from '../appName';
import { poke } from '../sync';
import { href } from '../router';
import { pretty, relLower, today } from '../dates';
import { Art, Icon, avatarName } from '../icons';
import { Seg } from '../components/Seg';
import { ImportCard } from '../components/ImportCard';
import { RemindersCard } from '../components/Reminders';
import { TargetCard } from '../components/Target';
import { ThemePicker } from '../components/ThemePicker';
import { LENGTH_UNITS, VOLUME_UNITS, WEIGHT_UNITS } from '../../shared/units.ts';

const UNIT_ROWS = [
  { key: 'volume_unit', label: 'Bottles and pumping', options: VOLUME_UNITS },
  { key: 'weight_unit', label: 'Weight', options: WEIGHT_UNITS },
  { key: 'length_unit', label: 'Length and head', options: LENGTH_UNITS },
] as const;

export function SettingsPage() {
  const { caregivers, me, units, settings, refreshSettings, toast } = useApp();
  const [code, setCode] = useState<{ code: string; until: number } | null>(null);
  const [devices, setDevices] = useState<Device[]>([]);
  const [myDevice, setMyDevice] = useState<number | null>(null);
  const [names, setNames] = useState<Record<number, string>>({});
  const [backup, setBackup] = useState<File | 'busy' | null>(null);
  const friend = useFriend();

  const loadDevices = () => api<{ devices: Device[] }>('/api/devices').then((r) => setDevices(r.devices));
  useEffect(() => {
    loadDevices().catch(() => {});
    api<{ device_id: number }>('/api/me').then((r) => setMyDevice(r.device_id)).catch(() => {});
  }, [caregivers]);
  useEffect(() => setNames(Object.fromEntries(caregivers.map((c) => [c.id, c.name]))), [caregivers]);

  // Hide the code again when it expires.
  useEffect(() => {
    if (!code) return;
    const t = setTimeout(() => setCode(null), code.until - Date.now());
    return () => clearTimeout(t);
  }, [code]);

  // Two taps: fetch the backup, then share it. iOS only opens the share sheet
  // straight from a tap, not after waiting on the network.
  async function prepareBackup() {
    setBackup('busy');
    try {
      const data = await api('/api/export');
      const name = `baby-tracker-${today()}.json`;
      setBackup(new File([JSON.stringify(data, null, 2)], name, { type: 'application/json' }));
    } catch (e: any) {
      setBackup(null);
      toast(e.message);
    }
  }

  async function saveBackup(file: File) {
    try {
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: file.name });
      else {
        const url = URL.createObjectURL(file);
        const a = document.createElement('a');
        a.href = url;
        a.download = file.name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 10_000);
      }
    } catch (e: any) {
      if (e?.name !== 'AbortError') toast('Couldn’t save the backup. Try again?');
    }
  }

  async function makeCode() {
    try {
      const r = await api<{ code: string; expires_in: number }>('/api/pair-codes', { method: 'POST' });
      setCode({ code: r.code, until: Date.now() + r.expires_in * 1000 });
    } catch (e: any) {
      toast(e.message);
    }
  }

  async function removeDevice(d: Device) {
    const self = d.id === myDevice;
    if (!confirm(self ? 'Disconnect this phone? You’ll need a new code to reconnect.' : `Disconnect “${d.caregiver ? `${d.caregiver}’s iPhone` : d.label}”?`)) return;
    try {
      await api(`/api/devices/${d.id}`, { method: 'DELETE' });
    } catch (e: any) {
      return toast(e.message);
    }
    if (self) {
      setToken(null);
      location.reload();
    } else loadDevices();
  }

  async function setOwner(id: number) {
    try {
      await api('/api/me', { method: 'PUT', body: { caregiver_id: id } });
      await refreshSettings();
      poke();
      toast(`This is ${caregivers.find((c) => c.id === id)?.name}’s phone`);
    } catch (e: any) {
      toast(e.message);
    }
  }

  async function saveName(id: number) {
    const name = (names[id] ?? '').trim();
    const was = caregivers.find((c) => c.id === id)?.name;
    if (!name || name === was) return setNames((n) => ({ ...n, [id]: was ?? '' }));
    try {
      await api(`/api/caregivers/${id}`, { method: 'PATCH', body: { name } });
      await refreshSettings();
      poke();
      toast('Name saved');
    } catch (e: any) {
      toast(e.message);
    }
  }

  async function setFeeder(v: 'a' | 'b' | 'any') {
    try {
      await api('/api/settings/units', { method: 'PUT', body: { feeding_parent: v } });
      await refreshSettings();
      poke();
      toast(v === 'any' ? 'Pick who on each pumping or nursing entry' : `Pumping and nursing are tagged ${caregivers.find((c) => c.role === v)?.name}`);
    } catch (e: any) {
      toast(e.message);
    }
  }

  async function setNursing(on: boolean) {
    try {
      await api('/api/settings/units', { method: 'PUT', body: { show_nursing: on } });
      await refreshSettings();
      poke();
      toast(on ? 'Nursing is on, on both phones' : 'Nursing is tucked away');
    } catch (e: any) {
      toast(e.message);
    }
  }

  async function setSleep(on: boolean) {
    try {
      await api('/api/settings/units', { method: 'PUT', body: { show_sleep: on } });
      await refreshSettings();
      poke();
      toast(on ? 'Sleep is on, on both phones' : 'Sleep is tucked away');
    } catch (e: any) {
      toast(e.message);
    }
  }

  async function setNight(key: 'night_start' | 'night_end', hour: number) {
    try {
      await api('/api/settings/units', { method: 'PUT', body: { [key]: hour } });
      await refreshSettings();
      poke();
      toast('Night hours saved');
    } catch (e: any) {
      toast(e.message);
    }
  }

  async function setUnit(key: keyof Units, value: string) {
    try {
      await api('/api/settings/units', { method: 'PUT', body: { [key]: value } });
      await refreshSettings();
      poke();
    } catch (e: any) {
      toast(e.message);
    }
  }

  return (
    <main class="page">
      <header class="page-head">
        <h1>Settings</h1>
      </header>

      <section class="card">
        <h2 class="h-icon"><Icon name="settings/caregivers" />This phone</h2>
        <p class="muted small">Everything logged on this phone is marked with this name. You can still change it on any entry.</p>
        <Seg id="phone-owner" label="Whose phone this is" value={me === null ? null : String(me)} wide
          options={caregivers.map((c) => ({ value: String(c.id), label: c.name }))}
          onChange={(v) => setOwner(Number(v))} />
        <h3>Names</h3>
        <div class="row-2">
          {caregivers.map((c) => (
            <label key={c.id} class="field-stack">
              <span class="muted small">Caregiver {c.role === 'a' ? 1 : 2} shows as</span>
              <input id={`caregiver-${c.id}`} value={names[c.id] ?? ''} maxLength={24}
                onInput={(e) => setNames((n) => ({ ...n, [c.id]: e.currentTarget.value }))}
                onBlur={() => saveName(c.id)}
                onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
            </label>
          ))}
        </div>
      </section>

      <section class="card">
        <h2 class="h-icon"><Icon name="settings/units" />Units for reports</h2>
        <p class="muted small">Every input lets you type in either unit. Reports and charts convert to these.</p>
        <ul class="plain-list">
          {UNIT_ROWS.map((r) => (
            <li key={r.key}>
              <span id={`${r.key}-label`}><b>{r.label}</b></span>
              <Seg id={r.key} label={r.label} value={units[r.key]} options={r.options.map((u) => ({ value: u, label: u }))}
                onChange={(v) => setUnit(r.key, v)} />
            </li>
          ))}
        </ul>
      </section>

      <RemindersCard />

      <TargetCard />

      <section class="card">
        <h2 class="h-icon"><Icon name="settings/profile" />Theme</h2>
        <p class="muted small">The friend in the pictures and stickers, and the app’s colours. Both phones change together.</p>
        <ThemePicker />
        <p class="muted small">The home-screen icon is chosen when the app is built (README → Themes).</p>
      </section>

      <section class="card">
        <h2 class="h-icon"><Icon name="log/nurse" />Nursing</h2>
        <label class="switch-row">
          <span>
            <b>Show nursing</b>
            <small class="muted">Adds a Nursing button with per-side minutes and an optional timer. Turn on when nursing starts.</small>
          </span>
          <span class="switch"><input id="show-nursing" type="checkbox" checked={settings.show_nursing} onChange={(e) => setNursing(e.currentTarget.checked)} /><span aria-hidden="true" /></span>
        </label>
        <h3>Who pumps and nurses</h3>
        <p class="muted small">Pumping and nursing entries are tagged to this person, whichever phone logs them. Pick “Either” to choose on each entry.</p>
        <Seg id="feeding-parent" label="Who pumps and nurses" value={settings.feeding_parent} wide
          options={[...caregivers.map((c) => ({ value: c.role, label: c.name })), { value: 'any' as const, label: 'Either' }]}
          onChange={setFeeder} />
      </section>

      <section class="card">
        <h2 class="h-icon"><Icon name="log/sleep" />Sleep</h2>
        <label class="switch-row">
          <span>
            <b>Show sleep</b>
            <small class="muted">Adds a Sleep button and the asleep or awake line on Today, and sleep in Reports. Nothing logged is lost while it’s off.</small>
          </span>
          <span class="switch"><input id="show-sleep" type="checkbox" checked={settings.show_sleep} onChange={(e) => setSleep(e.currentTarget.checked)} /><span aria-hidden="true" /></span>
        </label>
        {settings.show_sleep && <>
        <p class="muted small">A sleep that starts in these hours counts as night, any other is a nap. You can change it on each entry.</p>
        <div class="night-hours">
          {(['night_start', 'night_end'] as const).map((key) => (
            <label key={key}>
              {key === 'night_start' ? 'Night starts' : 'Night ends'}
              <select id={key} value={String(settings[key])} onChange={(e) => setNight(key, Number(e.currentTarget.value))}>
                {Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{hourLabel(h)}</option>)}
              </select>
            </label>
          ))}
        </div>
        </>}
      </section>

      <section class="card">
        <h2 class="h-icon"><Icon name="settings/add-phone" />Add a phone</h2>
        <p class="muted small">
          On the new phone, open {APP_NAME} from its home-screen icon and type this code. It works once, for 10 minutes.
        </p>
        {code ? (
          <p class="pair-code" aria-live="polite">{code.code.replace(/(\d{3})(\d{3})/, '$1 $2')}</p>
        ) : (
          <button class="btn btn-primary" onClick={makeCode}>Show a pairing code</button>
        )}
        <h3>Connected phones</h3>
        <ul class="plain-list">
          {devices.map((d) => (
            <li key={d.id}>
              {d.kind === 'shortcut' ? <Icon name="settings/siri" class="list-icon" /> : d.role ? <Art name={avatarName(d.role)} class="avatar" /> : <Icon name="settings/phone" class="list-icon" />}
              <span>
                <span class="name-row">
                  <b>{d.caregiver ? `${d.caregiver}’s ${d.kind === 'shortcut' ? 'Siri Shortcuts' : 'iPhone'}` : d.label}</b> {d.id === myDevice && <span class="tag">this phone</span>}
                </span>
                <small class="muted">Last used {relLower(pretty(d.last_seen ?? d.created_at))}</small>
              </span>
              <button class="btn btn-danger-link btn-sm" onClick={() => removeDevice(d)}>Disconnect</button>
            </li>
          ))}
        </ul>
      </section>

      <section class="card">
        <h2 class="h-icon"><Icon name="settings/backup" />Backups</h2>
        <p class="muted small">
          Everything is copied to GitHub every night, photos included. You can also keep a copy of the log, stash, growth,
          milestones and notes yourself (photos stay in the nightly backup).
        </p>
        {backup instanceof File ? (
          <button class="btn btn-primary" onClick={() => saveBackup(backup)}>
            <Icon name="settings/backup" />Save the backup ({Math.max(1, Math.round(backup.size / 1024))} KB)
          </button>
        ) : (
          <button class="btn" onClick={prepareBackup} disabled={backup === 'busy'}>
            {backup === 'busy' ? 'Preparing…' : 'Download a backup'}
          </button>
        )}
      </section>

      <ImportCard />

      <a class="card link-card" href={href({ name: 'siri' })}>
        <Icon name="settings/siri" class="link-card-icon" />
        <span>
          <b>Siri Shortcuts</b>
          <small class="muted">“Hey Siri, log a bottle”: log bottles, pumping, diapers and medicines, or hear how <Say t="{they’re}" /> doing</small>
        </span>
        <Icon name="actions/chevron" class="list-icon" />
      </a>


      <a class="card link-card" href={href({ name: 'gallery' })}>
        <Icon name="settings/gallery" class="link-card-icon" />
        <span>
          <b>{friend.name}’s picture book</b>
          <small class="muted">Every scene, milestone sticker and family portrait in the app</small>
        </span>
        <Icon name="actions/chevron" class="list-icon" />
      </a>

      <p class="muted small center">{APP_NAME} · just for your family</p>
    </main>
  );
}

const hourLabel = (h: number) => new Date(2000, 0, 1, h).toLocaleTimeString(undefined, { hour: 'numeric' });
