/**
 * Helpers that turn Health Connect records into one summary per local day and keep the stored log up to date (pure
 * functions, no React Native imports, tested in scripts/health-smoke.ts). Sleep: `sleep-score.ts`. Heart rate and
 * workouts: `exertion.ts`.
 *
 * - Steps: Health Connect's daily totals (it removes duplicates between phone and watch). Shown only.
 * - HRV: geometric mean of the day's RMSSD readings (RMSSD is skewed, so it is averaged on the log scale).
 */
import { addDays, dayKey, parseDayKey } from '@/lib/dates';

import type { HealthDay, HealthLog, HealthRecord } from './types';

export type HrvReadingInput = { time: string; rmssdMs: number };

const round2 = (v: number) => Math.round(v * 100) / 100;

/** Daily HRV (RMSSD, ms) as the geometric mean of the day's readings. */
export function hrvByDay(readings: HrvReadingInput[]): HealthLog {
  const byDay = new Map<string, number[]>();
  for (const r of readings) {
    if (!(r.rmssdMs > 0)) continue;
    const day = dayKey(new Date(r.time));
    byDay.set(day, [...(byDay.get(day) ?? []), Math.log(r.rmssdMs)]);
  }
  const out: HealthLog = {};
  for (const [day, logs] of byDay) {
    out[day] = { hrvRmssd: round2(Math.exp(logs.reduce((s, v) => s + v, 0) / logs.length)), hrvReadings: logs.length };
  }
  return out;
}

/** Puts one value per day into the log shape: `{ day: { [field]: value } }`. */
export function asLog<K extends keyof HealthDay>(field: K, byDay: Record<string, HealthDay[K]>): HealthLog {
  return Object.fromEntries(Object.entries(byDay).map(([day, value]) => [day, { [field]: value }]));
}

/** Fields of `HealthDay` that come from each Health Connect record type. */
export const RECORD_FIELDS: Record<HealthRecord, (keyof HealthDay)[]> = {
  SleepSession: ['sleep'],
  HeartRate: ['heart'],
  ExerciseSession: ['exercise'],
  Steps: ['steps'],
  HeartRateVariabilityRmssd: ['hrvRmssd', 'hrvReadings'],
};

/** Combines per-type logs into one log. */
export function combineLogs(...logs: HealthLog[]): HealthLog {
  const out: HealthLog = {};
  for (const log of logs) {
    for (const [day, values] of Object.entries(log)) out[day] = { ...out[day], ...values };
  }
  return out;
}

/** Keeps only days from `fromKey` to `toKey` (both included). */
export function sliceLog(log: HealthLog, fromKey: string, toKey: string): HealthLog {
  return Object.fromEntries(Object.entries(log).filter(([day]) => day >= fromKey && day <= toKey));
}

/**
 * The stored log after a sync that read `records` from `fromKey` to `toKey`: inside that window the fresh values replace
 * the old ones (so data deleted in Health Connect disappears here too); outside it the old days are kept. Data of record
 * types that are no longer allowed is removed from every day (heart rate while asleep too, when heart rate is revoked).
 */
export function mergeHealthWindow(
  prev: HealthLog,
  fresh: HealthLog,
  fromKey: string,
  toKey: string,
  records: readonly HealthRecord[],
): HealthLog {
  const allowed = new Set(records);
  const out: HealthLog = {};
  const days = new Set([...Object.keys(prev), ...Object.keys(fresh)]);
  for (const day of days) {
    const inWindow = day >= fromKey && day <= toKey;
    const source = inWindow ? fresh[day] : prev[day];
    const next: HealthDay = {};
    for (const record of allowed) {
      for (const field of RECORD_FIELDS[record]) {
        const value = source?.[field];
        if (value !== undefined) (next as Record<string, unknown>)[field] = value;
      }
    }
    if (next.sleep && !allowed.has('HeartRate')) {
      const { sleepingHr: _dropped, ...sleep } = next.sleep;
      next.sleep = sleep;
    }
    if (Object.keys(next).length) {
      if (inWindow && fresh[day]?.asOf) next.asOf = fresh[day].asOf;
      out[day] = next;
    }
  }
  return out;
}

/** First day to read in a sync: a few days before the last sync (watches upload late), or `firstSyncDays` back the first time. */
export function syncStartDay(now: Date, lastSyncDay: string | null, firstSyncDays: number, maxDays: number): Date {
  const today = parseDayKey(dayKey(now)); // local midnight
  const earliest = addDays(today, -(maxDays - 1));
  const start = lastSyncDay ? addDays(parseDayKey(lastSyncDay), -3) : addDays(today, -(firstSyncDays - 1));
  return start < earliest ? earliest : start;
}
