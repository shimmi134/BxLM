/**
 * Data read from Health Connect (Android), summarised per local day. Only these daily summaries are stored on the
 * device; the raw records stay in Health Connect.
 */

/** The three model inputs a watch or phone can measure instead of the check-in sliders. */
export type HealthMetric = 'sleep' | 'activity' | 'stress';

export const HEALTH_METRICS: readonly HealthMetric[] = ['sleep', 'activity', 'stress'];

export type HealthDay = {
  /** Hours asleep in the sleep sessions that ended between 18:00 of the day before and 18:00 of this day (last night). */
  sleepHours?: number;
  /** Steps of the whole local day (Health Connect removes duplicates between phone and watch). */
  steps?: number;
  /** Steps counted up to the end of each local hour (24 values), to compare part of today with the same hours of past days. */
  stepsByHour?: number[];
  /** ISO time the day's steps were read; while the day is in progress, the count only covers up to here. */
  stepsAsOf?: string;
  /** Heart rate variability (RMSSD, ms): geometric mean of the day's readings. Lower = more physiological stress. */
  hrvRmssd?: number;
  hrvReadings?: number;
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

/** What one Health Connect data type holds on this phone (diagnostic, development builds only). */
export type HealthTypeCheck = {
  /** Health Connect record type. */
  type: 'SleepSession' | 'Steps' | 'HeartRateVariabilityRmssd' | 'HeartRate';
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
  /** Per night (wake-up day): hours asleep and mean heart rate while asleep (null = no heart rate samples during sleep). */
  nights: { day: string; sleepHours: number; bpm: number | null; samples: number }[];
};
