// The milk stash as pools. Fridge: Chilling (just pumped, joins the
// pitcher after an hour) and Chilled (the pitcher bottles pour from).
// Freezer: frozen bags, and bags Thawing in the fridge until marked Thawed.
// Each freezer bag says what it's for: feeding bags are the freezer
// total; bath, sick and other bags are listed as set aside.
// What's in each is worked out in shared/stash.ts from what's been logged.
import { useState } from 'preact/hooks';
import { useApp } from '../App';
import { Sheet } from './Sheet';
import { VolumeField, WhenField } from './Fields';
import { Icon } from '../icons';
import { clock, pretty, relLower, upcoming } from '../dates';
import { formatVolume, type VolumeUnit } from '../../shared/units.ts';
import { keyOfLocal } from '../../shared/calendar.ts';
import { LogError, PURPOSES, PURPOSE_LABEL, drinkable, newCid, validateBag, type Purpose, type StashBag } from '../../shared/log.ts';
import { CHILL_MIN, type Portion } from '../../shared/stash.ts';
import { useStash } from '../useStash';

type Mode = 'freeze' | 'toss' | 'adjust' | 'add' | null;
const day = (ms: number) => relLower(pretty(keyOfLocal(new Date(ms))));
const at = (ms: number) => `${day(ms)} ${clock(new Date(ms).toISOString())}`;
/** "Sick · cold", "Bath", "Feeding". */
const tagText = (b: Pick<StashBag, 'purpose' | 'note'>) => {
  const p = b.purpose ?? 'feed';
  return p !== 'feed' && b.note ? `${PURPOSE_LABEL[p]} · ${b.note}` : PURPOSE_LABEL[p];
};
const NOTE_LABEL: Partial<Record<Purpose, [string, string]>> = {
  sick: ['What illness', 'e.g. cold'],
  other: ['What it’s for', 'e.g. a milk bath for dry skin'],
  bath: ['Note (optional)', ''],
};

/** What a freezer bag is for, and a note for the set-aside kinds. */
function PurposeFields({ id, purpose, note, onPurpose, onNote }: { id: string; purpose: Purpose; note: string; onPurpose: (p: Purpose) => void; onNote: (n: string) => void }) {
  const nl = NOTE_LABEL[purpose];
  return (
    <>
      <div class="field">
        <span class="field-name">For</span>
        <div class="chips" role="group" aria-label="What this milk is for">
          {PURPOSES.map((p) => (
            <button type="button" key={p} class={`chip ${purpose === p ? 'on' : ''}`} aria-pressed={purpose === p} onClick={() => onPurpose(p)}>{PURPOSE_LABEL[p]}</button>
          ))}
        </div>
        {purpose !== 'feed' && <small class="muted">Set aside: not counted in the freezer total{drinkable(purpose) ? '' : ', and never poured into a bottle'}.</small>}
      </div>
      {nl && (
        <label>
          {nl[0]}
          <input id={id} type="text" value={note} maxLength={60} placeholder={nl[1]} onInput={(e) => onNote(e.currentTarget.value)} />
        </label>
      )}
    </>
  );
}

