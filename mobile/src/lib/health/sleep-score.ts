/**
 * Our own sleep score (0–100) for one night, tuned for people with multiple sclerosis, from what Health Connect gives for
 * every watch: the sleep session and, when the watch records them, its stages. Pure TypeScript (tested in
 * scripts/health-smoke.ts).
 *
 * Ranges from the US National Sleep Foundation's expert panels:
 * - Duration: 7–9 h recommended for adults, 7–8 h from 65 (Hirshkowitz et al., Sleep Health 2015;1:233-243).
 * - Continuity: at most 1 awakening longer than 5 minutes and at most 20 minutes awake after first falling asleep
 *   (Ohayon et al., Sleep Health 2017;3:6-19).
 *
 * Weights (team decisions 2026-12-12): duration is at least 70 % of the score (70 points). The other 30 go to continuity,
 * because sleep in MS is above all fragmented (awakenings from nocturia, spasticity, pain, restless legs): time awake after
 * falling asleep 14, awakenings 9, efficiency 7. Efficiency weighs least because it largely repeats the time awake (both
 * count the same minutes) and depends on how each watch marks the start of the night; it is also stricter than the NSF's
 * ≥ 85 %: full
 * points only from 90 %, none at 80 % or less. ⚠️ The weights and the slopes outside the ranges are our design choice, not a
 * validated scale (see SCORE). Stage types (light/deep/REM) are not scored: the panel found no consensus on them, and wrist
 * watches estimate them roughly; stages are only used to tell asleep from awake. Without stages only duration is known, and
 * the score is the duration part on a 0–100 scale.
 */
import { dayKey } from '@/lib/dates';

import type { SleepSummary } from './types';

export type SleepSessionInput = {
  startTime: string;
  endTime: string;
  stages?: { startTime: string; endTime: string; stage: number }[];
};

export type HeartRateSampleInput = { time: string; bpm: number };

/** Health Connect `SleepStageType` values that are not sleep: awake (1), out of bed (3), awake in bed (7). */
const AWAKE_STAGES = new Set([1, 3, 7]);
/** A night belongs to the day of its end time + 6 h: a sleep that ends after 18:00 counts for the next day. */
const WAKE_DAY_SHIFT_MS = 6 * 3_600_000;

/** Ranges and points of the score. Change here and the whole app follows (scores are never stored). */
export const SCORE = {
  duration: {
    points: 70,
    minHours: 7,
    maxHours: 9,
    maxHoursFrom65: 8,
    zeroAtHours: 4,
    lossPerHourAbove: 18,
    floorAbove: 30,
  },
  waso: { points: 14, goodMin: 20, zeroAtMin: 60 },
  awakenings: { points: 9, good: 1, zeroAt: 4, minLengthMin: 5 },
  efficiency: { points: 7, good: 0.9, zeroAt: 0.8 },
} as const;

type Interval = [number, number];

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

const total = (intervals: Interval[]) => intervals.reduce((sum, [a, b]) => sum + (b - a), 0);
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const round2 = (v: number) => Math.round(v * 100) / 100;

type Period = { start: number; end: number; asleep: Interval[]; staged: boolean };

/**
 * The main sleep of each wake-up day. Sessions that overlap (the same night written by two apps) form one period; if any
 * of them has stages, only the staged ones say when the person was asleep (an unstaged copy would hide the awakenings).
 * The longest period of the day is the main sleep; shorter ones (naps) are left out.
 */
export function mainSleepByWakeDay(sessions: SleepSessionInput[]): Map<string, Period> {
  const parsed = sessions
    .map((s) => ({ ...s, start: Date.parse(s.startTime), end: Date.parse(s.endTime) }))
    .filter((s) => s.end > s.start)
    .sort((a, b) => a.start - b.start);

  const groups: (typeof parsed)[] = [];
  for (const s of parsed) {
    const group = groups[groups.length - 1];
    const groupEnd = group ? Math.max(...group.map((g) => g.end)) : -Infinity;
    if (group && s.start < groupEnd) group.push(s);
    else groups.push([s]);
  }

  const out = new Map<string, Period>();
  for (const group of groups) {
    const staged = group.filter((s) => s.stages?.length);
    const asleep = merge(
      staged.length
        ? staged.flatMap((s) =>
            s
              .stages!.filter((st) => !AWAKE_STAGES.has(st.stage))
              .map((st): Interval => [Date.parse(st.startTime), Date.parse(st.endTime)])
              .filter(([a, b]) => b > a),
          )
        : group.map((s): Interval => [s.start, s.end]),
    );
    if (!asleep.length) continue;
    const period: Period = {
      start: Math.min(...group.map((s) => s.start)),
      end: Math.max(...group.map((s) => s.end)),
      asleep,
      staged: staged.length > 0,
    };
    const day = dayKey(new Date(period.end + WAKE_DAY_SHIFT_MS));
    const current = out.get(day);
    if (!current || total(period.asleep) > total(current.asleep)) out.set(day, period);
  }
  return out;
}

