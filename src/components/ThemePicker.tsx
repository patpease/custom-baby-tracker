// Picks the family's picture theme (shared/themes.ts): one card per friend,
// each drawn in its own theme. Picking saves it for both phones.
import { useState } from 'preact/hooks';
import { api } from '../api';
import { useApp } from '../App';
import { themeArtUrl } from '../icons';
import { poke } from '../sync';
import { THEMES, themeOf } from '../../shared/themes.ts';

export function ThemePicker({ id = 'theme' }: { id?: string }) {
  const { settings, refreshSettings, toast } = useApp();
  const [busy, setBusy] = useState(false);

  async function pick(theme: string) {
    if (theme === settings.theme || busy) return;
    setBusy(true);
    try {
      await api('/api/settings/units', { method: 'PUT', body: { theme } });
      await refreshSettings();
      poke();
      toast(`Say hi to ${themeOf(theme).name}`);
    } catch (e: any) {
      toast(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div class="theme-pick" role="radiogroup" aria-label="Theme" id={id}>
      {THEMES.map((t) => (
        <button key={t.id} type="button" role="radio" aria-checked={t.id === settings.theme} class="theme-opt"
          data-theme-id={t.id} onClick={() => pick(t.id)}>
          <img src={themeArtUrl(t.id, 'illustrations/mascot') ?? ''} alt="" draggable={false} />
          <b>{t.name}</b>
          <small>the {t.animal}</small>
        </button>
      ))}
    </div>
  );
}
