import { useState } from 'preact/hooks';
import { api, setToken } from '../api';
import { Art, avatarName, currentTheme } from '../icons';
import { themeOf } from '../../shared/themes.ts';
import { APP_NAME } from '../appName';

export function PairPage({ onPaired }: { onPaired: () => void }) {
  const [code, setCode] = useState('');
  const [role, setRole] = useState<'a' | 'b' | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: Event) {
    e.preventDefault();
    if (!role) return;
    setBusy(true);
    setError(null);
    try {
      const { token } = await api<{ token: string }>('/api/pair', { body: { code, role } });
      setToken(token);
      onPaired();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main class="pair">
      <Art name="illustrations/home" class="scene" alt={`${themeOf(currentTheme()).name} outside a little house`} />
      <h1>{APP_NAME}</h1>
      <p class="muted">Let’s connect this phone.</p>
      <form onSubmit={submit} class="card form">
        <fieldset class="plain-fieldset">
          <legend>Whose phone is this?</legend>
          <div class="who-pick" role="radiogroup">
            {(['a', 'b'] as const).map((r) => (
              <button type="button" key={r} role="radio" aria-checked={role === r} class={role === r ? 'on' : ''} onClick={() => setRole(r)}>
                <Art name={avatarName(r)} class="who-avatar" />
                {r === 'a' ? 'Caregiver 1' : 'Caregiver 2'}
              </button>
            ))}
          </div>
        </fieldset>
        <label>
          Pairing code
          <input
            id="pair-code"
            value={code}
            onInput={(e) => setCode(e.currentTarget.value)}
            inputMode="text"
            autoComplete="one-time-code"
            autoCapitalize="off"
            placeholder="6 digits from the other phone"
            required
          />
        </label>
        <p class="muted small">
          On a phone that’s already set up, open <b>Settings → Add a phone</b> to get a code.
        </p>
        {error && <p class="error">{error}</p>}
        <button class="btn btn-primary btn-big" disabled={busy || !code || !role}>
          {busy ? 'Connecting…' : 'Connect'}
        </button>
      </form>
    </main>
  );
}
