/**
 * Turns Health Connect records into one summary per local day (pure functions, no React Native imports, so they can
 * be tested in Node: scripts/health-smoke.ts).
 *
 * - Sleep: hours asleep in the sessions that end between 18:00 of the day before and 18:00 of the day ("last night", plus
 *   any nap that ends before 18:00). Awake and out-of-bed stages are not counted. Overlapping sessions written by two apps
 *   are merged, so a night is never counted twice.
 * - Steps: hourly totals from Health Connect's aggregation (which removes duplicates between phone and watch), added up
 *   per local day, plus the running total at the end of each hour.
 * - HRV: geometric mean of the day's RMSSD readings (RMSSD is skewed, so it is averaged on the log scale).
 */
import { addDays, dayKey, parseDayKey } from '@/lib/dates';

import type { HealthDay, HealthLog, HealthMetric } from './types';

export type SleepSessionInput = {
  startTime: string;
  endTime: string;
  stages?: { startTime: string; endTime: string; stage: number }[];
};
export type StepsBucketInput = { startTime: string; endTime: string; count: number };
export type HrvReadingInput = { time: string; rmssdMs: number };

/** Health Connect `SleepStageType` values that are not sleep: awake (1), out of bed (3), awake in bed (7). */
const NOT_ASLEEP_STAGES = new Set([1, 3, 7]);
/** A session belongs to the day of its end time + 6 h: everything that ends after 18:00 counts for the next day. */
const WAKE_DAY_SHIFT_MS = 6 * 3_600_000;

type Interval = [number, number];

/** Overlapping intervals joined, sorted by start. */
function merge(intervals: Interval[]): Interval[] {
  const sorted = [...intervals].sort((a, b) => a[0] - b[0]);
  const out: Interval[] = [];
  for (const [s, e] of sorted) {
    const last = out[out.length - 1];
    if (last && s <= last[1]) last[1] = Math.max(last[1], e);
    else out.push([s, e]);
  }
  return out;
}

const round2 = (v: number) => Math.round(v * 100) / 100;

/** Asleep intervals of each wake-up day (awake and out-of-bed stages left out), merged so overlaps count once. */
function asleepByWakeDay(sessions: SleepSessionInput[]): Map<string, Interval[]> {
  const byDay = new Map<string, Interval[]>();
  for (const s of sessions) {
    const start = Date.parse(s.startTime);
    const end = Date.parse(s.endTime);
    if (!(end > start)) continue;
    const asleep: Interval[] = s.stages?.length
      ? s.stages
          .filter((st) => !NOT_ASLEEP_STAGES.has(st.stage))
          .map((st): Interval => [Date.parse(st.startTime), Date.parse(st.endTime)])
          .filter(([a, b]) => b > a)
      : [[start, end]];
    const day = dayKey(new Date(end + WAKE_DAY_SHIFT_MS));
    byDay.set(day, [...(byDay.get(day) ?? []), ...asleep]);
  }
  for (const [day, intervals] of byDay) byDay.set(day, merge(intervals));
  return byDay;
}

/** Hours asleep per wake-up day. */
export function sleepByWakeDay(sessions: SleepSessionInput[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [day, intervals] of asleepByWakeDay(sessions)) {
    const hours = intervals.reduce((sum, [a, b]) => sum + (b - a), 0) / 3_600_000;
    if (hours > 0) out[day] = round2(hours);
  }
  return out;
}

export type HeartRateSampleInput = { time: string; bpm: number };

/**
 * Mean heart rate while asleep, per wake-up day (same day rule as sleep): only samples inside asleep intervals count.
 * A proposal to stand in for HRV as the stress input on watches that do not share HRV (not used by the model yet).
 */
export function sleepingHeartRateByWakeDay(
  sessions: SleepSessionInput[],
  samples: HeartRateSampleInput[],
): Record<string, { bpm: number; samples: number }> {
  const intervals = [...asleepByWakeDay(sessions)]
    .flatMap(([day, list]) => list.map(([a, b]) => ({ day, a, b })))
    .sort((x, y) => x.a - y.a);
  const points = samples
    .map((s) => ({ t: Date.parse(s.time), bpm: s.bpm }))
    .filter((p) => Number.isFinite(p.t) && p.bpm > 0)
    .sort((x, y) => x.t - y.t);
  const sums = new Map<string, { total: number; n: number }>();
  let i = 0;
  for (const p of points) {
    while (i < intervals.length && intervals[i].b < p.t) i++;
    if (i >= intervals.length) break;
    const iv = intervals[i];
    if (p.t < iv.a) continue;
    const acc = sums.get(iv.day) ?? { total: 0, n: 0 };
    acc.total += p.bpm;
    acc.n += 1;
    sums.set(iv.day, acc);
  }
  const out: Record<string, { bpm: number; samples: number }> = {};
  for (const [day, { total, n }] of sums) out[day] = { bpm: Math.round((total / n) * 10) / 10, samples: n };
  return out;
}

/**
 * Daily steps from hourly buckets. Days without any step are left out (no phone or watch data, not "0 steps").
 * `readAt` marks how far the current day goes.
 */
export function stepsByDay(buckets: StepsBucketInput[], readAt: Date): HealthLog {
  const hourly = new Map<string, number[]>();
  for (const b of buckets) {
    if (!(b.count > 0)) continue;
    const start = new Date(b.startTime);
    const day = dayKey(start);
    const hours = hourly.get(day) ?? new Array<number>(24).fill(0);
    hours[start.getHours()] += b.count;
    hourly.set(day, hours);
  }
  const readDay = dayKey(readAt);
  const out: HealthLog = {};
  for (const [day, hours] of hourly) {
    let running = 0;
    const cumulative = hours.map((h) => (running += h));
    if (running <= 0) continue;
    out[day] = {
      steps: running,
      stepsByHour: cumulative,
      ...(day === readDay ? { stepsAsOf: readAt.toISOString() } : {}),
    };
  }
  return out;
}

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

/** Fields of `HealthDay` that hold each metric. */
export const METRIC_FIELDS: Record<HealthMetric, (keyof HealthDay)[]> = {
  sleep: ['sleepHours'],
  activity: ['steps', 'stepsByHour', 'stepsAsOf'],
  stress: ['hrvRmssd', 'hrvReadings'],
};

/** Combines per-metric logs into one log. */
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
 * The stored log after a sync that read `metrics` from `fromKey` to `toKey`: inside that window the fresh values replace
 * the old ones (so data deleted in Health Connect disappears here too); outside it the old days are kept. Metrics that are
 * no longer allowed are removed from every day.
 */
export function mergeHealthWindow(
  prev: HealthLog,
  fresh: HealthLog,
  fromKey: string,
  toKey: string,
  metrics: readonly HealthMetric[],
): HealthLog {
  const allowed = new Set(metrics);
  const out: HealthLog = {};
  const days = new Set([...Object.keys(prev), ...Object.keys(fresh)]);
  for (const day of days) {
    const inWindow = day >= fromKey && day <= toKey;
    const next: HealthDay = {};
    for (const metric of Object.keys(METRIC_FIELDS) as HealthMetric[]) {
      if (!allowed.has(metric)) continue;
      const source = inWindow ? fresh[day] : prev[day];
      for (const field of METRIC_FIELDS[metric]) {
        const value = source?.[field];
        if (value !== undefined) (next as Record<string, unknown>)[field] = value;
      }
    }
    if (Object.keys(next).length) out[day] = next;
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
