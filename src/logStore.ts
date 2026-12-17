// The log on the phone: what the server last said, plus any changes made here
// that haven't reached it yet. Changes are saved to a queue first (IndexedDB),
// shown straight away, and sent in order whenever there's a connection. Each
// one is safe to send twice, so a lost reply never doubles a log.
import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { api, ApiError } from './api';
import { idbGet, idbSet } from './idb';
import { poke } from './sync';
import { applyOps, opRequest, type LogState, type Op } from '../shared/log.ts';

const QUEUE_KEY = 'ops';
const WINDOW_DAYS = 3;
const EMPTY: LogState = { events: [], bags: [] };

export interface LogStore {
  /** Server state with unsent changes applied. */
  log: LogState;
  loaded: boolean;
  /** Bumps each time the server's copy is reloaded (either phone changed something). */
  version: number;
  /** Changes made on this phone that haven't reached the server yet. */
  pending: number;
  offline: boolean;
  /** True if the last load failed and there's nothing to show. */
  failed: boolean;
  send: (...ops: Op[]) => void;
  refresh: () => Promise<void>;
}

export function useLogStore(enabled: boolean, toast: (msg: string) => void): LogStore {
  const [server, setServer] = useState<LogState>(EMPTY);
  const [queue, setQueue] = useState<Op[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [version, setVersion] = useState(0);
  const [failed, setFailed] = useState(false);
  const [offline, setOffline] = useState(false);
  const queueRef = useRef<Op[]>([]);
  const flushing = useRef(false);

  const save = (q: Op[]) => {
    queueRef.current = q;
    setQueue(q);
    idbSet(QUEUE_KEY, q);
  };

  const refresh = useCallback(async () => {
    try {
      const from = new Date(Date.now() - WINDOW_DAYS * 86_400_000).toISOString();
      const r = await api<LogState>(`/api/log?from=${encodeURIComponent(from)}`);
      setServer({ events: r.events, bags: r.bags });
      setVersion((v) => v + 1);
      setFailed(false);
      setOffline(false);
    } catch (e) {
      if (e instanceof ApiError && e.status === 0) setOffline(true);
      else setFailed(true);
    } finally {
      setLoaded(true);
    }
  }, []);

  const flush = useCallback(async () => {
    if (flushing.current) return;
    flushing.current = true;
    let sent = false;
    try {
      while (queueRef.current.length) {
        const op = queueRef.current[0];
        const req = opRequest(op);
        try {
          await api(req.path, { method: req.method, body: req.body });
          sent = true;
        } catch (e) {
          if (e instanceof ApiError && (e.status === 0 || e.status >= 500)) {
            setOffline(e.status === 0);
            return; // try again later, in the same order
          }
          // The server refused it (checked, or already gone): drop it and say why.
          if (!(e instanceof ApiError && e.status === 401)) toast((e as Error).message);
        }
        save(queueRef.current.slice(1));
      }
      setOffline(false);
    } finally {
      flushing.current = false;
      if (sent) {
        await refresh();
        poke();
      }
    }
  }, [refresh, toast]);

  // Start: restore anything unsent from last time, load, and send.
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    idbGet<Op[]>(QUEUE_KEY).then((q) => {
      if (cancelled) return;
      if (q?.length) save([...q, ...queueRef.current.filter((o) => !q.some((x) => x.id === o.id))]);
      refresh().then(flush);
    });
    return () => {
      cancelled = true;
    };
  }, [enabled]);

  // Retry when the signal comes back, when the app reopens, and every 20 s while anything waits.
  useEffect(() => {
    if (!enabled) return;
    const kick = () => queueRef.current.length && flush();
    const onVisible = () => document.visibilityState === 'visible' && kick();
    addEventListener('online', kick);
    document.addEventListener('visibilitychange', onVisible);
    const t = setInterval(kick, 20_000);
    return () => {
      removeEventListener('online', kick);
      document.removeEventListener('visibilitychange', onVisible);
      clearInterval(t);
    };
  }, [enabled, flush]);

  const send = useCallback((...ops: Op[]) => {
    save([...queueRef.current, ...ops]);
    flush();
  }, [flush]);

  const log = useMemo(() => applyOps(server, queue), [server, queue]);
  return { log, loaded, version, pending: queue.length, offline, failed: failed && !server.events.length, send, refresh };
}
