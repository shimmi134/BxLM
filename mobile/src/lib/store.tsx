/**
 * App state kept on the device only, encrypted (`encrypted-storage.ts`): daily check-ins, the daily temperatures the model learns from,
 * the daily summaries read from Health Connect (Android, if turned on), the reminder settings, the hidden-cost log, whether
 * the simulated demo patient is shown, and the person's consent. Nothing is sent to any server in this prototype except the
 * coarse location for the weather, and only after consent.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { buildDemoPatient } from '@/data/demo-patient';
import { EMPTY_COST_DATA, type CostData } from '@/lib/cost';
import { dayKey } from '@/lib/dates';
import { EncryptedStorage } from '@/lib/encrypted-storage';
import { useHealthConnect, type HealthState } from '@/lib/health/use-health';
import type { WatchSuggestion } from '@/lib/health/watch-form';
import { useReminder, type ReminderState } from '@/lib/reminders';
import { clearSharedFiles } from '@/lib/share-file';
import type { DayWeather } from '@/lib/risk-model';
import { useTomorrowWeather, type WeatherState } from '@/lib/weather';

/**
 * Consent given on first launch (screen "Privacitat"). Personal use is required for the app to work; each other use is a
 * separate, revocable choice (GDPR Art. 9, docs/05-modelling-and-design.md §5). In this prototype nothing is shared yet.
 */
export type Consent = {
  /** ISO timestamp of the last time the person saved their choices. */
  acceptedAt: string;
  clinicalTeam: boolean;
  research: boolean;
  costStats: boolean;
  /** Version of the privacy notice accepted (`PRIVACY_POLICY_VERSION`); missing in consents saved before it existed. */
  policyVersion?: string;
  /** The exact text the person accepted, with their choices (GDPR Art. 7.1: being able to show what was consented to). */
  acceptedText?: string;
};

export type CheckIn = {
  /** Local day, `YYYY-MM-DD`. One check-in per day. */
  date: string;
  fatigue: number;
  stress: number;
  sleep: number;
  activity: number;
  /** How the answers were given (optional, so older saved check-ins stay valid). */
  source?: 'tap' | 'voice' | 'watch';
  /**
   * The person answered yes to "new symptoms, or symptoms that got worse and last more than 24 hours": a possible relapse.
   * Relapses can't be predicted (scope rule), so that day gets no forecast and the model does not learn from it.
   * Missing in check-ins saved before this question existed (= no).
   */
  relapseSymptoms?: boolean;
  /** ISO timestamp. */
  submittedAt: string;
  /**
   * What the watch suggested for sleep and activity (Health Connect), and which suggestions the person kept unchanged.
   * The answers above are what counts; this only explains where they came from.
   */
  watch?: WatchSuggestion & { accepted: ('sleep' | 'activity')[] };
};

const CHECKINS_KEY = 'bxlm.checkins.v1';
const COST_KEY = 'bxlm.cost.v1';
const WEATHER_KEY = 'bxlm.weather.v1';
const DEMO_KEY = 'bxlm.demo.v1';
const CONSENT_KEY = 'bxlm.consent.v1';

export type AppData = {
  ready: boolean;
  /** Today's local day key; refreshes at midnight and when the app comes back to the foreground. */
  today: string;
  /** Check-ins the model and screens use: the person's own, plus the simulated patient's when demo mode is on. */
  checkIns: Record<string, CheckIn>;
  todayCheckIn: CheckIn | undefined;
  /** Daily max/min temperature per day (`YYYY-MM-DD`), saved every time the app fetches the weather, so the model can learn. */
  weatherLog: Record<string, DayWeather>;
  /** Tomorrow's temperature (Open-Meteo), fetched when the app opens; shared by every screen. */
  weather: WeatherState & { reload: () => void };
  recordWeather: (days: Record<string, DayWeather>) => void;
  /** Health Connect (Android): connection state, permissions and the daily summaries read from it. */
  health: HealthState;
  /** Daily reminder to do the check-in (iOS/Android; 20:00 by default). */
  reminder: ReminderState;
  /** Demo mode: shows a simulated patient (120 days) so the model has something to learn from. Own data is kept. */
  demo: boolean;
  setDemo: (on: boolean) => void;
  submitCheckIn: (values: Omit<CheckIn, 'date' | 'submittedAt'>) => Promise<boolean>;
  /** Development helper: removes today's check-in so the form can be tested again. */
  resetTodayCheckIn: () => Promise<void>;
  cost: CostData;
  updateCost: (updater: (prev: CostData) => CostData) => void;
  /** Null until the person accepts on first launch; nothing (not even the weather request) happens before. */
  consent: Consent | null;
  saveConsent: (consent: Consent) => void;
  /**
   * Right to erasure (GDPR Art. 17): deletes everything the app saved on this device (check-ins, expenses, temperatures,
   * consent, watch data, settings) and goes back to the first-launch consent screen. Cannot be undone.
   */
  eraseAllData: () => Promise<void>;
};


const AppDataContext = createContext<AppData | null>(null);


