import { pronounsOf } from '../../shared/pronouns.ts';
import { useEffect, useState } from 'preact/hooks';
import { api, type Baby } from '../api';
import { Say, useApp } from '../App';
import { poke } from '../sync';
import { today } from '../dates';
import { Art, Icon } from '../icons';
import { Seg } from '../components/Seg';
import { HealthSection } from '../components/Health';
import { LengthInput, WeightInput } from '../components/UnitInput';
import { GrowthSection } from '../components/Growth';
import { MilestonesSection } from '../components/Milestones';
import { load, save as savePref } from '../storage';
import { ageText } from '../../shared/age.ts';
import { formatLength, formatWeight } from '../../shared/units.ts';

const norm = (b: Baby): Baby => ({
  ...b,
  birth_weight_unit: b.birth_weight_g === null ? null : b.birth_weight_unit,
  birth_length_unit: b.birth_length_mm === null ? null : b.birth_length_unit,
  birth_head_unit: b.birth_head_mm === null ? null : b.birth_head_unit,
});

/** The baby's profile: name, birth details and birth measurements. */
type Section = 'profile' | 'growth' | 'milestones' | 'health';

export function BabyPage() {
  const { baby, refreshBaby, units, toast } = useApp();
  const [draft, setDraft] = useState<Baby | null>(baby);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [section, setSection] = useState<Section>(() => {
    const v = load('ct.baby.section');
    return v === 'growth' || v === 'milestones' || v === 'health' ? v : 'profile';
  });
  const pickSection = (v: Section) => {
    setSection(v);
    savePref('ct.baby.section', v);
  };

  // Take the latest from the server unless there are unsaved edits. A unit
  // picked for an empty measurement isn't an edit (the server only keeps units
  // that come with a value).
  const dirty = !!draft && !!baby && JSON.stringify(norm(draft)) !== JSON.stringify(norm(baby));
  useEffect(() => {
    if (!dirty) setDraft(baby);
  }, [baby]);

  if (!draft) return <main class="page"><p class="loading">Loading…</p></main>;
  const set = (patch: Partial<Baby>) => setDraft({ ...draft, ...patch });
  const age = draft.birth_date ? ageText(draft.birth_date, today()) : null;

  async function save(e: Event) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api('/api/baby', { method: 'PUT', body: draft });
      await refreshBaby();
      poke();
      toast('Saved');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main class="page">
      <header class="page-head">
        <h1>{baby?.name || 'Baby'}</h1>
      </header>

      <section class="card baby-hero">
        <Art name="illustrations/mascot" class="baby-art" />
        <div>
          <p class="baby-age">{age ?? <Say t="Add a birth date to see {their} age" />}</p>
          {baby?.birth_weight_g && <p class="muted small">Born at {formatWeight(baby.birth_weight_g, units.weight_unit)}{baby.birth_length_mm ? `, ${formatLength(baby.birth_length_mm, units.length_unit)}` : ''}</p>}
        </div>
      </section>

      <Seg id="baby-section" label="Show" value={section} wide
        options={[{ value: 'profile', label: 'Profile' }, { value: 'growth', label: 'Growth' }, { value: 'milestones', label: 'Milestones' }, { value: 'health', label: 'Health' }]} onChange={pickSection} />

      {section === 'growth' && <GrowthSection />}
      {section === 'milestones' && <MilestonesSection />}
      {section === 'health' && <HealthSection />}
      {section === 'profile' && (
      <form class="card form" onSubmit={save}>
        <h2 class="h-icon"><Icon name="settings/profile" />Profile</h2>
        <label>
          Name
          <input id="baby-name" value={draft.name} onInput={(e) => set({ name: e.currentTarget.value })} autoCapitalize="words" />
        </label>
        <fieldset class="plain-fieldset">
          <legend>Growth charts for</legend>
          <Seg id="baby-sex" label="Growth charts for" value={draft.sex} wide
            options={[{ value: 'girl', label: 'A girl' }, { value: 'boy', label: 'A boy' }]}
            onChange={(sex) => set({ sex })} />
        </fieldset>
        <fieldset class="plain-fieldset">
          <legend>The app says</legend>
          <Seg id="baby-pronouns" label="The app says" value={draft.pronouns ?? pronounsOf(draft)} wide
            options={[{ value: 'she', label: 'She / her' }, { value: 'he', label: 'He / him' }, { value: 'they', label: 'They / them' }]}
            onChange={(pronouns) => set({ pronouns })} />
        </fieldset>
        <div class="row-2">
          <label>
            Born on
            <input id="baby-birth-date" type="date" value={draft.birth_date ?? ''} max={today()} onInput={(e) => set({ birth_date: e.currentTarget.value || null })} />
          </label>
          <label>
            At <span class="muted">(optional)</span>
            <input id="baby-birth-time" type="time" value={draft.birth_time ?? ''} onInput={(e) => set({ birth_time: e.currentTarget.value || null })} />
          </label>
        </div>

        <h3>At birth</h3>
        <WeightInput id="birth-weight" label="Weight" grams={draft.birth_weight_g} unit={draft.birth_weight_unit ?? units.weight_unit}
          onChange={(g, u) => set({ birth_weight_g: g, birth_weight_unit: u })} />
        <LengthInput id="birth-length" label="Length" mm={draft.birth_length_mm} unit={draft.birth_length_unit ?? units.length_unit}
          onChange={(mm, u) => set({ birth_length_mm: mm, birth_length_unit: u })} />
        <LengthInput id="birth-head" label="Head" mm={draft.birth_head_mm} unit={draft.birth_head_unit ?? units.length_unit}
          onChange={(mm, u) => set({ birth_head_mm: mm, birth_head_unit: u })} />

        {error && <p class="error">{error}</p>}
        <div class="form-actions">
          {dirty && <button type="button" class="btn" onClick={() => setDraft(baby)}>Undo changes</button>}
          <button class="btn btn-primary" disabled={busy || !dirty}>{busy ? 'Saving…' : dirty ? 'Save' : 'Saved'}</button>
        </div>
      </form>
      )}
    </main>
  );
}
