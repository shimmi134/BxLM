/**
 * Health Connect reader (Android). Read-only: sleep sessions, heart rate, workouts, steps and heart rate variability
 * (RMSSD). Records are summarised per day on the phone (`aggregate.ts`, `sleep-score.ts`, `exertion.ts`); nothing is sent
 * anywhere.
 *
 * Library: react-native-health-connect (its Expo config plugin is in app.json). It needs a development or EAS build: in
 * Expo Go the native module is missing, so every function here reports "not-linked" instead of crashing.
 */
import { Linking } from 'react-native';
import type { RecordResult } from 'react-native-health-connect';

import { addDays, dayKey, parseDayKey } from '@/lib/dates';

import { asLog, combineLogs, hrvByDay, sliceLog } from './aggregate';
import { exerciseByDay, heartRateByDay } from './exertion';
import type * as Stub from './health-connect';
import { sleepByWakeDay, sleepScore } from './sleep-score';
import {
  HEALTH_RECORDS,
  type HealthAvailability,
  type HealthDiagnostics,
  type HealthLog,
  type HealthRecord,
  type HealthTypeCheck,
} from './types';

type HealthConnectLib = typeof import('react-native-health-connect');

const PLAY_STORE_URL = 'market://details?id=com.google.android.apps.healthdata&url=healthconnect%3A%2F%2Fonboarding';
const PLAY_STORE_WEB_URL = 'https://play.google.com/store/apps/details?id=com.google.android.apps.healthdata';

let lib: HealthConnectLib | null | undefined;
let initialized: Promise<boolean> | null = null;

/** The library, or null when its native module is not in this build (Expo Go). Loaded lazily because importing it throws then. */
function load(): HealthConnectLib | null {
  if (lib === undefined) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      lib = require('react-native-health-connect') as HealthConnectLib;
    } catch {
      lib = null;
    }
  }
  return lib;
}

/** Health Connect must be initialised once before any read. */
async function client(): Promise<HealthConnectLib> {
  const hc = load();
  if (!hc) throw new Error('Health Connect no és en aquesta build (cal una build de desenvolupament, no Expo Go).');
  initialized ??= hc.initialize().catch((error: unknown) => {
    initialized = null;
    throw error;
  });
  if (!(await initialized)) {
    initialized = null;
    throw new Error("No s'ha pogut iniciar Health Connect.");
  }
  return hc;
}

export const HEALTH_SUPPORTED: boolean = true;

export async function getHealthAvailability(): Promise<HealthAvailability> {
  const hc = load();
  if (!hc) return 'not-linked';
  try {
    const status = await hc.getSdkStatus();
    if (status === hc.SdkAvailabilityStatus.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED) return 'update-required';
    if (status !== hc.SdkAvailabilityStatus.SDK_AVAILABLE) return 'not-installed';
    await client();
    return 'available';
  } catch {
    return 'not-installed';
  }
}

function recordsFrom(permissions: { accessType: string; recordType: string }[]): HealthRecord[] {
  return HEALTH_RECORDS.filter((r) => permissions.some((p) => p.accessType === 'read' && p.recordType === r));
}

export async function requestHealthPermissions(): Promise<HealthRecord[]> {
  const hc = await client();
  const granted = await hc.requestPermission(
    HEALTH_RECORDS.map((recordType) => ({ accessType: 'read' as const, recordType })),
  );
  return recordsFrom(granted);
}

export async function getGrantedRecords(): Promise<HealthRecord[]> {
  const hc = await client();
  return recordsFrom(await hc.getGrantedPermissions());
}

/** Every record of `type` in the range, following Health Connect's pages. */
async function readAll<T extends HealthRecord>(hc: HealthConnectLib, type: T, from: Date, to: Date) {
  const records: RecordResult<T>[] = [];
  let pageToken: string | undefined;
  for (let page = 0; page < 200; page++) {
    const result = await hc.readRecords(type, {
      timeRangeFilter: { operator: 'between', startTime: from.toISOString(), endTime: to.toISOString() },
      ascendingOrder: true,
      pageToken,
    });
    records.push(...result.records);
    pageToken = result.pageToken || undefined;
    if (!pageToken) break;
  }
  return records;
}

/** Daily step totals in local days (Health Connect removes phone + watch duplicates). */
async function dailySteps(hc: HealthConnectLib, from: Date, to: Date): Promise<Record<string, number>> {
  const groups = await hc.aggregateGroupByPeriod({
    recordType: 'Steps',
    timeRangeFilter: { operator: 'between', startTime: from.toISOString(), endTime: to.toISOString() },
    timeRangeSlicer: { period: 'DAYS', length: 1 },
  });
  const out: Record<string, number> = {};
  // Period buckets start at local midnight, as a local date-time ("2026-12-12T00:00").
  for (const g of groups) if (g.result.COUNT_TOTAL > 0) out[g.startTime.slice(0, 10)] = g.result.COUNT_TOTAL;
  return out;
}

const heartSamples = (records: RecordResult<'HeartRate'>[]) =>
  records.flatMap((r) => r.samples.map((s) => ({ time: s.time, bpm: s.beatsPerMinute })));

