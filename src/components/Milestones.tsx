// Milestones on the Baby tab: Newborn firsts (the cord), then the CDC
// checklist by age, the age they're at open first (Newborn too, under 2 months). Tap one to say when they reached it, add a note and photos. Milestones
// with an Ellie sticker show it once reached (it also appears in the month
// calendar and the picture book).
import { useEffect, useRef, useState } from 'preact/hooks';
import { api } from '../api';
import { Say, useApp } from '../App';
import { poke } from '../sync';
import { Sheet } from './Sheet';
import { Celebrate } from './Celebrate';
import { Photo, PhotoViewer, uploadPhoto } from './Photo';
import { Art, Icon } from '../icons';
import { pretty, relLower, today } from '../dates';
import { monthsBetween } from '../../shared/age.ts';
import { DOMAIN_LABEL, MILESTONES, MILESTONE_AGES, NEWBORN, currentAge, type Domain, type Milestone, type MilestoneRecord } from '../../shared/milestones.ts';
import { STICKERS, ageLabel } from '../../shared/stickers.ts';
import { newCid } from '../../shared/log.ts';

export interface MilestonePhoto { client_id: string; milestone_key: string; photo_key: string; created_at: string }
const hasSticker = new Set(STICKERS.map((s) => s.key));

export function useMilestones() {
  const { milestonesVersion } = useApp();
  const [data, setData] = useState<{ milestones: MilestoneRecord[]; photos: MilestonePhoto[] } | null>(null);
  const load = () => api<{ milestones: MilestoneRecord[]; photos: MilestonePhoto[] }>('/api/milestones').then(setData).catch(() => setData((d) => d ?? { milestones: [], photos: [] }));
  useEffect(() => {
    load();
  }, [milestonesVersion]);
  const reached = new Map((data?.milestones ?? []).filter((m) => m.achieved_on).map((m) => [m.key, m]));
  return { data, reached, reload: load };
}

