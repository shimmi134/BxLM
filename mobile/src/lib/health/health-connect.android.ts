/**
 * Health Connect reader (Android). Reads only what the model needs, read-only: sleep sessions, steps and heart rate
 * variability (RMSSD). Records are summarised per day on the phone (`aggregate.ts`); nothing is sent anywhere.
 *
 * Library: react-native-health-connect (its Expo config plugin is in app.json). It needs a development build: in Expo
 * Go the native module is missing, so every function here reports "not-linked" instead of crashing.
 */
import { Linking } from 'react-native';
import type { RecordResult } from 'react-native-health-connect';

import { addDays, dayKey, parseDayKey } from '@/lib/dates';

import {
  combineLogs,
  hrvByDay,
  sleepByWakeDay,
  sleepingHeartRateByWakeDay,
  sliceLog,
  stepsByDay,
  type StepsBucketInput,
} from './aggregate';
import type * as Stub from './health-connect';
import {
  HEALTH_METRICS,
  type HealthAvailability,
  type HealthDiagnostics,
  type HealthLog,
  type HealthMetric,
  type HealthTypeCheck,
} from './types';

type HealthConnectLib = typeof import('react-native-health-connect');

const RECORD_TYPE = {
  sleep: 'SleepSession',
  activity: 'Steps',
  stress: 'HeartRateVariabilityRmssd',
} as const satisfies Record<HealthMetric, string>;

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

function metricsFrom(permissions: { accessType: string; recordType: string }[]): HealthMetric[] {
  return HEALTH_METRICS.filter((m) =>
    permissions.some((p) => p.accessType === 'read' && p.recordType === RECORD_TYPE[m]),
  );
}

export async function requestHealthPermissions(): Promise<HealthMetric[]> {
  const hc = await client();
  const granted = await hc.requestPermission(
    HEALTH_METRICS.map((m) => ({ accessType: 'read' as const, recordType: RECORD_TYPE[m] })),
  );
  return metricsFrom(granted);
}

export async function getGrantedMetrics(): Promise<HealthMetric[]> {
  const hc = await client();
  return metricsFrom(await hc.getGrantedPermissions());
}

/** Every record of `type` in the range, following Health Connect's pages. */
async function readAll<T extends (typeof RECORD_TYPE)[HealthMetric] | 'HeartRate'>(
  hc: HealthConnectLib,
  type: T,
  from: Date,
  to: Date,
) {
  const records: RecordResult<T>[] = [];
  let pageToken: string | undefined;
  for (let page = 0; page < 50; page++) {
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

/** Hourly step totals from local midnight of `from` to `to`, a week per request. */
async function hourlySteps(hc: HealthConnectLib, from: Date, to: Date): Promise<StepsBucketInput[]> {
  const buckets: StepsBucketInput[] = [];
  for (let start = from; start < to; start = addDays(start, 7)) {
    const end = addDays(start, 7) < to ? addDays(start, 7) : to;
    const groups = await hc.aggregateGroupByDuration({
      recordType: 'Steps',
      timeRangeFilter: { operator: 'between', startTime: start.toISOString(), endTime: end.toISOString() },
      timeRangeSlicer: { duration: 'HOURS', length: 1 },
    });
    for (const g of groups) buckets.push({ startTime: g.startTime, endTime: g.endTime, count: g.result.COUNT_TOTAL });
  }
  return buckets;
}

export async function readHealthLog(from: Date, to: Date, metrics: readonly HealthMetric[]): Promise<HealthLog> {
  const hc = await client();
  const start = parseDayKey(dayKey(from)); // local midnight
  const parts: HealthLog[] = [];

  if (metrics.includes('sleep')) {
    // From 18:00 two days before: a night that ends on the first day started the evening before.
    const sessions = await readAll(hc, 'SleepSession', addDays(start, -2), to);
    const hours = sleepByWakeDay(sessions);
    parts.push(Object.fromEntries(Object.entries(hours).map(([day, sleepHours]) => [day, { sleepHours }])));
  }
  if (metrics.includes('activity')) {
    parts.push(stepsByDay(await hourlySteps(hc, start, to), to));
  }
  if (metrics.includes('stress')) {
    const readings = await readAll(hc, 'HeartRateVariabilityRmssd', start, to);
    parts.push(hrvByDay(readings.map((r) => ({ time: r.time, rmssdMs: r.heartRateVariabilityMillis }))));
  }
  return sliceLog(combineLogs(...parts), dayKey(start), dayKey(to));
}

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));

type CheckedType = HealthTypeCheck['type'];

/** Reads one record type for the diagnostic: how many records, on how many days, how recent, and from which apps. */
async function inspect<T extends CheckedType>(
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

export async function runHealthDiagnostics(days: number): Promise<HealthDiagnostics> {
  const hc = await client();
  const types: CheckedType[] = [...HEALTH_METRICS.map((m) => RECORD_TYPE[m]), 'HeartRate'];
  const granted = await hc.requestPermission(types.map((recordType) => ({ accessType: 'read' as const, recordType })));
  const allowed = (type: CheckedType) => granted.some((p) => p.accessType === 'read' && p.recordType === type);
  const to = new Date();
  const from = addDays(parseDayKey(dayKey(to)), -(days - 1));
  const nightFrom = addDays(from, -1); // the first night started the evening before

  const sleep = await inspect(hc, 'SleepSession', allowed('SleepSession'), nightFrom, to, (r) => r.endTime);
  const steps = await inspect(hc, 'Steps', allowed('Steps'), from, to, (r) => r.startTime);
  const hrv = await inspect(
    hc,
    'HeartRateVariabilityRmssd',
    allowed('HeartRateVariabilityRmssd'),
    from,
    to,
    (r) => r.time,
  );
  const heart = await inspect(hc, 'HeartRate', allowed('HeartRate'), nightFrom, to, (r) => r.startTime);

  const hours = sleepByWakeDay(sleep.records);
  const samples = heart.records.flatMap((r) => r.samples.map((x) => ({ time: x.time, bpm: x.beatsPerMinute })));
  const sleepingHr = sleepingHeartRateByWakeDay(sleep.records, samples);
  const fromKey = dayKey(from);
  const nights = Object.entries(hours)
    .filter(([day]) => day >= fromKey)
    .sort(([a], [b]) => (a < b ? 1 : -1))
    .map(([day, sleepHours]) => ({
      day,
      sleepHours,
      bpm: sleepingHr[day]?.bpm ?? null,
      samples: sleepingHr[day]?.samples ?? 0,
    }));

  return {
    from: from.toISOString(),
    to: to.toISOString(),
    types: [sleep.check, steps.check, hrv.check, heart.check],
    nights,
  };
}

export function openHealthSettings(): void {
  load()?.openHealthConnectSettings();
}

export function openHealthConnectInStore(): void {
  Linking.openURL(PLAY_STORE_URL).catch(() => Linking.openURL(PLAY_STORE_WEB_URL).catch(() => {}));
}

// Same functions and types as the iOS/web file, checked by TypeScript.
({
  HEALTH_SUPPORTED,
  getHealthAvailability,
  requestHealthPermissions,
  getGrantedMetrics,
  readHealthLog,
  openHealthSettings,
  openHealthConnectInStore,
  runHealthDiagnostics,
}) satisfies typeof Stub;