export async function readHealthLog(from: Date, to: Date, records: readonly HealthRecord[]): Promise<HealthLog> {
  const hc = await client();
  const start = parseDayKey(dayKey(from)); // local midnight
  const nightStart = addDays(start, -2); // the first night started the evening before
  const has = (r: HealthRecord) => records.includes(r);
  const parts: HealthLog[] = [];

  const heart = has('HeartRate') ? heartSamples(await readAll(hc, 'HeartRate', nightStart, to)) : [];
  if (has('SleepSession')) {
    parts.push(asLog('sleep', sleepByWakeDay(await readAll(hc, 'SleepSession', nightStart, to), heart)));
  }
  if (has('HeartRate')) parts.push(asLog('heart', heartRateByDay(heart)));
  if (has('ExerciseSession'))
    parts.push(asLog('exercise', exerciseByDay(await readAll(hc, 'ExerciseSession', start, to))));
  if (has('Steps')) parts.push(asLog('steps', await dailySteps(hc, start, to)));
  if (has('HeartRateVariabilityRmssd')) {
    const readings = await readAll(hc, 'HeartRateVariabilityRmssd', start, to);
    parts.push(hrvByDay(readings.map((r) => ({ time: r.time, rmssdMs: r.heartRateVariabilityMillis }))));
  }
  // The day being read is still going on: mark how far it goes.
  parts.push({ [dayKey(to)]: { asOf: to.toISOString() } });
  return sliceLog(combineLogs(...parts), dayKey(start), dayKey(to));
}

export function openHealthSettings(): void {
  load()?.openHealthConnectSettings();
}

export function openHealthConnectInStore(): void {
  Linking.openURL(PLAY_STORE_URL).catch(() => Linking.openURL(PLAY_STORE_WEB_URL).catch(() => {}));
}

/* ------------------------------------------------------------------ */
/* Diagnostic (test builds)                                            */
/* ------------------------------------------------------------------ */

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** Reads one record type for the diagnostic: how many records, on how many days, how recent, and from which apps. */
async function inspect<T extends HealthRecord>(
  hc: HealthConnectLib,
  type: T,
  allowed: boolean,
  from: Date,
  to: Date,
  timeOf: (record: RecordResult<T>) => string,
): Promise<{ check: HealthTypeCheck; records: RecordResult<T>[] }> {
  const check: HealthTypeCheck = {
    type,
    granted: allowed,
    records: 0,
    days: 0,
    latest: null,
    origins: [],
    error: null,
  };
  if (!allowed) return { check, records: [] };
  try {
    const records = await readAll(hc, type, from, to);
    const times = records.map(timeOf);
    check.records = records.length;
    check.days = new Set(times.map((t) => dayKey(new Date(t)))).size;
    check.latest = times.reduce<string | null>((a, b) => (a === null || Date.parse(b) > Date.parse(a) ? b : a), null);
    check.origins = [...new Set(records.map((r) => r.metadata?.dataOrigin).filter((o): o is string => !!o))];
    return { check, records };
  } catch (e) {
    return { check: { ...check, error: errorText(e) }, records: [] };
  }
}

export async function runHealthDiagnostics(days: number, age: number | null): Promise<HealthDiagnostics> {
  const hc = await client();
  const granted = recordsFrom(
    await hc.requestPermission(HEALTH_RECORDS.map((recordType) => ({ accessType: 'read' as const, recordType }))),
  );
  const allowed = (type: HealthRecord) => granted.includes(type);
  const to = new Date();
  const from = addDays(parseDayKey(dayKey(to)), -(days - 1));
  const nightFrom = addDays(from, -1);

  const sleep = await inspect(hc, 'SleepSession', allowed('SleepSession'), nightFrom, to, (r) => r.endTime);
  const heart = await inspect(hc, 'HeartRate', allowed('HeartRate'), nightFrom, to, (r) => r.startTime);
  const exercise = await inspect(hc, 'ExerciseSession', allowed('ExerciseSession'), from, to, (r) => r.startTime);
  const steps = await inspect(hc, 'Steps', allowed('Steps'), from, to, (r) => r.startTime);
  const hrv = await inspect(
    hc,
    'HeartRateVariabilityRmssd',
    allowed('HeartRateVariabilityRmssd'),
    from,
    to,
    (r) => r.time,
  );

  const fromKey = dayKey(from);
  const samples = heartSamples(heart.records);
  const nights = Object.entries(sleepByWakeDay(sleep.records, samples))
    .filter(([day]) => day >= fromKey)
    .sort(([a], [b]) => (a < b ? 1 : -1))
    .map(([day, s]) => ({
      day,
      score: sleepScore(s, age),
      hours: s.hours,
      staged: s.staged,
      bpm: s.sleepingHr ?? null,
    }));
  const heartDays = heartRateByDay(samples);
  const workouts = exerciseByDay(exercise.records);
  const dayList = Array.from({ length: days }, (_, i) => dayKey(addDays(from, days - 1 - i))).map((day) => ({
    day,
    hrMinutes: heartDays[day]?.minutes ?? 0,
    exerciseMinutes: workouts[day]?.minutes ?? 0,
  }));

  return {
    from: from.toISOString(),
    to: to.toISOString(),
    types: [sleep.check, heart.check, exercise.check, steps.check, hrv.check],
    nights,
    days: dayList,
  };
}

// Same functions and types as the iOS/web file, checked by TypeScript.
({
  HEALTH_SUPPORTED,
  getHealthAvailability,
  requestHealthPermissions,
  getGrantedRecords,
  readHealthLog,
  openHealthSettings,
  openHealthConnectInStore,
  runHealthDiagnostics,
}) satisfies typeof Stub;