/** Mean heart rate inside the asleep intervals (samples sorted or not), or undefined without samples. */
function sleepingHeartRate(asleep: Interval[], samples: { t: number; bpm: number }[]): number | undefined {
  let sum = 0;
  let n = 0;
  for (const p of samples) {
    if (asleep.some(([a, b]) => p.t >= a && p.t <= b)) {
      sum += p.bpm;
      n += 1;
    }
  }
  return n ? Math.round((sum / n) * 10) / 10 : undefined;
}

/** The night's summary in the terms of the score. */
export function summarisePeriod(period: Period, samples: { t: number; bpm: number }[] = []): SleepSummary {
  const hours = total(period.asleep) / 3_600_000;
  const spanHours = (period.end - period.start) / 3_600_000;
  // Gaps between asleep intervals = time awake after first falling asleep (WASO) and the awakenings.
  const gapsMin = period.asleep.slice(1).map(([a], i) => (a - period.asleep[i][1]) / 60_000);
  return {
    hours: round2(hours),
    spanHours: round2(spanHours),
    efficiency: period.staged ? round2(hours / spanHours) : null,
    wasoMin: period.staged ? Math.round(gapsMin.reduce((s, g) => s + g, 0)) : null,
    awakenings: period.staged ? gapsMin.filter((g) => g > SCORE.awakenings.minLengthMin).length : null,
    staged: period.staged,
    sleepingHr: sleepingHeartRate(period.asleep, samples),
  };
}

/** Main sleep of each wake-up day, with the heart rate while asleep when samples are given. */
export function sleepByWakeDay(
  sessions: SleepSessionInput[],
  heartRate: HeartRateSampleInput[] = [],
): Record<string, SleepSummary> {
  const samples = heartRate
    .map((s) => ({ t: Date.parse(s.time), bpm: s.bpm }))
    .filter((s) => Number.isFinite(s.t) && s.bpm > 0)
    .sort((a, b) => a.t - b.t);
  // First sample at or after `t` (binary search), so each night only looks at its own samples.
  const from = (t: number) => {
    let lo = 0;
    let hi = samples.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (samples[mid].t < t) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  };
  const out: Record<string, SleepSummary> = {};
  for (const [day, period] of mainSleepByWakeDay(sessions)) {
    out[day] = summarisePeriod(period, samples.slice(from(period.start), from(period.end + 1)));
  }
  return out;
}

/** Points of each part (for the explanation on screen) and the total, 0–100. `age` only changes the duration range (65+). */
export function sleepScoreParts(s: SleepSummary, age: number | null = null) {
  const d = SCORE.duration;
  const maxHours = age !== null && age >= 65 ? d.maxHoursFrom65 : d.maxHours;
  const durationShare =
    s.hours < d.minHours
      ? clamp01((s.hours - d.zeroAtHours) / (d.minHours - d.zeroAtHours))
      : s.hours <= maxHours
        ? 1
        : Math.max(d.floorAbove, d.points - d.lossPerHourAbove * (s.hours - maxHours)) / d.points;
  const duration = d.points * durationShare;
  if (!s.staged || s.efficiency === null || s.wasoMin === null || s.awakenings === null) {
    return { duration, efficiency: null, waso: null, awakenings: null, score: Math.round(durationShare * 100) };
  }
  const e = SCORE.efficiency;
  const w = SCORE.waso;
  const a = SCORE.awakenings;
  const efficiency = e.points * clamp01((s.efficiency - e.zeroAt) / (e.good - e.zeroAt));
  const waso = w.points * clamp01((w.zeroAtMin - s.wasoMin) / (w.zeroAtMin - w.goodMin));
  const awakenings = a.points * clamp01((a.zeroAt - s.awakenings) / (a.zeroAt - a.good));
  return { duration, efficiency, waso, awakenings, score: Math.round(duration + efficiency + waso + awakenings) };
}

export function sleepScore(s: SleepSummary, age: number | null = null): number {
  return sleepScoreParts(s, age).score;
}
