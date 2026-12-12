/**
 * App state kept on the device only (AsyncStorage): daily check-ins and the hidden-cost log.
 * Nothing is sent to any server in this prototype.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { EMPTY_COST_DATA, type CostData } from '@/lib/cost';
import { dayKey } from '@/lib/dates';

export type CheckIn = {
  /** Local day, `YYYY-MM-DD`. One check-in per day. */
  date: string;
  fatigue: number;
  stress: number;
  sleep: number;
  activity: number;
  /** How the answers were given (optional, so older saved check-ins stay valid). */
  source?: 'tap' | 'voice' | 'watch';
  /** ISO timestamp. */
  submittedAt: string;
};

const CHECKINS_KEY = 'bxlm.checkins.v1';
const COST_KEY = 'bxlm.cost.v1';

type AppData = {
  ready: boolean;
  /** Today's local day key; refreshes at midnight and when the app comes back to the foreground. */
  today: string;
  checkIns: Record<string, CheckIn>;
  todayCheckIn: CheckIn | undefined;
  submitCheckIn: (values: Omit<CheckIn, 'date' | 'submittedAt'>) => Promise<boolean>;
  /** Development helper: removes today's check-in so the form can be tested again. */
  resetTodayCheckIn: () => Promise<void>;
  cost: CostData;
  updateCost: (updater: (prev: CostData) => CostData) => void;
};

const AppDataContext = createContext<AppData | null>(null);

export function AppDataProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [today, setToday] = useState(() => dayKey());
  const [checkIns, setCheckIns] = useState<Record<string, CheckIn>>({});
  const [cost, setCost] = useState<CostData>(EMPTY_COST_DATA);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [rawCheckIns, rawCost] = await Promise.all([
          AsyncStorage.getItem(CHECKINS_KEY),
          AsyncStorage.getItem(COST_KEY),
        ]);
        if (cancelled) return;
        if (rawCheckIns) setCheckIns(JSON.parse(rawCheckIns));
        if (rawCost) setCost({ ...EMPTY_COST_DATA, ...JSON.parse(rawCost) });
      } catch (error) {
        console.warn('Could not read saved data', error);
      } finally {
        if (!cancelled) setReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Keep "today" correct across midnight and when the app is reopened.
  useEffect(() => {
    const refresh = () => setToday(dayKey());
    const timer = setInterval(refresh, 30_000);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, []);

  const submitCheckIn = useCallback<AppData['submitCheckIn']>(
    async (values) => {
      const date = dayKey();
      if (checkIns[date]) return false; // Only one check-in per day.
      const entry: CheckIn = { ...values, date, submittedAt: new Date().toISOString() };
      const next = { ...checkIns, [date]: entry };
      setCheckIns(next);
      setToday(date);
      await AsyncStorage.setItem(CHECKINS_KEY, JSON.stringify(next));
      return true;
    },
    [checkIns],
  );

  const resetTodayCheckIn = useCallback(async () => {
    const date = dayKey();
    const next = { ...checkIns };
    delete next[date];
    setCheckIns(next);
    await AsyncStorage.setItem(CHECKINS_KEY, JSON.stringify(next));
  }, [checkIns]);

  const updateCost = useCallback<AppData['updateCost']>((updater) => {
    setCost((prev) => {
      const next = updater(prev);
      AsyncStorage.setItem(COST_KEY, JSON.stringify(next)).catch((error) =>
        console.warn('Could not save cost data', error),
      );
      return next;
    });
  }, []);

  const value = useMemo<AppData>(
    () => ({
      ready,
      today,
      checkIns,
      todayCheckIn: checkIns[today],
      submitCheckIn,
      resetTodayCheckIn,
      cost,
      updateCost,
    }),
    [ready, today, checkIns, submitCheckIn, resetTodayCheckIn, cost, updateCost],
  );

  return <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>;
}

export function useAppData(): AppData {
  const ctx = useContext(AppDataContext);
  if (!ctx) throw new Error('useAppData must be used inside <AppDataProvider>');
  return ctx;
}
