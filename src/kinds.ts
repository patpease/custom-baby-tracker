// How each kind of entry looks: its name, icon and colour, and the one line
// that describes an entry in the Today list (amounts in the default units).
import { formatVolume, type Units } from '../shared/units.ts';
import { ACTIVITY_LABEL, STOOL_LABEL, nurseSides, otherSide, pumpMl, timerSeconds, type Kind, type LogEvent, type StashBag } from '../shared/log.ts';
import { SLEEP_TYPE_LABEL, SLEEP_WHERE_LABEL } from '../shared/sleep.ts';
import { clock, durText } from './dates';

const SIDE = { left: 'Left', right: 'Right' } as const;

export const KIND: Record<Kind, { label: string; icon: string; cls: string }> = {
  bottle: { label: 'Bottle', icon: 'log/bottle', cls: 'k-bottle' },
  pump: { label: 'Pumping', icon: 'log/pump', cls: 'k-pump' },
  nurse: { label: 'Nursing', icon: 'log/nurse', cls: 'k-nurse' },
  diaper: { label: 'Diaper', icon: 'log/diaper', cls: 'k-diaper' },
  activity: { label: 'Activity', icon: 'log/activity', cls: 'k-activity' },
  sleep: { label: 'Sleep', icon: 'log/sleep', cls: 'k-sleep' },
};

/** The Log buttons, in order: nursing and sleep only once they're turned on in Settings. */
export function logKinds(s: { show_nursing: boolean; show_sleep: boolean }): Kind[] {
  return (['bottle', 'pump', 'nurse', 'diaper', 'sleep', 'activity'] as Kind[]).filter((k) => (k !== 'nurse' || s.show_nursing) && (k !== 'sleep' || s.show_sleep));
}

export const ACTIVITY_ICON: Record<string, string> = {
  'tummy-time': 'options/tummy-time', bath: 'options/bath', outside: 'options/outside', reading: 'options/reading',
};

const secs = (e: LogEvent) => (e.ended_at ? Math.round((Date.parse(e.ended_at) - Date.parse(e.started_at)) / 1000) : 0);

/** One line for the Today list, e.g. "4.5 oz · from the fridge" or "Dirty · mustard, seedy". */
export function eventText(e: LogEvent, units: Units, bags: StashBag[]): string {
  const v = (ml: number | null) => formatVolume(ml ?? 0, units.volume_unit);
  switch (e.kind) {
    case 'bottle': {
      if (e.formula) return `${v(e.amount_ml)} · formula`;
      if (e.from_stash) return `${v(e.amount_ml)} · from the fridge`;
      const bag = e.stash_cid ? bags.find((b) => b.client_id === e.stash_cid) : null;
      return `${v(e.amount_ml)}${bag ? (bag.place === 'freezer' ? ' · from a thawed bag' : ' · from the fridge') : e.stash_cid ? ' · from the stash' : ''}`;
    }
    case 'pump': {
      if (e.running) return 'Pumping now';
      const both = e.left_ml && e.right_ml;
      const parts = [v(pumpMl(e))];
      if (both) parts.push(`L ${v(e.left_ml)} · R ${v(e.right_ml)}`);
      else parts.push(e.left_ml ? 'left' : e.right_ml ? 'right' : 'both sides');
      if (secs(e) >= 60) parts.push(durText(secs(e)));
      return parts.join(' · ');
    }
    case 'nurse': {
      if (e.running) return `Feeding now · ${e.timer_side === 'right' ? 'right' : 'left'} side`;
      const t = timerSeconds(e, Date.now());
      const { start, both } = nurseSides(e);
      const where = start ? (both ? `${SIDE[start]} then ${SIDE[otherSide(start)].toLowerCase()}` : `${SIDE[start]} only`) : '';
      const per = e.left_s && e.right_s ? ` (L ${durText(e.left_s)} · R ${durText(e.right_s)})` : '';
      return [e.amount_ml ? `about ${v(e.amount_ml)}` : '', t.total ? `${durText(t.total)}${per}` : '', where].filter(Boolean).join(' · ');
    }
    case 'diaper': {
      const what = e.wet && e.dirty ? 'Wet and dirty' : e.dirty ? 'Dirty' : 'Wet';
      const detail = [e.colour ? STOOL_LABEL[e.colour].toLowerCase() : '', e.consistency ?? ''].filter(Boolean).join(', ');
      return [what, detail, e.rash ? 'rash' : ''].filter(Boolean).join(' · ');
    }
    case 'activity': {
      const name = e.activity ? ACTIVITY_LABEL[e.activity] : 'Activity';
      if (e.running) return `${name} · now`;
      return secs(e) >= 60 ? `${name} · ${durText(secs(e))}` : name;
    }
    case 'sleep': {
      if (e.running) return 'Asleep now';
      const where = e.sleep_where ? SLEEP_WHERE_LABEL[e.sleep_where].toLowerCase() : '';
      return [e.sleep_type ? SLEEP_TYPE_LABEL[e.sleep_type] : 'Sleep', secs(e) >= 60 ? durText(secs(e)) : '', where].filter(Boolean).join(' · ');
    }
  }
}

/** "9:40 AM" or "9:20–9:40 AM" for timed entries. */
export function eventTime(e: LogEvent): string {
  // The start, and how long.
  if (e.ended_at && e.kind !== 'bottle' && e.kind !== 'diaper' && secs(e) >= 60) return `${clock(e.started_at)} · ${durText(secs(e))}`;
  return clock(e.started_at);
}

/** A few characters for a narrow slot on the timeline: "4 oz", "Wet", "W+D", "Bath". */
export function shortText(e: LogEvent, units: Units): string {
  const v = (ml: number | null) => formatVolume(ml ?? 0, units.volume_unit);
  switch (e.kind) {
    case 'bottle': return v(e.amount_ml);
    case 'pump': return e.running ? 'Now' : v(pumpMl(e));
    case 'nurse': {
      if (e.running) return 'Now';
      const total = timerSeconds(e, Date.now()).total;
      const { start, both } = nurseSides(e);
      if (e.amount_ml) return `~${v(e.amount_ml)}`;
      return total ? durText(total) : start ? `${start === 'left' ? 'L' : 'R'}${both ? '+' : ''}` : '';
    }
    case 'diaper': return e.wet && e.dirty ? 'W+D' : e.dirty ? 'Dirty' : 'Wet';
    case 'activity': return e.activity ? ACTIVITY_LABEL[e.activity].split(' ')[0] : 'Activity';
    case 'sleep': return e.running ? 'Now' : secs(e) >= 60 ? durText(secs(e)) : e.sleep_type === 'night' ? 'Night' : 'Nap';
  }
}