export function AppDataProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [today, setToday] = useState(() => dayKey());
  const [checkIns, setCheckIns] = useState<Record<string, CheckIn>>({});
  const [cost, setCost] = useState<CostData>(EMPTY_COST_DATA);
  const [ownWeather, setOwnWeather] = useState<Record<string, DayWeather>>({});
  const [demo, setDemoState] = useState(false);
  const [consent, setConsent] = useState<Consent | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [rawCheckIns, rawCost, rawWeather, rawDemo, rawConsent] = await Promise.all([
          EncryptedStorage.getItem(CHECKINS_KEY),
          EncryptedStorage.getItem(COST_KEY),
          EncryptedStorage.getItem(WEATHER_KEY),
          EncryptedStorage.getItem(DEMO_KEY),
          EncryptedStorage.getItem(CONSENT_KEY),
        ]);
        if (cancelled) return;
        if (rawCheckIns) setCheckIns(JSON.parse(rawCheckIns));
        if (rawCost) setCost({ ...EMPTY_COST_DATA, ...JSON.parse(rawCost) });
        if (rawWeather) setOwnWeather((prev) => ({ ...JSON.parse(rawWeather), ...prev }));
        setDemoState(rawDemo === '1');
        if (rawConsent) setConsent(JSON.parse(rawConsent));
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
      await EncryptedStorage.setItem(CHECKINS_KEY, JSON.stringify(next));
      return true;
    },
    [checkIns],
  );

  const resetTodayCheckIn = useCallback(async () => {
    const date = dayKey();
    const next = { ...checkIns };
    delete next[date];
    setCheckIns(next);
    await EncryptedStorage.setItem(CHECKINS_KEY, JSON.stringify(next));
  }, [checkIns]);

  const updateCost = useCallback<AppData['updateCost']>((updater) => {
    setCost((prev) => {
      const next = updater(prev);
      EncryptedStorage.setItem(COST_KEY, JSON.stringify(next)).catch((error) =>
        console.warn('Could not save cost data', error),
      );
      return next;
    });
  }, []);

  // Merges new days into the saved log. Reads what is stored first, so it is safe even if it runs before the initial load.
  const recordWeather = useCallback<AppData['recordWeather']>((days) => {
    setOwnWeather((prev) => ({ ...prev, ...days }));
    EncryptedStorage.getItem(WEATHER_KEY)
      .then((raw) => EncryptedStorage.setItem(WEATHER_KEY, JSON.stringify({ ...(raw ? JSON.parse(raw) : {}), ...days })))
      .catch((error) => console.warn('Could not save weather', error));
  }, []);

  // Fetched when the app opens, whatever screen is shown: the last 14 days, today and tomorrow are saved for the model,
  // so it learns from every day and not only from the days "Demà" was opened.
  // Location is only asked for once the person has accepted.
  const weather = useTomorrowWeather(today, recordWeather, consent !== null);

  const saveConsent = useCallback<AppData['saveConsent']>((next) => {
    setConsent(next);
    EncryptedStorage.setItem(CONSENT_KEY, JSON.stringify(next)).catch((error) => console.warn('Could not save consent', error));
  }, []);

  const setDemo = useCallback<AppData['setDemo']>((on) => {
    setDemoState(on);
    EncryptedStorage.setItem(DEMO_KEY, on ? '1' : '0').catch((error) => console.warn('Could not save demo flag', error));
  }, []);

  // The simulated patient is regenerated for "today", never saved; the person's own entries always win.
  const demoData = useMemo(() => (demo ? buildDemoPatient() : null), [demo]);
  const effectiveCheckIns = useMemo(
    () => (demoData ? { ...demoData.checkIns, ...checkIns } : checkIns),
    [demoData, checkIns],
  );
  const weatherLog = useMemo(
    () => (demoData ? { ...demoData.weatherLog, ...ownWeather } : ownWeather),
    [demoData, ownWeather],
  );

  // Read from Health Connect when the app opens and every new day (only if the person turned it on).
  const health = useHealthConnect(today);

  // Reminders skip a day once its check-in is sent.
  const reminder = useReminder(ready, today, !!checkIns[today]);

  const { disconnect: disconnectHealth } = health;
  const { reset: resetReminder } = reminder;
  const eraseAllData = useCallback<AppData['eraseAllData']>(async () => {
    await disconnectHealth(); // clears the watch data kept in memory too
    resetReminder();
    await EncryptedStorage.eraseAll(); // every saved value and the encryption key
    clearSharedFiles(); // the last "Exporta les meves dades" file, if any
    setCheckIns({});
    setCost(EMPTY_COST_DATA);
    setOwnWeather({});
    setDemoState(false);
    setConsent(null); // back to the first-launch screens
  }, [disconnectHealth, resetReminder]);

  const value = useMemo<AppData>(
    () => ({
      ready,
      today,
      checkIns: effectiveCheckIns,
      todayCheckIn: checkIns[today],
      submitCheckIn,
      resetTodayCheckIn,
      weatherLog,
      weather,
      recordWeather,
      health,
      reminder,
      demo,
      setDemo,
      cost,
      updateCost,
      consent,
      saveConsent,
      eraseAllData,
    }),
    [
      ready,
      today,
      effectiveCheckIns,
      checkIns,
      submitCheckIn,
      resetTodayCheckIn,
      weatherLog,
      weather,
      recordWeather,
      health,
      reminder,
      demo,
      setDemo,
      cost,
      updateCost,
      consent,
      saveConsent,
      eraseAllData,
    ],
  );

  return <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>;
}

export function useAppData(): AppData {
  const ctx = useContext(AppDataContext);
  if (!ctx) throw new Error('useAppData must be used inside <AppDataProvider>');
  return ctx;
}
