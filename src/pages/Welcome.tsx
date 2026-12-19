// First run: the profile is empty until someone names the baby. Shown in
// place of every tab on the first phone paired; once saved, both phones carry on.
import { useState } from 'preact/hooks';
import { api } from '../api';
import { useApp } from '../App';
import { Art } from '../icons';
import { Seg } from '../components/Seg';
import { ThemePicker } from '../components/ThemePicker';
import { poke } from '../sync';
import { today } from '../dates';
import type { Pronouns } from '../../shared/pronouns.ts';

export function WelcomePage() {
  const { baby, refreshBaby, refreshSettings, caregivers, me } = useApp();
  const [name, setName] = useState('');
  const [sex, setSex] = useState<'girl' | 'boy' | null>(null);
  const [pronouns, setPronouns] = useState<Pronouns | null>(null);
  const [born, setBorn] = useState('');
  const [names, setNames] = useState<Record<number, string>>({});
  const [feeder, setFeeder] = useState<'a' | 'b' | 'any'>('a');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const shown = pronouns ?? (sex === 'girl' ? 'she' : sex === 'boy' ? 'he' : 'they');

  async function save(e: Event) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      for (const c of caregivers) {
        const n = (names[c.id] ?? '').trim();
        if (n && n !== c.name) await api(`/api/caregivers/${c.id}`, { method: 'PATCH', body: { name: n } });
      }
      await api('/api/settings/units', { method: 'PUT', body: { feeding_parent: feeder } });
      await api('/api/baby', { method: 'PUT', body: { ...baby, name, sex, pronouns: shown, birth_date: born || null } });
      await Promise.all([refreshBaby(), refreshSettings()]);
      poke();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main class="page welcome">
      <Art name="illustrations/mascot" class="baby-art" />
      <h1>Welcome</h1>
      <p class="muted">A few details and you’re ready. You can change any of them later on the Baby tab and in Settings.</p>
      <form class="card form" onSubmit={save}>
        <h2>Pick a friend</h2>
        <p class="muted small">Who appears in the pictures and stickers. It sets the colours too.</p>
        <ThemePicker id="welcome-theme" />

        <h2>The baby</h2>
        <label>
          Name
          <input id="welcome-name" value={name} onInput={(e) => setName(e.currentTarget.value)} autoCapitalize="words" maxLength={40} required />
        </label>
        <label>
          Born on <span class="muted">(optional)</span>
          <input id="welcome-born" type="date" value={born} max={today()} onInput={(e) => setBorn(e.currentTarget.value)} />
        </label>
        <fieldset class="plain-fieldset">
          <legend>Growth charts for</legend>
          <Seg id="welcome-sex" label="Growth charts for" value={sex} wide
            options={[{ value: 'girl', label: 'A girl' }, { value: 'boy', label: 'A boy' }]} onChange={setSex} />
        </fieldset>
        <fieldset class="plain-fieldset">
          <legend>The app says</legend>
          <Seg id="welcome-pronouns" label="The app says" value={shown} wide
            options={[{ value: 'she', label: 'She / her' }, { value: 'he', label: 'He / him' }, { value: 'they', label: 'They / them' }]} onChange={setPronouns} />
        </fieldset>

        <h2>The grown-ups</h2>
        <p class="muted small">What each of you is called in the app: Mom, Dad, Mama, Papa, a first name…</p>
        <div class="row-2">
          {caregivers.map((c, i) => (
            <label key={c.id} class="field-stack">
              <span class="muted small">Caregiver {i + 1}{c.id === me ? ' (this phone)' : ''}</span>
              <input id={`welcome-caregiver-${c.id}`} value={names[c.id] ?? ''} placeholder={c.name} maxLength={24}
                onInput={(e) => setNames((n) => ({ ...n, [c.id]: e.currentTarget.value }))} />
            </label>
          ))}
        </div>
        <fieldset class="plain-fieldset">
          <legend>Who pumps and nurses</legend>
          <Seg id="welcome-feeder" label="Who pumps and nurses" value={feeder} wide
            options={[...caregivers.map((c) => ({ value: c.role, label: (names[c.id] ?? '').trim() || c.name })), { value: 'any' as const, label: 'Either' }]}
            onChange={setFeeder} />
        </fieldset>

        {error && <p class="error">{error}</p>}
        <button class="btn btn-primary btn-big" disabled={busy || !name.trim()}>Start tracking</button>
      </form>
    </main>
  );
}
