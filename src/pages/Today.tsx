import { useEffect, useMemo, useState } from 'preact/hooks';
import { Say, useApp, useFriend } from '../App';
import { Art, Icon, avatarName } from '../icons';
import { href } from '../router';
import { agoText, clock, dayStart, durText, today, upcoming } from '../dates';
import { sleepBetween, sleepNow } from '../../shared/sleep.ts';
import { ageText } from '../../shared/age.ts';
import { formatVolume } from '../../shared/units.ts';
import { summarize, type Kind, type LogEvent, type StashBag } from '../../shared/log.ts';
import { KIND, eventText, eventTime, logKinds } from '../kinds';
import { EntrySheet } from '../components/EntrySheet';
import { StashSheet } from '../components/StashSheet';
import { useStash } from '../useStash';
import { TimerCard } from '../components/TimerCard';
import { TargetProgress, useTarget, useTargetBurst } from '../components/Target';
import { Celebrate } from '../components/Celebrate';
import { MedicineCards } from '../components/Health';
import { poke } from '../sync';
import { FeverAlert, TempSheet, VisitCard, VisitSheet, useCare } from '../components/Care';
import type { Temp, Visit } from '../../shared/care.ts';

type Open = { kind: Kind; existing?: LogEvent; stashCid?: string } | { stash: true } | { temp: Temp | 'new' } | { visit: Visit | { well_key: string } } | null;