export function StashSheet({ onClose, onBottle }: { onClose: () => void; onBottle: (from: 'pool' | string) => void }) {
  const { log, send, toast, units } = useApp();
  const now = Date.now();
  const s = useStash();
  const [mode, setMode] = useState<Mode>(null);
  const [ml, setMl] = useState<number | null>(null);
  const [unit, setUnit] = useState<VolumeUnit>(units.volume_unit);
  const [place, setPlace] = useState<'fridge' | 'freezer'>('fridge');
  const [when, setWhen] = useState<string | null>(null);
  const [purpose, setPurpose] = useState<Purpose>('feed');
  const [note, setNote] = useState('');
  const [tagging, setTagging] = useState<{ cid: string; purpose: Purpose; note: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const v = (x: number) => formatVolume(x, units.volume_unit);
  const of = (pool: Portion['pool']) => s.portions.filter((p) => p.pool === pool);
  const chilled = of('chilled');
  const thawedIn = chilled.filter((p) => p.thawed);
  const nextLimit = chilled[0]?.limitAt;

  function open(m: Mode) {
    setMode(mode === m ? null : m);
    setMl(m === 'adjust' ? s.fridge : null);
    setPurpose('feed');
    setNote('');
    setError(null);
  }

  /** Adds a stash row, with Undo. */
  function addRow(row: Record<string, unknown>, said: string) {
    const bag = validateBag({ client_id: newCid(), amount_unit: unit, ...row });
    send({ id: newCid(), type: 'bag-create', bag });
    toast(said, { label: 'Undo', run: () => send({ id: newCid(), type: 'bag-delete', cid: bag.client_id }) });
  }

  const tagged = () => ({ purpose, note: purpose === 'feed' ? null : note.trim() || null });

  function submit(e: Event) {
    e.preventDefault();
    try {
      const nowIso = new Date().toISOString();
      if ((mode === 'freeze' || mode === 'toss') && ml && ml > s.fridge + 1) throw new LogError(`Only ${v(s.fridge)} is in the fridge`);
      if (mode === 'freeze') {
        if (!ml) throw new LogError('Add how much to freeze');
        addRow({ place: 'freezer', from_pool: 1, poured_at: nowIso, pumped_at: s.pitcherSince ?? nowIso, amount_ml: ml, ...tagged() }, `${v(ml)} frozen${purpose === 'feed' ? '' : ` · ${PURPOSE_LABEL[purpose].toLowerCase()}`}`);
      } else if (mode === 'toss') {
        addRow({ kind: 'toss', pumped_at: nowIso, amount_ml: ml }, `${v(ml ?? 0)} tossed`);
      } else if (mode === 'adjust') {
        if (ml === null) throw new LogError('Add how much is in the fridge');
        const diff = ml - s.fridge;
        if (Math.abs(diff) < 1) throw new LogError('That’s already the fridge total');
        if (diff < 0) addRow({ kind: 'toss', pumped_at: nowIso, amount_ml: -diff, note: 'Adjusted' }, `Fridge set to ${v(ml)}`);
        // Milk found: count it as chilled (it's in the pitcher already).
        else addRow({ place: 'fridge', pumped_at: new Date(Date.now() - (CHILL_MIN + 1) * 60_000).toISOString(), amount_ml: diff, note: 'Adjusted' }, `Fridge set to ${v(ml)}`);
      } else if (mode === 'add') {
        addRow({ place, pumped_at: when ?? nowIso, amount_ml: ml, ...(place === 'freezer' ? tagged() : {}) }, place === 'fridge' ? 'Added to the fridge' : 'Bag added to the freezer');
      }
      setMode(null);
      setMl(null);
      setError(null);
    } catch (err) {
      setError(err instanceof LogError ? err.message : String(err));
    }
  }

  const patch = (b: StashBag, p: Partial<StashBag>, said: string, undo: Partial<StashBag>) => {
    send({ id: newCid(), type: 'bag-update', cid: b.client_id, patch: p });
    toast(said, { label: 'Undo', run: () => send({ id: newCid(), type: 'bag-update', cid: b.client_id, patch: undo }) });
  };
  const thaw = (b: StashBag) => patch(b, { thaw_started_at: new Date().toISOString() }, 'Thawing in the fridge', { thaw_started_at: null });
  const thawed = (b: StashBag) => patch(b, { thawed_at: new Date().toISOString() }, 'Thawed: in the pitcher', { thawed_at: null });
  const spend = (p: Portion) => patch(p.bag, { spent_at: new Date().toISOString() }, `Used: ${v(p.left)} ${PURPOSE_LABEL[p.bag.purpose].toLowerCase()} milk`, { spent_at: null });
  function saveTag(e: Event) {
    e.preventDefault();
    if (!tagging) return;
    const b = s.portions.find((p) => p.bag.client_id === tagging.cid)?.bag;
    if (!b) return setTagging(null);
    const next = { purpose: tagging.purpose, note: tagging.purpose === 'feed' ? null : tagging.note.trim() || null };
    patch(b, next, next.purpose === 'feed' ? 'Back to feeding' : `Set aside: ${tagText(next)}`, { purpose: b.purpose, note: b.note });
    setTagging(null);
  }
  const frozenFeed = of('frozen').filter((p) => !p.aside);
  const frozenAside = of('frozen').filter((p) => p.aside);
  const bagRow = (p: Portion, first: boolean) => (
    <li key={p.bag.client_id} class="bag-item">
      <div class="bag-main">
        <span class="bag-text">
          <span><b>{v(p.left)}</b>{first && <span class="tag">thaw first</span>}</span>
          {p.expired ? <span class="tag tag-bad">past 12 months</span> : p.aside !== 'bath' && p.aside !== 'other' && now > p.limitAt && <span class="tag tag-warn">past 6 months</span>}
          <small class="muted">Pumped {day(Date.parse(p.bag.pumped_at))}{p.bag.from_pool ? ' · from the pitcher' : ''}</small>
        </span>
        {drinkable(p.bag.purpose ?? 'feed')
          ? <button type="button" class="btn btn-sm" onClick={() => thaw(p.bag)}><Icon name="options/thawing" />Thaw</button>
          : <button type="button" class="btn btn-sm" onClick={() => spend(p)}><Icon name="actions/check" />Used</button>}
        <button type="button" class="icon-btn icon-btn-sm" onClick={() => remove(p.bag)} aria-label="Remove this bag"><Icon name="actions/delete" /></button>
      </div>
      <button type="button" class={`bag-purpose ${p.aside ? 'is-aside' : ''}`} aria-expanded={tagging?.cid === p.bag.client_id}
        onClick={() => setTagging(tagging?.cid === p.bag.client_id ? null : { cid: p.bag.client_id, purpose: p.bag.purpose ?? 'feed', note: p.bag.note ?? '' })}>
        For: <b>{tagText(p.bag)}</b> <span class="muted">· change</span>
      </button>
      {tagging?.cid === p.bag.client_id && (
        <form class="form bag-tag-form" onSubmit={saveTag}>
          <PurposeFields id={`tag-note-${p.bag.client_id}`} purpose={tagging.purpose} note={tagging.note}
            onPurpose={(x) => setTagging({ ...tagging, purpose: x })} onNote={(n) => setTagging({ ...tagging, note: n })} />
          <div class="form-actions">
            <button type="button" class="btn" onClick={() => setTagging(null)}>Cancel</button>
            <button class="btn btn-primary btn-grow">Save</button>
          </div>
        </form>
      )}
    </li>
  );
  const remove = (b: StashBag) => {
    send({ id: newCid(), type: 'bag-delete', cid: b.client_id });
    toast('Bag removed', { label: 'Undo', run: () => send({ id: newCid(), type: 'bag-restore', cid: b.client_id }) });
  };

  const form = mode && (
    <form class="form stash-form" onSubmit={submit}>
      {mode === 'add' && (
        <div class="icon-choices">
          {(['fridge', 'freezer'] as const).map((p) => (
            <button type="button" key={p} class={`icon-choice ${place === p ? 'on' : ''}`} aria-pressed={place === p} onClick={() => setPlace(p)}>
              <Icon name={`options/${p}`} />{p === 'fridge' ? 'Fridge' : 'Freezer bag'}
            </button>
          ))}
        </div>
      )}
      <VolumeField id="stash-amount" unit={unit} ml={ml} onChange={(m, u) => { setMl(m); setUnit(u); }}
        label={mode === 'freeze' ? 'How much to freeze, from the pitcher' : mode === 'toss' ? 'How much to toss from the fridge' : mode === 'adjust' ? 'How much is in the fridge, all told' : 'How much'} />
      {mode === 'add' && <WhenField id="stash-when" label="Pumped" value={when} onChange={setWhen} />}
      {(mode === 'freeze' || (mode === 'add' && place === 'freezer')) && (
        <PurposeFields id="stash-note" purpose={purpose} note={note} onPurpose={setPurpose} onNote={setNote} />
      )}
      {error && <p class="error">{error}</p>}
      <div class="form-actions">
        <button type="button" class="btn" onClick={() => setMode(null)}>Cancel</button>
        <button class="btn btn-primary btn-grow">{mode === 'freeze' ? 'Freeze' : mode === 'toss' ? 'Toss' : mode === 'adjust' ? 'Set the fridge total' : 'Add'}</button>
      </div>
    </form>
  );

  return (
    <Sheet title="Milk stash" onClose={onClose}>
      <div class="stash-totals">
        <span class="stash-total"><Icon name="options/fridge" /><b>{v(s.fridge)}</b><small>fridge</small></span>
        <span class="stash-total"><Icon name="options/freezer" /><b>{v(s.freezer)}</b><small>freezer, for feeding</small></span>
      </div>
      {(s.aside?.ml ?? 0) > 0 && (
        <p class="muted small stash-aside">
          Also set aside in the freezer: <b>{v(s.aside.ml)}</b>
          {' · '}{(['bath', 'sick', 'other'] as const).filter((k) => s.aside[k] > 0).map((k) => `${PURPOSE_LABEL[k].toLowerCase()} ${v(s.aside[k])}`).join(' · ')}
        </p>
      )}

      {s.expiredMl > 0 && (
        <p class="stash-alert is-bad">
          <span><b>{v(s.expiredMl)}</b> in the fridge is past its limit.</span>
          <button type="button" class="btn btn-sm" onClick={() => addRow({ kind: 'toss', pumped_at: new Date().toISOString(), amount_ml: s.expiredMl, note: 'Past its limit' }, `${v(s.expiredMl)} tossed`)}>Toss it</button>
        </p>
      )}
      {s.soon && <p class="stash-alert"><span>Use <b>{v(s.soon.ml)}</b> by {upcoming(s.soon.at)}.</span></p>}

      <section class="stash-section" aria-label="Fridge">
        <h3 class="h-icon"><Icon name="options/fridge" />Fridge</h3>
        <div class="pool-row">
          <span class="pool-text">
            <b>Chilled · {v(s.ml.chilled)}</b>
            <small class="muted">
              {s.pitcherSince ? <>Oldest from {at(Date.parse(s.pitcherSince!))} · use by {upcoming(nextLimit!)}</> : chilled.length ? <>Use by {upcoming(nextLimit!)}</> : 'Empty'}
              {thawedIn.length > 0 && <> · includes {v(thawedIn.reduce((a, p) => a + p.left, 0))} thawed</>}
            </small>
          </span>
          <button type="button" class="btn btn-sm btn-primary" onClick={() => onBottle('pool')} disabled={s.fridge <= 0}>Bottle</button>
        </div>
        {of('chilling').map((p) => (
          <div key={p.bag.client_id} class="pool-row is-sub">
            <Icon name="options/chilling" />
            <span class="pool-text">
              <b>Chilling · {v(p.left)}</b>
              <small class="muted">Pumped {clock(p.bag.pumped_at)} · in the pitcher at {clock(new Date(Date.parse(p.bag.pumped_at) + CHILL_MIN * 60_000).toISOString())}</small>
            </span>
          </div>
        ))}
        <div class="stash-actions">
          <button type="button" class={`chip ${mode === 'freeze' ? 'on' : ''}`} onClick={() => open('freeze')} disabled={s.fridge <= 0}><Icon name="options/freezer" />Freeze some</button>
          <button type="button" class={`chip ${mode === 'toss' ? 'on' : ''}`} onClick={() => open('toss')} disabled={s.fridge <= 0}><Icon name="actions/delete" />Toss</button>
          <button type="button" class={`chip ${mode === 'adjust' ? 'on' : ''}`} onClick={() => open('adjust')}><Icon name="actions/edit" />Adjust</button>
        </div>
        {mode && mode !== 'add' && form}
      </section>

      {of('thawing').length > 0 && (
        <section class="stash-section" aria-label="Thawing">
          <h3 class="h-icon"><Icon name="options/thawing" />Thawing in the fridge</h3>
          <ul class="bag-list">
            {of('thawing').map((p) => (
              <li key={p.bag.client_id}>
                <span class="bag-text">
                  <b>{v(p.left)}</b>
                  <small class="muted">{p.bag.purpose === 'sick' ? `${tagText(p.bag)} · ` : ''}Since {at(Date.parse(p.bag.thaw_started_at!))} · pumped {day(Date.parse(p.bag.pumped_at))}</small>
                </span>
                <button type="button" class="btn btn-sm btn-primary" onClick={() => thawed(p.bag)}>Thawed</button>
                <button type="button" class="btn btn-sm" onClick={() => onBottle(p.bag.client_id)}>Bottle</button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section class="stash-section" aria-label="Freezer">
        <h3 class="h-icon"><Icon name="options/freezer" />Freezer</h3>
        {frozenFeed.length === 0 ? <p class="muted small">No frozen bags for feeding.</p> : (
          <ul class="bag-list">{frozenFeed.map((p, i) => bagRow(p, i === 0))}</ul>
        )}
        {frozenAside.length > 0 && (
          <>
            <h4 class="stash-sub">Set aside <small class="muted">not in the total</small></h4>
            <ul class="bag-list">{frozenAside.map((p) => bagRow(p, false))}</ul>
          </>
        )}
      </section>

      {mode === 'add' ? form : (
        <button type="button" class="btn" onClick={() => open('add')}><Icon name="actions/plus" />Add milk by hand</button>
      )}
      <p class="muted small center">Fresh milk keeps 4 days in the fridge, thawed milk 24 hours. Frozen is best within 6 months (12 at most).</p>
    </Sheet>
  );
}
