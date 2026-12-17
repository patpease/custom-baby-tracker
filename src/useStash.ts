// The milk stash as the server works it out (GET /api/stash, a replay of the
// whole history: shared/stash.ts). Fetched again whenever the log changes on
// either phone; the last answer is kept so screens open with it at once.
import { useEffect, useState } from 'preact/hooks';
import { api } from './api';
import { useApp } from './App';
import type { StashState } from '../shared/stash.ts';

const EMPTY: StashState = { portions: [], ml: { chilling: 0, chilled: 0, frozen: 0, thawing: 0 }, fridge: 0, freezer: 0, aside: { ml: 0, bath: 0, sick: 0, other: 0 }, expiredMl: 0, soon: null, pitcherSince: null };
let last: StashState | null = null;

export function useStash(): StashState {
  const { log } = useApp();
  const [state, setState] = useState<StashState>(last ?? EMPTY);
  useEffect(() => {
    let live = true;
    // A short pause lets a change just made here reach the server first.
    const t = setTimeout(() => {
      api<StashState>('/api/stash').then((r) => { last = r; if (live) setState(r); }).catch(() => {});
    }, 300);
    return () => { live = false; clearTimeout(t); };
  }, [log.log]);
  return state;
}