/** The Log screen: the numbers you check most, live timers, big buttons, today's list. */
export function TodayPage() {
  const { baby, log, units, settings, caregivers } = useApp();
  const friend = useFriend();
  const [open, setOpen] = useState<Open>(null);
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 30_000);
    return () => clearInterval(t);
  }, []);

  const age = baby?.birth_date ? ageText(baby.birth_date, today()) : null;
  const start = dayStart();
  const s = useMemo(() => summarize(log.log.events, log.log.bags, start), [log.log, start]);
  const pools = useStash();
  const live = log.log.events.filter((e) => !e.deleted);
  const running = live.filter((e) => e.running);
  const done = live.filter((e) => !e.running).sort((a, b) => b.started_at.localeCompare(a.started_at));
  const todays = done.filter((e) => Date.parse(e.started_at) >= start);
  const yesterday = done.filter((e) => Date.parse(e.started_at) < start && Date.parse(e.started_at) >= start - 86_400_000);
  const v = (ml: number) => formatVolume(ml, units.volume_unit);
  const roleOf = (id: number | null) => caregivers.find((c) => c.id === id)?.role;

  const care = useCare();
  const target = useTarget();
  const burst = useTargetBurst(s.fedTodayMl, target, today(), log.loaded);
  const buttons = logKinds(settings);
  const now = Date.now();
  const sleep = sleepNow(live, now);
  const slept = sleepBetween(live, start, now, now);

  return (
    <main class="page">
      <Celebrate trigger={burst} />
      <header class="page-head">
        <h1>{baby?.name ?? 'Today'}</h1>
        {age && <span class="age-pill">{age}</span>}
      </header>

      {(log.offline || log.pending > 0) && (
        <section class="card offline-card" role="status">
          <Art name="illustrations/platform" class="offline-art" alt="" />
          <div>
            <b>{log.offline ? 'No signal right now' : 'Sending…'}</b>
            <p class="muted small">
              {log.pending > 0 ? `${log.pending} ${log.pending === 1 ? 'change is' : 'changes are'} saved on this phone and will send by themselves.` : 'Showing what this phone last saw.'}
            </p>
          </div>
        </section>
      )}

      {log.failed ? (
        <section class="empty card">
          <Art name="illustrations/spilled-milk" class="scene" alt="Spilled milk" />
          <h2>Couldn’t load the log</h2>
          <p class="muted">Check the signal and try again.</p>
          <button class="btn btn-primary" onClick={() => log.refresh()}>Try again</button>
        </section>
      ) : (
        <>
          <section class="card summary" aria-label="Today so far">
            <p class="summary-lead">
              {s.feedingNow ? 'Feeding now' : s.lastFeedAt ? (agoText(s.lastFeedAt) === 'just now' ? <>Last fed <b>just now</b></> : <>Last fed <b>{agoText(s.lastFeedAt)}</b> ago</>) : 'No feeds logged yet'}
              {s.lastFeedAt && !s.feedingNow && <small class="muted"> · {clock(s.lastFeedAt)}</small>}
            </p>
            <div class="stats">
              <div class="k-bottle">
                <span class="stat-label">Fed today</span><span class="stat-value">{v(s.fedTodayMl)}</span>
                <small>{s.bottlesToday} {s.bottlesToday === 1 ? 'bottle' : 'bottles'}{settings.show_nursing && s.nursesToday ? ` · ${s.nursesToday} nursing${s.nurseMlToday ? ` (~${v(s.nurseMlToday)})` : ''}` : ''}</small>
                {target && <TargetProgress fedMl={s.fedTodayMl} target={target} />}
              </div>
              <div class="k-pump"><span class="stat-label">Pumped today</span><span class="stat-value">{v(s.pumpedTodayMl)}</span><small>{s.lastPump ? `last ${v(s.lastPump.ml)} · ${clock(s.lastPump.at)}` : 'none yet'}</small></div>
              <div class="k-diaper"><span class="stat-label">Diapers</span><span class="stat-value">{s.wetToday} wet · {s.dirtyToday} dirty</span><small>today</small></div>
              <button type="button" class="k-stash stat-btn" onClick={() => setOpen({ stash: true })}>
                {/* Only the fridge total here; the freezer is in the stash sheet. */}
                <span class="stat-label">Fridge</span><span class="stat-value">{v(pools.fridge)}</span>
                <small class={pools.expiredMl > 0 ? 'stat-warn' : ''}>
                  {pools.expiredMl > 0 ? `${v(pools.expiredMl)} past its limit` : pools.soon ? `use ${v(pools.soon.ml)} by ${upcoming(pools.soon.at)}` : pools.ml.chilling > 0 ? `${v(pools.ml.chilling)} still chilling` : 'milk stash'}
                </small>
              </button>
            </div>
            {/* Asleep or awake, and today's sleep (v2 #8); hidden until sleep is turned on in Settings. */}
            {settings.show_sleep && <button type="button" class="next-side k-sleep stat-btn sleep-row" onClick={() => setOpen(sleep.asleep ? { kind: 'sleep', existing: sleep.asleep } : { kind: 'sleep' })}>
              <Icon name={sleep.asleep ? 'log/sleep' : 'options/awake'} />
              <span>
                <span class="stat-label">{sleep.asleep ? 'Asleep' : sleep.awakeSince ? 'Awake' : 'Sleep'}</span>
                <span class="stat-value">
                  {sleep.asleep ? `for ${durText((now - Date.parse(sleep.asleep.started_at)) / 1000)}` : sleep.awakeSince ? `for ${durText((now - Date.parse(sleep.awakeSince)) / 1000)}` : 'None logged yet'}
                </span>
                <small>
                  {sleep.asleep ? `since ${clock(sleep.asleep.started_at)} · ` : ''}
                  {slept.min >= 1 ? `${durText(slept.min * 60)} asleep today${slept.naps ? ` · ${slept.naps} ${slept.naps === 1 ? 'nap' : 'naps'}` : ''}` : 'no sleep logged today'}
                </small>
              </span>
            </button>}
            {/* Next feed starts on the side the last one didn't start on. */}
            {settings.show_nursing && s.nextSide && (
              <div class="next-side k-nurse">
                <Icon name={`options/side-${s.nextSide}`} />
                <span>
                  <span class="stat-label">Next feed</span>
                  <span class="stat-value">Start on the {s.nextSide}</span>
                </span>
              </div>
            )}
          </section>

          {/* A card for each active medicine (Baby → Health). */}
          {/* Health: a fever in the last day, and the next checkup (health part 2). */}
          {care.data && <FeverAlert data={care.data} onOpen={(t) => setOpen({ temp: t })} />}
          {care.data && <VisitCard data={care.data} onOpen={(v) => setOpen({ visit: v })} />}
          <MedicineCards />

          {running.map((ev) => (
            <TimerCard key={ev.client_id} ev={ev} onStopped={(stopped) => stopped.kind === 'pump' && setOpen({ kind: 'pump', existing: stopped })} />
          ))}

          <section class="log-buttons log-buttons-4" aria-label="Log something">
            {buttons.map((k) => (
              <button type="button" key={k} class={`log-btn ${KIND[k].cls}`} onClick={() => setOpen({ kind: k })}>
                <Icon name={KIND[k].icon} />
                <span>{KIND[k].label}</span>
              </button>
            ))}
            <button type="button" class="log-btn k-stash" onClick={() => setOpen({ stash: true })}>
              <Icon name="log/stash" />
              <span>Stash</span>
            </button>
            <button type="button" class="log-btn k-health" onClick={() => setOpen({ temp: 'new' })}>
              <Icon name="log/temp" />
              <span>Temp</span>
            </button>
          </section>

          {log.loaded && !done.length && !running.length ? (
            <section class="empty card">
              <Art name="illustrations/pond" class="scene" alt={`${friend.name} asleep by a pond`} />
              <h2>Nothing logged yet</h2>
              <p class="muted">Tap a button above after a bottle, a pumping session or a diaper. It shows on both phones.</p>
              {!baby?.birth_date && <a class="btn" href={href({ name: 'baby' })}><Say t="Add {name’s} birth details" /></a>}
            </section>
          ) : (
            <>
              <EntryList title="Today" events={todays} empty="Nothing yet today." onOpen={(e) => setOpen({ kind: e.kind, existing: e })} bags={log.log.bags} roleOf={roleOf} />
              {yesterday.length > 0 && <EntryList title="Yesterday" events={yesterday} onOpen={(e) => setOpen({ kind: e.kind, existing: e })} bags={log.log.bags} roleOf={roleOf} />}
            </>
          )}
        </>
      )}

      {open && 'stash' in open && <StashSheet onClose={() => setOpen(null)} onBottle={(from) => setOpen({ kind: 'bottle', stashCid: from })} />}
      {open && 'temp' in open && <TempSheet existing={open.temp === 'new' ? undefined : open.temp} onClose={() => setOpen(null)} onSaved={() => { care.reload(); poke(); }} />}
      {open && 'visit' in open && care.data && (
        <VisitSheet data={care.data} existing={'client_id' in open.visit ? open.visit : undefined} wellKey={'client_id' in open.visit ? undefined : open.visit.well_key}
          onClose={() => setOpen(null)} onSaved={() => { care.reload(); poke(); }} />
      )}
      {open && 'kind' in open && <EntrySheet key={open.existing?.client_id ?? open.kind} kind={open.kind} existing={open.existing} stashCid={open.stashCid} onClose={() => setOpen(null)} />}
    </main>
  );
}

function EntryList({ title, events, empty, onOpen, bags, roleOf }: {
  title: string; events: LogEvent[]; empty?: string; onOpen: (e: LogEvent) => void; bags: StashBag[]; roleOf: (id: number | null) => 'a' | 'b' | undefined;
}) {
  const { units } = useApp();
  return (
    <section class="card entries">
      <h2>{title}</h2>
      {events.length === 0 ? <p class="muted small">{empty}</p> : (
        <ul class="entry-list">
          {events.map((e) => {
            const role = roleOf(e.caregiver_id);
            return (
              <li key={e.client_id}>
                <button type="button" class={`entry-row ${KIND[e.kind].cls}`} onClick={() => onOpen(e)}>
                  <span class="entry-icon"><Icon name={KIND[e.kind].icon} /></span>
                  <span class="entry-text">
                    <b>{eventText(e, units, bags)}</b>
                    <small class="muted">{KIND[e.kind].label} · {eventTime(e)}{e.note ? ` · ${e.note}` : ''}</small>
                  </span>
                  {role && <Art name={avatarName(role)} class="avatar-xs" alt="" />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
