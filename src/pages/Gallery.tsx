import { Say, useFriend } from '../App';
import { useState } from 'preact/hooks';
import { artUrl, Icon } from '../icons';
import { href } from '../router';
import { Seg } from '../components/Seg';
import { Sheet } from '../components/Sheet';
import { STICKERS, STICKER_AGES, ageLabel } from '../../shared/stickers.ts';
import { useMilestones } from '../components/Milestones';
import { pretty } from '../dates';

/** The scenes, and where each one shows up in the app. */
const SCENES = [
  { name: 'pond', title: 'Asleep by the pond', where: 'Today, before anything is logged' },
  { name: 'hilltop', title: 'Up on the hill', where: 'Reports, before there’s anything to chart' },
  { name: 'home', title: 'Home sweet home', where: 'Connecting a phone' },
  { name: 'platform', title: 'Waiting for the train', where: 'When the phone is offline' },
  { name: 'spilled-milk', title: 'Spilled milk', where: 'When something goes wrong' },
] as const;

const FAMILY = [
  { name: 'illustrations/mascot', title: '' },  // the friend's name, filled in below
  { name: 'avatars/a', title: 'Caregiver 1' },
  { name: 'avatars/b', title: 'Caregiver 2' },
];

const CONFETTI = [
  { name: 'celebrate/star', title: 'Star' },
  { name: 'celebrate/heart', title: 'Heart' },
  { name: 'celebrate/treat', title: '' },       // the friend's treat
  { name: 'celebrate/leaf', title: 'Maple leaf' },
];

interface Open { src: string; title: string; note?: string; wide?: boolean }

const prefersDark = () => {
  try {
    return matchMedia('(prefers-color-scheme: dark)').matches;
  } catch {
    return false;
  }
};

/** Settings → the friend's picture book (Ellie's, Leo's…): every piece of art in the app, to enjoy any time. */
export function GalleryPage() {
  const [night, setNight] = useState(prefersDark);
  const [open, setOpen] = useState<Open | null>(null);
  const scene = (n: string) => artUrl(`illustrations/${n}${night ? '-dark' : ''}`)!;
  const { reached } = useMilestones();
  const friend = useFriend();
  const title = (f: { name: string; title: string }) => f.title || (f.name === 'celebrate/treat' ? friend.treat : friend.name);

  return (
    <main class="page">
      <header class="page-head">
        <a class="icon-btn" href={href({ name: 'settings' })} aria-label="Back to Settings"><Icon name="actions/back" /></a>
        <h1>{friend.name}’s picture book</h1>
      </header>

      <section class="card gallery-section">
        <div class="gallery-head">
          <h2>Scenes</h2>
          <Seg id="scene-time" label="Show scenes by" value={night ? 'night' : 'day'}
            options={[{ value: 'day', label: 'Day' }, { value: 'night', label: 'Night' }]}
            onChange={(v) => setNight(v === 'night')} />
        </div>
        <ul class="scene-list">
          {SCENES.map((s) => (
            <li key={s.name}>
              <button type="button" class="art-btn" onClick={() => setOpen({ src: scene(s.name), title: s.title, note: s.where, wide: true })}>
                <img class="scene" src={scene(s.name)} alt={s.title} />
                <span><b>{s.title}</b><small class="muted">{s.where}</small></span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section class="card gallery-section">
        <h2>Milestone stickers</h2>
        <p class="muted small">One for the cord falling off, and one for each of 30 milestones from the CDC’s checklists. <Say t="Each is earned when {they reach} that milestone (Baby → Milestones)." /></p>
        {STICKER_AGES.map((m) => (
          <div key={m}>
            <h3>{ageLabel(m)}</h3>
            <ul class="sticker-grid">
              {STICKERS.filter((s) => s.months === m).map((s) => (
                <li key={s.key}>
                  <button type="button" class="art-btn" onClick={() => setOpen({ src: artUrl(`stickers/${s.key}`)!, title: s.label, note: ageLabel(m) })}>
                    <img src={artUrl(`stickers/${s.key}`)!} alt="" class="sticker" />
                    <small>{s.label}</small>
                    {reached.get(s.key)?.achieved_on && <span class="tag">Earned {pretty(reached.get(s.key)!.achieved_on!)}</span>}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>

      <section class="card gallery-section">
        <h2>The family</h2>
        <ul class="sticker-grid">
          {FAMILY.map((f) => (
            <li key={f.name}>
              <button type="button" class="art-btn" onClick={() => setOpen({ src: artUrl(f.name)!, title: title(f) })}>
                <img src={artUrl(f.name)!} alt="" class="sticker" />
                <small>{title(f)}</small>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section class="card gallery-section">
        <h2>Confetti</h2>
        <p class="muted small">The little burst for happy moments.</p>
        <ul class="confetti-row">
          {CONFETTI.map((c) => (
            <li key={c.name}><img src={artUrl(c.name)!} alt={title(c)} /></li>
          ))}
        </ul>
      </section>

      {open && (
        <Sheet title={open.title} onClose={() => setOpen(null)}>
          <img class={open.wide ? 'gallery-big scene' : 'gallery-big'} src={open.src} alt={open.title} />
          {open.note && <p class="muted center">{open.note}</p>}
        </Sheet>
      )}
    </main>
  );
}
