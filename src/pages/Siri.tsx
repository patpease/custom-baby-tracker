// Settings → Siri Shortcuts. Each parent makes a key (it can only log quick
// entries and read the status) and builds a few Shortcuts with it, following
// the steps here. Then: "Hey Siri, log a bottle".
import { useState } from 'preact/hooks';
import { api } from '../api';
import { useApp } from '../App';
import { href } from '../router';
import { Icon } from '../icons';
import { useHealth } from '../components/Health';

const URL_ = `${location.origin}/api/quick`;

interface Recipe { name: string; say: string; ask?: { type: 'Number' | 'Text'; prompt: string }; fields?: [string, 'Text' | 'Number', string][]; get?: boolean }

export function SiriPage() {
  const { baby, units, settings, caregivers, me, toast } = useApp();
  const [key, setKey] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const name = baby?.name || 'Baby';
  const who = caregivers.find((c) => c.id === me)?.name ?? 'you';
  const feeder = settings.feeding_parent === 'any' ? null : caregivers.find((c) => c.role === settings.feeding_parent)?.name;
  // One "Log …" Shortcut per active medicine, named after it.
  const meds = (useHealth().data?.medicines ?? []).filter((m) => m.active);
  const unitWord = units.volume_unit === 'oz' ? 'ounces' : 'milliliters';

  const RECIPES: Recipe[] = [
    { name: 'Log a bottle', say: 'Log a bottle', ask: { type: 'Number', prompt: `How many ${unitWord}?` }, fields: [['what', 'Text', 'bottle'], ['amount', 'Number', 'Provided Input']] },
    { name: 'Log a diaper', say: 'Log a diaper', ask: { type: 'Text', prompt: 'Wet, dirty or both?' }, fields: [['what', 'Text', 'diaper'], ['diaper', 'Text', 'Provided Input']] },
    { name: 'Log pumping', say: 'Log pumping', ask: { type: 'Number', prompt: `How many ${unitWord}, both sides?` }, fields: [['what', 'Text', 'pump'], ['amount', 'Number', 'Provided Input']] },
    ...(settings.show_sleep ? [
      { name: `${name}’s asleep`, say: `${name}’s asleep`, fields: [['what', 'Text', 'asleep']] },
      { name: `${name} woke up`, say: `${name} woke up`, fields: [['what', 'Text', 'woke']] },
    ] as Recipe[] : []),
    ...meds.map((m): Recipe => ({ name: `Log ${m.name}`, say: `Log ${m.name}`, fields: [['what', 'Text', 'medicine'], ['name', 'Text', m.name]] })),
    { name: `How’s ${name}`, say: `How’s ${name}`, get: true },
  ];

  async function makeKey() {
    setBusy(true);
    try {
      setKey((await api<{ key: string }>('/api/shortcut-key', { method: 'POST' })).key);
    } catch (e: any) {
      toast(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function copy(text: string, what: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast(`${what} copied`);
    } catch {
      toast('Couldn’t copy. Press and hold to select it instead.');
    }
  }

  return (
    <main class="page siri-page">
      <header class="page-head">
        <a class="icon-btn" href={href({ name: 'settings' })} aria-label="Back to Settings"><Icon name="actions/back" /></a>
        <h1>Siri Shortcuts</h1>
      </header>

      <section class="card">
        <p>Log without opening the app: <b>“Hey Siri, log a bottle.”</b> Siri asks how much, saves it as {who}, and says it back.</p>
        <p class="muted small">Each Shortcut uses a key that can only log bottles, pumping, diapers, {settings.show_sleep ? 'sleep ' : ''}and medicines and say how {name} is doing. It shows under Connected phones in Settings, where you can disconnect it.</p>
      </section>

      <section class="card">
        <h2 class="h-icon"><span class="step-no">1</span>Make your key</h2>
        {key ? (
          <>
            <p class="muted small">Copy it now; it’s only shown once. You’ll paste it into each Shortcut’s Authorization header.</p>
            <code class="siri-key">Bearer {key}</code>
            <button class="btn btn-primary" onClick={() => copy(`Bearer ${key}`, 'Key')}><Icon name="actions/check" />Copy key</button>
          </>
        ) : (
          <>
            <p class="muted small">Making a new key replaces {who}’s old one, so older Shortcuts stop working until you paste the new key in.</p>
            <button class="btn btn-primary" onClick={makeKey} disabled={busy}>{busy ? 'Making…' : 'Make a key'}</button>
          </>
        )}
      </section>

      <section class="card">
        <h2 class="h-icon"><span class="step-no">2</span>Build the Shortcuts</h2>
        <p class="muted small">In the Shortcuts app, tap <b>+</b> for each one. Its name is what you say to Siri.</p>
        <button class="btn btn-sm" onClick={() => copy(URL_, 'Address')}>Copy the address</button>
        {RECIPES.map((r) => (
          <details key={r.name} class="siri-recipe">
            <summary><Icon name="settings/siri" />“{r.say}”</summary>
            <ol>
              <li>Name the Shortcut <b>{r.name}</b>.</li>
              {r.ask && <li>Add <b>Ask for Input</b>. Input: <b>{r.ask.type}</b>. Prompt: <b>{r.ask.prompt}</b></li>}
              <li>Add <b>Get Contents of URL</b>. URL: <code>{URL_}</code></li>
              <li>
                Tap the arrow to show more. {r.get ? <>Method: <b>GET</b>.</> : <>Method: <b>POST</b>.</>} Under <b>Headers</b>, add <b>Authorization</b> with your key (it starts “Bearer”).
              </li>
              {r.fields && (
                <li>
                  Request Body: <b>JSON</b>. Add these fields:
                  <ul>
                    {r.fields.map(([k, type, v]) => (
                      <li key={k}><b>{type}</b> · <code>{k}</code> = {v === 'Provided Input' ? <i>Provided Input</i> : <code>{v}</code>}</li>
                    ))}
                  </ul>
                </li>
              )}
              <li>Add <b>Speak Text</b> with <i>Contents of URL</i>.</li>
            </ol>
          </details>
        ))}
      </section>

      <section class="card">
        <h2 class="h-icon"><span class="step-no">3</span>Try it</h2>
        <p class="muted small">Say “Hey Siri, log a bottle.” The entry shows on both phones within a few seconds, tagged {who}{feeder ? ` (pumping is always ${feeder})` : ''}. Times are now; to log something earlier, use the app.</p>
      </section>
    </main>
  );
}
