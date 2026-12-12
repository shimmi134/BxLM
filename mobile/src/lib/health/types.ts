/**
 * Data read from Health Connect (Android), summarised per local day. Only these daily summaries are stored on the
 * device; the raw records stay in Health Connect.
 */

/** Health Connect record types the app reads (read-only). */
export const HEALTH_RECORDS = [
  'SleepSession',
  'HeartRate',
  'ExerciseSession',
  'Steps',
  'HeartRateVariabilityRmssd',
] as const;
export type HealthRecord = (typeof HEALTH_RECORDS)[number];

/**
 * The main sleep of one night, as Health Connect gives it, in the terms our sleep score uses (`sleep-score.ts` turns it
 * into 0–100 with `sleepScore`; the score is not stored, so it always follows the current formula and age).
 */
export type SleepSummary = {
  /** Hours asleep in the main sleep. */
  hours: number;
  /** Hours from the start to the end of the main sleep ("time in bed" as the watch sees it). */
  spanHours: number;
  /** Asleep ÷ span, 0–1 (null without sleep stages). */
  efficiency: number | null;
  /** Minutes awake between falling asleep and the final awakening (null without stages). */
  wasoMin: number | null;
  /** Awakenings longer than 5 minutes (null without stages). */
  awakenings: number | null;
  /** False when the watch only gave start and end (no stages): the score then uses duration only. */
  staged: boolean;
  /** Mean heart rate while asleep (bpm), when heart rate is allowed and recorded. */
  sleepingHr?: number;
};

/** Heart rate of a day as minutes per 5-bpm band (band i = 30 + 5i to 34 bpm; the last band is open), for exertion zones. */
export type HeartRateDay = { bands: number[]; minutes: number };

/** Workouts the watch or phone logged (start day): all minutes, and those of vigorous types (running, HIIT, swimming…). */
export type ExerciseDay = { minutes: number; vigorousMin: number; sessions: number };

export type HealthDay = {
  sleep?: SleepSummary;
  heart?: HeartRateDay;
  exercise?: ExerciseDay;
  /** Steps of the day (shown only; not a model input). */
  steps?: number;
  /** Heart rate variability (RMSSD, ms): geometric mean of the day's readings. Lower = more physiological stress. */
  hrvRmssd?: number;
  hrvReadings?: number;
  /** ISO time the day was read; while the day is in progress, its data only covers up to here. */
  asOf?: string;
};

/** Daily summaries by local day (`YYYY-MM-DD`). */
export type HealthLog = Record<string, HealthDay>;

/**
 * Whether Health Connect can be used on this device:
 * - `unsupported`: not Android (iOS would need HealthKit; web has neither).
 * - `not-linked`: the native module is missing (Expo Go, or the app was not rebuilt after installing the library).
 * - `not-installed`: Android 13 or older without the Health Connect app.
 * - `update-required`: the Health Connect app must be updated.
 * - `available`: ready.
 */
export type HealthAvailability = 'unsupported' | 'not-linked' | 'not-installed' | 'update-required' | 'available';

/** What one Health Connect data type holds on this phone (diagnostic, test builds only). */
export type HealthTypeCheck = {
  type: HealthRecord;
  granted: boolean;
  records: number;
  /** Local days with at least one record. */
  days: number;
  /** ISO time of the most recent record. */
  latest: string | null;
  /** Package names of the apps that wrote them (e.g. com.sec.android.app.shealth). */
  origins: string[];
  error: string | null;
};

/** Result of the "what reaches Health Connect" check. */
export type HealthDiagnostics = {
  from: string;
  to: string;
  types: HealthTypeCheck[];
  /** Per night (wake-up day): our sleep score, hours asleep and mean heart rate while asleep. */
  nights: { day: string; score: number; hours: number; staged: boolean; bpm: number | null }[];
  /** Per day: minutes with heart rate recorded and workout minutes. */
  days: { day: string; hrMinutes: number; exerciseMinutes: number }[];
};