export function MilestonesSection() {
  const { baby } = useApp();
  const { data, reached, reload } = useMilestones();
  const [open, setOpen] = useState<Milestone | null>(null);
  const [burst, setBurst] = useState(0);
  const ageMonths = baby?.birth_date ? monthsBetween(baby.birth_date, today()) + 0.01 : 0;
  const now = currentAge(ageMonths);
  if (!data) return <p class="loading">Loading milestones…</p>;

  return (
    <>
      <section class="card milestone-intro">
        <p>
          Newborn firsts, then the CDC’s milestone checklists by age. Most children reach these by the age shown; tap one when <Say t="{name}" /> does.
          {' '}Every baby grows at their own pace, and the CDC suggests talking with your pediatrician if you’re ever concerned.
        </p>
        <p class="muted small">Reached {reached.size} of {MILESTONES.length} · {STICKERS.filter((s) => reached.has(s.key)).length} of {STICKERS.length} stickers</p>
      </section>

      {MILESTONE_AGES.map((age) => {
        const list = MILESTONES.filter((m) => m.months === age);
        const done = list.filter((m) => reached.has(m.key)).length;
        const earned = STICKERS.filter((s) => s.months === age && reached.has(s.key));
        return (
          <details key={age} class="card milestone-age" open={age === now || (age === NEWBORN && ageMonths < 2)}>
            <summary>
              <span class="milestone-age-title">
                <b>{ageLabel(age)}</b>
                {age === now && <span class="tag">now</span>}
              </span>
              <span class="milestone-progress" aria-label={`${done} of ${list.length} reached`}>
                {earned.map((s) => <Art key={s.key} name={`stickers/${s.key}`} class="sticker-xs" />)}
                <span>{done}/{list.length}</span>
              </span>
            </summary>
            {(Object.keys(DOMAIN_LABEL) as Domain[]).map((d) => {
              const items = list.filter((m) => m.domain === d);
              if (!items.length) return null;
              return (
                <div key={d} class="milestone-domain">
                  <h3>{DOMAIN_LABEL[d]}</h3>
                  <ul class="milestone-list">
                    {items.map((m) => {
                      const r = reached.get(m.key);
                      const photos = data.photos.filter((p) => p.milestone_key === m.key).length;
                      return (
                        <li key={m.key}>
                          <button type="button" class={`milestone-row ${r ? 'is-done' : ''}`} onClick={() => setOpen(m)}>
                            <span class="milestone-check" aria-hidden="true">{r && <Icon name="actions/check" />}</span>
                            <span class="milestone-text">
                              <span><Say t={m.text} /></span>
                              {r && <small class="muted">{relLower(pretty(r.achieved_on!))}{photos ? ` · ${photos} ${photos === 1 ? 'photo' : 'photos'}` : ''}{r.note ? ` · ${r.note}` : ''}</small>}
                            </span>
                            {hasSticker.has(m.key) && <Art name={`stickers/${m.key}`} class={`sticker-sm ${r ? '' : 'is-locked'}`} alt="" />}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })}
          </details>
        );
      })}

      <p class="muted small center">From the CDC’s “Learn the Signs. Act Early.” checklists (2022), cdc.gov/actearly.</p>

      {open && (
        <MilestoneSheet milestone={open} record={data.milestones.find((x) => x.key === open.key) ?? null}
          photos={data.photos.filter((p) => p.milestone_key === open.key)}
          onClose={() => setOpen(null)} onChanged={reload} onReached={() => setBurst((n) => n + 1)} />
      )}
      <Celebrate trigger={burst} />
    </>
  );
}

function MilestoneSheet({ milestone, record, photos, onClose, onChanged, onReached }: {
  milestone: Milestone; record: MilestoneRecord | null; photos: MilestonePhoto[]; onClose: () => void; onChanged: () => void; onReached: () => void;
}) {
  const { toast } = useApp();
  const wasReached = !!record?.achieved_on;
  const [reachedOn, setReachedOn] = useState<string | null>(record?.achieved_on ?? null);
  const [note, setNote] = useState(record?.note ?? '');
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [big, setBig] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const sticker = STICKERS.find((s) => s.key === milestone.key);

  async function save(e: Event) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api(`/api/milestones/${milestone.key}`, { method: 'PUT', body: { achieved_on: reachedOn, note } });
      onChanged();
      poke();
      if (reachedOn && !wasReached) {
        onReached();
        toast(sticker ? 'Milestone reached · sticker earned!' : 'Milestone reached!');
      } else toast('Saved');
      onClose();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function addPhotos(files: FileList | null) {
    if (!files?.length) return;
    setError(null);
    for (const f of Array.from(files)) {
      setUploading((n) => n + 1);
      try {
        const key = await uploadPhoto(f);
        await api(`/api/milestones/${milestone.key}/photos`, { body: { client_id: newCid(), photo_key: key } });
        onChanged();
        poke();
      } catch (err: any) {
        setError(err.message);
      } finally {
        setUploading((n) => n - 1);
      }
    }
    if (file.current) file.current.value = '';
  }

  async function removePhoto(p: MilestonePhoto) {
    try {
      await api(`/api/milestone-photos/${p.client_id}`, { method: 'DELETE' });
      onChanged();
      poke();
      toast('Photo removed', { label: 'Undo', run: () => api(`/api/milestone-photos/${p.client_id}/restore`, { method: 'POST' }).then(() => { onChanged(); poke(); }) });
    } catch (err: any) {
      setError(err.message);
    }
  }

  return (
    <Sheet title={ageLabel(milestone.months)} onClose={onClose}>
      <form class="form milestone-sheet" onSubmit={save}>
        {sticker && <Art name={`stickers/${sticker.key}`} class={`sticker-big ${reachedOn ? '' : 'is-locked'}`} alt={sticker.label} />}
        <p class="milestone-big-text"><Say t={milestone.text} /></p>
        <p class="muted small center">{DOMAIN_LABEL[milestone.domain]}</p>

        <label class="switch-row">
          <span><b><Say t="{Name} did this" /></b></span>
          <span class="switch"><input id="milestone-reached" type="checkbox" checked={!!reachedOn} onChange={(e) => setReachedOn(e.currentTarget.checked ? record?.achieved_on ?? today() : null)} /><span aria-hidden="true" /></span>
        </label>
        {reachedOn && (
          <label>
            {milestone.domain === 'firsts' ? 'When' : 'First time'}
            <input id="milestone-date" type="date" value={reachedOn} max={today()} onInput={(e) => setReachedOn(e.currentTarget.value || today())} />
          </label>
        )}
        <label>
          Note <span class="muted">(optional)</span>
          <textarea id="milestone-note" rows={2} value={note} onInput={(e) => setNote(e.currentTarget.value)} maxLength={1000} placeholder={milestone.domain === 'firsts' ? 'Anything you want to remember…' : 'Where, who saw it, what set it off…'} />
        </label>

        <div class="field">
          <span class="field-name">Photos</span>
          <div class="photo-grid">
            {photos.map((p) => (
              <div key={p.client_id} class="photo-tile">
                <Photo photoKey={p.photo_key} alt="" onClick={() => setBig(p.photo_key)} />
                <button type="button" class="photo-remove" onClick={() => removePhoto(p)} aria-label="Remove this photo"><Icon name="actions/close" /></button>
              </div>
            ))}
            {Array.from({ length: uploading }, (_, i) => <span key={`u${i}`} class="photo photo-loading" aria-label="Uploading" />)}
            <label class="photo-add">
              <Icon name="actions/photo" />
              <span>Add</span>
              <input ref={file} id="milestone-photos" type="file" accept="image/*" multiple onChange={(e) => addPhotos(e.currentTarget.files)} />
            </label>
          </div>
        </div>

        {error && <p class="error">{error}</p>}
        <button class="btn btn-primary btn-big" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
      </form>
      {big && (
        <PhotoViewer photoKey={big} onClose={() => setBig(null)} />
      )}
    </Sheet>
  );
}
