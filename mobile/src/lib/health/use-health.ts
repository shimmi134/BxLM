/**
 * Health Connect state for the app store: whether it can be used, whether the person turned it on, and the daily
 * summaries read from it (saved on the device, like the check-ins). It reads when the app opens, when the day changes
 * and when the app comes back to the foreground (at most every 10 minutes), and only while the person has it on.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { dayKey } from '@/lib/dates';

import { mergeHealthWindow, syncStartDay } from './aggregate';
import {
  HEALTH_SUPPORTED,
  getGrantedMetrics,
  getHealthAvailability,
  openHealthConnectInStore,
  openHealthSettings,
  readHealthLog,
  requestHealthPermissions,
} from './health-connect';
import type { HealthAvailability, HealthLog, HealthMetric } from './types';

const ON_KEY = 'bxlm.health-on.v1';
const LOG_KEY = 'bxlm.health.v1';
const SYNC_KEY = 'bxlm.health-sync.v1';

/** Health Connect lets an app read data from up to 30 days before its first permission was granted. */
const FIRST_SYNC_DAYS = 30;
/** Never read more than a year in one go (after a long time without opening the app). */
const MAX_SYNC_DAYS = 365;
/** Coming back to the app reads again at most this often. */
const MIN_SYNC_INTERVAL_MS = 10 * 60_000;

type LastSync = { at: string; metrics: HealthMetric[] };

export type HealthState = {
  availability: HealthAvailability | 'checking';
  /** The person turned on reading from Health Connect in the app. */
  enabled: boolean;
  /** Metrics the app may read (as of the last check). */
  granted: HealthMetric[];
  syncing: boolean;
  /** ISO time of the last successful read. */
  lastSync: string | null;
  error: string | null;
  /** Daily summaries by local day. */
  log: HealthLog;
  /** Asks for the permissions (Health Connect's own screen) and reads the last 30 days. */
  connect: () => Promise<void>;
  /** Stops reading and deletes the summaries saved in the app (the data in Health Connect is not touched). */
  disconnect: () => Promise<void>;
  sync: () => void;
  openSettings: () => void;
  openStore: () => void;
};

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));

export function useHealthConnect(today: string): HealthState {
  const [availability, setAvailability] = useState<HealthState['availability']>(
    HEALTH_SUPPORTED ? 'checking' : 'unsupported',
  );
  const [loaded, setLoaded] = useState(!HEALTH_SUPPORTED);
  const [enabled, setEnabled] = useState(false);
  const [granted, setGranted] = useState<HealthMetric[]>([]);
  const [log, setLog] = useState<HealthLog>({});
  const [lastSync, setLastSync] = useState<LastSync | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Read inside callbacks only (never during render).
  const logRef = useRef<HealthLog>({});
  const lastSyncRef = useRef<LastSync | null>(null);
  const busy = useRef(false);
  /** Bumped on disconnect, so a read still running then is thrown away. */
  const generation = useRef(0);

  useEffect(() => {
    if (!HEALTH_SUPPORTED) return;
    let cancelled = false;
    (async () => {
      try {
        const [on, rawLog, rawSync] = await Promise.all([
          AsyncStorage.getItem(ON_KEY),
          AsyncStorage.getItem(LOG_KEY),
          AsyncStorage.getItem(SYNC_KEY),
        ]);
        if (cancelled || on !== '1') return;
        const savedLog: HealthLog = rawLog ? JSON.parse(rawLog) : {};
        const savedSync: LastSync | null = rawSync ? JSON.parse(rawSync) : null;
        logRef.current = savedLog;
        lastSyncRef.current = savedSync;
        setLog(savedLog);
        setLastSync(savedSync);
        setGranted(savedSync?.metrics ?? []);
        setEnabled(true);
      } catch (e) {
        console.warn('Could not read saved Health Connect data', e);
      } finally {
        if (!cancelled) setLoaded(true);
      }
    })();
    getHealthAvailability().then((a) => {
      if (!cancelled) setAvailability(a);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // The state updates happen in promise callbacks, after Health Connect answers (never synchronously in an effect).
  const runSync = useCallback((force: boolean): Promise<void> => {
    const last = lastSyncRef.current;
    if (busy.current || (!force && last && Date.now() - Date.parse(last.at) < MIN_SYNC_INTERVAL_MS)) {
      return Promise.resolve();
    }
    busy.current = true;
    const gen = generation.current;
    const current = () => gen === generation.current;
    return getGrantedMetrics()
      .then(async (metrics) => {
        if (!current()) return;
        setSyncing(true);
        setError(null);
        const now = new Date();
        // A metric allowed since the last read is read from 30 days back; otherwise from a few days before the last read.
        const newMetric = metrics.some((m) => !last?.metrics.includes(m));
        const lastDay = last && !newMetric ? dayKey(new Date(last.at)) : null;
        const from = syncStartDay(now, lastDay, FIRST_SYNC_DAYS, MAX_SYNC_DAYS);
        const fresh = metrics.length ? await readHealthLog(from, now, metrics) : {};
        if (!current()) return;
        const next = mergeHealthWindow(logRef.current, fresh, dayKey(from), dayKey(now), metrics);
        const stamp: LastSync = { at: now.toISOString(), metrics };
        logRef.current = next;
        lastSyncRef.current = stamp;
        setGranted(metrics);
        setLog(next);
        setLastSync(stamp);
        await AsyncStorage.multiSet([
          [LOG_KEY, JSON.stringify(next)],
          [SYNC_KEY, JSON.stringify(stamp)],
        ]);
      })
      .catch((e: unknown) => {
        if (current()) setError(errorText(e));
      })
      .finally(() => {
        busy.current = false;
        setSyncing(false);
      });
  }, []);

  // Read when the app opens, when the day changes, and when the person turns it on.
  useEffect(() => {
    if (!loaded || !enabled || availability !== 'available') return;
    runSync(false);
  }, [loaded, enabled, availability, today, runSync]);

  // ...and when the app comes back to the foreground.
  useEffect(() => {
    if (!enabled || availability !== 'available') return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') runSync(false);
    });
    return () => sub.remove();
  }, [enabled, availability, runSync]);

  const connect = useCallback(async () => {
    setError(null);
    try {
      const metrics = await requestHealthPermissions();
      setGranted(metrics);
      if (!metrics.length) {
        setError('No has donat permís per llegir cap dada. Ho pots canviar a Health Connect.');
        return;
      }
      await AsyncStorage.setItem(ON_KEY, '1');
      setEnabled(true);
      await runSync(true);
    } catch (e) {
      setError(errorText(e));
    }
  }, [runSync]);

  const disconnect = useCallback(async () => {
    generation.current += 1;
    logRef.current = {};
    lastSyncRef.current = null;
    setEnabled(false);
    setLog({});
    setLastSync(null);
    setError(null);
    try {
      await AsyncStorage.multiRemove([LOG_KEY, SYNC_KEY]);
      await AsyncStorage.setItem(ON_KEY, '0');
    } catch (e) {
      console.warn('Could not delete Health Connect data', e);
    }
  }, []);

  const sync = useCallback(() => {
    runSync(true);
  }, [runSync]);

  return useMemo(
    () => ({
      availability,
      enabled,
      granted,
      syncing,
      lastSync: lastSync?.at ?? null,
      error,
      log,
      connect,
      disconnect,
      sync,
      openSettings: openHealthSettings,
      openStore: openHealthConnectInStore,
    }),
    [availability, enabled, granted, syncing, lastSync, error, log, connect, disconnect, sync],
  );
}
