import { createContext } from 'preact';
import { pronounsOf, say } from '../shared/pronouns.ts';
import { useCallback, useContext, useEffect, useRef, useState } from 'preact/hooks';
import { api, getToken, setToken, type AppSettings, type Baby, type Caregiver, type Units } from './api';
import { useRoute, href, tabOf, TABS, type Tab } from './router';
import { useLiveUpdates } from './sync';
import { useLogStore, type LogStore } from './logStore';
import { useWakeLock } from './wakeLock';
import { WelcomePage } from './pages/Welcome';
import { PairPage } from './pages/Pair';
import { TodayPage } from './pages/Today';
import { ReportsPage } from './pages/Reports';
import { BabyPage } from './pages/Baby';
import { SettingsPage } from './pages/Settings';
import { GalleryPage } from './pages/Gallery';
import { SiriPage } from './pages/Siri';
import { Icon, applyTheme, currentTheme } from './icons';
import { useTyping } from './useTyping';
import { DEFAULT_UNITS } from '../shared/units.ts';
import { themeOf, wearsBow } from '../shared/themes.ts';
import type { Op } from '../shared/log.ts';

export interface ToastAction { label: string; run: () => void }

interface AppState {
  baby: Baby | null;
  refreshBaby: () => Promise<void>;
  /** Default units for reports. */
  units: Units;
  settings: AppSettings;
  refreshSettings: () => Promise<void>;
  caregivers: Caregiver[];
  /** Whose phone this is (tags every entry logged from it). */
  me: number | null;
  /** Bumps when growth measurements change on either phone. */
  growthVersion: number;
  /** Bumps when milestones or their photos change on either phone. */
  milestonesVersion: number;
  /** Bumps when medicines or doses change on either phone. */
  healthVersion: number;
  /** The log, with changes made here applied before they reach the server. */
  log: LogStore;
  send: (...ops: Op[]) => void;
  /** A short message, optionally with one action (Undo). */
  toast: (msg: string, action?: ToastAction) => void;
}
const Ctx = createContext<AppState>(null!);
export const useApp = () => useContext(Ctx);

/** Fills the {they}, {them}, {their}, {name} tokens with the baby's pronouns and name (shared/pronouns.ts). */
export function useSay() {
  const { baby } = useApp();
  const p = pronounsOf(baby);
  return (text: string) => say(text, p, baby?.name);
}

/** The theme's friend (shared/themes.ts): their name and animal for text. */
export function useFriend() {
  return themeOf(useApp().settings.theme);
}

const TAB_LABEL: Record<Tab, string> = { today: 'Today', reports: 'Reports', baby: 'Baby', settings: 'Settings' };

export function App() {
  const [paired, setPaired] = useState(() => !!getToken());
  const [baby, setBaby] = useState<Baby | null>(null);
  const [settings, setSettings] = useState<AppSettings>({ ...DEFAULT_UNITS, show_nursing: false, show_sleep: false, feed_target_ml: null, night_start: 19, night_end: 7, feeding_parent: 'a', theme: currentTheme() });
  const [caregivers, setCaregivers] = useState<Caregiver[]>([]);
  const [me, setMe] = useState<number | null>(null);
  const [growthVersion, setGrowthVersion] = useState(0);
  const [milestonesVersion, setMilestonesVersion] = useState(0);
  const [healthVersion, setHealthVersion] = useState(0);
  const [toastState, setToastState] = useState<{ msg: string; action?: ToastAction; n: number } | null>(null);
  const toastN = useRef(0);
  const route = useRoute();

  const toast = useCallback((msg: string, action?: ToastAction) => {
    const n = ++toastN.current;
    setToastState({ msg, action, n });
    setTimeout(() => setToastState((t) => (t?.n === n ? null : t)), action ? 5000 : 2600);
  }, []);

  const log = useLogStore(paired, toast);

  const refreshBaby = useCallback(async () => {
    try {
      setBaby((await api<{ baby: Baby }>('/api/baby')).baby);
    } catch {
      /* keeps what it had; the next poll retries */
    }
  }, []);

  const refreshSettings = useCallback(async () => {
    try {
      const [u, c, m] = await Promise.all([
        api<{ units: AppSettings }>('/api/settings/units'),
        api<{ caregivers: Caregiver[] }>('/api/caregivers'),
        api<{ caregiver_id: number | null }>('/api/me'),
      ]);
      setSettings(u.units);
      setCaregivers(c.caregivers);
      setMe(m.caregiver_id);
    } catch {
      /* keeps what it had; the next poll retries */
    }
  }, []);

  useEffect(() => {
    if (paired) {
      refreshBaby();
      refreshSettings();
    }
  }, [paired]);

  // Any 401 means this phone's token was removed; send it back to pairing.
  useEffect(() => {
    const onUnpaired = () => {
      setToken(null);
      setPaired(false);
    };
    addEventListener('ct:unpaired', onUnpaired);
    return () => removeEventListener('ct:unpaired', onUnpaired);
  }, []);

  // While a timer runs (paused too), the screen stays on. Not for sleep: that runs for hours.
  const timerRunning = log.log.events.some((e) => e.running && !e.deleted && e.kind !== 'sleep');
  useWakeLock(timerRunning);
  useLiveUpdates(paired, (areas) => {
    if (areas.includes('log') || areas.includes('stash')) log.refresh();
    if (areas.includes('baby')) refreshBaby();
    if (areas.includes('settings')) refreshSettings();
    if (areas.includes('growth')) setGrowthVersion((v) => v + 1);
    if (areas.includes('milestones')) setMilestonesVersion((v) => v + 1);
    if (areas.includes('health')) setHealthVersion((v) => v + 1);
  }, timerRunning);

  const typing = useTyping();
  // The family's picture theme: art and colours follow it on both phones, and
  // the friend wears a bow for a girl (shared/themes.ts, wearsBow).
  applyTheme(settings.theme, baby ? wearsBow(baby.sex) : undefined);

  if (!paired) {
    return (
      <div class="shell">
        <div class="app-scroll" id="scroller"><PairPage onPaired={() => setPaired(true)} /></div>
      </div>
    );
  }

  const page =
    route.name === 'reports' ? <ReportsPage />
    : route.name === 'baby' ? <BabyPage />
    : route.name === 'settings' ? <SettingsPage />
    : route.name === 'gallery' ? <GalleryPage />
    : route.name === 'siri' ? <SiriPage />
    : <TodayPage />;
  // First run: nothing else makes sense until the baby has a name.
  const welcome = baby !== null && !baby.name;
  const tab = tabOf(route);
  const units: Units = { volume_unit: settings.volume_unit, weight_unit: settings.weight_unit, length_unit: settings.length_unit };
  const ctx: AppState = { baby, refreshBaby, units, settings, refreshSettings, caregivers, me, growthVersion, milestonesVersion, healthVersion, log, send: log.send, toast };

  return (
    <Ctx.Provider value={ctx}>
      {/* The page scrolls inside a fixed-height frame and the tab bar sits under
          it in normal flow: iOS home-screen apps misplace position:fixed bars
          on long pages and around the keyboard. */}
      <div class="shell">
        <div class="app-scroll" id="scroller">
          <div class="app">{welcome ? <WelcomePage /> : page}</div>
        </div>
        {!typing && (
          <nav class="tabbar" aria-label="Main">
            {TABS.map((name) => (
              <a key={name} href={href({ name })} class={tab === name ? 'on' : ''} aria-current={tab === name ? 'page' : undefined}>
                <span class="tab-icon"><Icon name={`tabs/${name}`} /></span>
                {TAB_LABEL[name]}
              </a>
            ))}
          </nav>
        )}
        {toastState && (
          <div class="toast" role="status">
            <span>{toastState.msg}</span>
            {toastState.action && (
              <button type="button" class="toast-action" onClick={() => {
                toastState.action!.run();
                setToastState(null);
              }}>{toastState.action.label}</button>
            )}
          </div>
        )}
      </div>
    </Ctx.Provider>
  );
}

/** Text with {they}/{them}/{their}/{name} tokens, filled in for this baby. */
export function Say({ t }: { t: string }) {
  return <>{useSay()(t)}</>;
}
