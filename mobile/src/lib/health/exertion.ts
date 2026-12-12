/**
 * Hard exertion ("esforç dur") of a day, to catch excessive exercise in people with multiple sclerosis. Walking and other
 * moderate activity count 0: MS exercise guidelines recommend moderate exercise (and vigorous work only up to about RPE 15,
 * "70 % VO2peak or 80 % HRpeak"; Canadian MS guidelines, Kim et al. 2019), so what this measures is effort at and beyond
 * the top of that range. Pure TypeScript (tested in scripts/health-smoke.ts).
 *
 *   hard exertion = vigorous minutes + 3 × very hard minutes          ("vigorous-equivalent minutes")
 *
 * - From heart rate (preferred): intensity by heart-rate reserve (HRR), ACSM's bands: vigorous 60–84 % HRR, very hard to
 *   maximal ≥ 85 % HRR; below 60 % (light and moderate, e.g. walking) counts 0. HRmax = 208 − 0.7 × age (Tanaka et al.,
 *   J Am Coll Cardiol 2001;37:153-6); resting heart rate = the person's median heart rate while asleep over the last 28
 *   nights. Needs the person's age.
 * - From logged workouts (no usable heart rate, or no age): only vigorous types count (running, HIIT, swimming…, ≥ 6 METs),
 *   1 per minute; walking, cycling, yoga and the rest count 0. A workout can't tell "very hard" apart, so it never gets ×3.
 *
 * ⚠️ The ×3 weight of very hard minutes is our design choice (it makes a short all-out effort weigh like a long hard one).
 * Heart-rate zones assume a normal heart-rate response: beta-blockers and MS-related autonomic dysfunction can blunt it, so
 * the person's own history (the model compares with it) matters more than the absolute minutes.
 */
import { addDays, dayKey, parseDayKey } from '@/lib/dates';

import type { ExerciseDay, HealthLog, HeartRateDay } from './types';

export type HeartRateSampleInput = { time: string; bpm: number };
export type ExerciseSessionInput = { startTime: string; endTime: string; exerciseType: number };

export const HR_BANDS = { start: 30, width: 5, count: 40 } as const; // 30–229 bpm, last band open-ended
/** A sample counts for the time until the next one, at most this long (watches sample sparsely at rest). */
const MAX_SAMPLE_MINUTES = 5;
/** With fewer minutes of heart rate than this, the watch was not worn enough to say "no exertion today". */
export const MIN_HEART_MINUTES = 240;
/** Nights used for the resting heart rate, and how many are needed. */
const REST_NIGHTS = 28;
const MIN_REST_NIGHTS = 3;
export const HRR_BANDS = { vigorous: 0.6, veryHard: 0.85 } as const;
/** Weight of a very hard minute (≥ 85 % HRR) against a vigorous one. */
export const VERY_HARD_WEIGHT = 3;

/** Minutes per 5-bpm band for each local day. Duplicates (two apps, same moment) add no time: duration = gap to next sample. */
export function heartRateByDay(samples: HeartRateSampleInput[]): Record<string, HeartRateDay> {
  const points = samples
    .map((s) => ({ t: Date.parse(s.time), bpm: s.bpm }))
    .filter((p) => Number.isFinite(p.t) && p.bpm > 0)
    .sort((a, b) => a.t - b.t);
  const out: Record<string, HeartRateDay> = {};
  points.forEach((p, i) => {
    const next = points[i + 1];
    const minutes = Math.min(MAX_SAMPLE_MINUTES, next ? (next.t - p.t) / 60_000 : 1);
    if (minutes <= 0) return;
    const day = dayKey(new Date(p.t));
    const entry = (out[day] ??= { bands: new Array<number>(HR_BANDS.count).fill(0), minutes: 0 });
    const band = Math.max(0, Math.min(HR_BANDS.count - 1, Math.floor((p.bpm - HR_BANDS.start) / HR_BANDS.width)));
    entry.bands[band] += minutes;
    entry.minutes += minutes;
  });
  for (const entry of Object.values(out)) {
    entry.bands = entry.bands.map((m) => Math.round(m * 10) / 10);
    entry.minutes = Math.round(entry.minutes);
  }
  return out;
}

/** Health Connect `ExerciseSessionRecord` types counted as vigorous (≥ 6 METs); any other counts 0. */
const VIGOROUS_TYPES = new Set([
  5, // basketball
  10, // boot camp
  11, // boxing
  28, // American football
  29, // Australian football
  35, // handball
  36, // high-intensity interval training
  38, // ice hockey
  41, // jump rope
  44, // martial arts
  53, // rowing
  54, // rowing machine
  55, // rugby
  56, // running
  57, // treadmill running
  64, // soccer
  66, // squash
  68, // stair climbing
  69, // stair climbing machine
  73, // open-water swimming
  74, // pool swimming
  80, // water polo
]);
export const isVigorousWorkout = (type: number) => VIGOROUS_TYPES.has(type);

/** Workout minutes per start day, and how many were vigorous. Overlapping sessions (two apps) count once, vigorous if either is. */
export function exerciseByDay(sessions: ExerciseSessionInput[]): Record<string, ExerciseDay> {
  const parsed = sessions
    .map((s) => ({
      start: Date.parse(s.startTime),
      end: Date.parse(s.endTime),
      vigorous: isVigorousWorkout(s.exerciseType),
    }))
    .filter((s) => s.end > s.start)
    .sort((a, b) => a.start - b.start);
  const groups: { start: number; end: number; vigorous: boolean }[] = [];
  for (const s of parsed) {
    const last = groups[groups.length - 1];
    if (last && s.start < last.end) {
      last.end = Math.max(last.end, s.end);
      last.vigorous ||= s.vigorous;
    } else groups.push({ ...s });
  }
  const out: Record<string, ExerciseDay> = {};
  for (const g of groups) {
    const day = dayKey(new Date(g.start));
    const minutes = (g.end - g.start) / 60_000;
    const e = (out[day] ??= { minutes: 0, vigorousMin: 0, sessions: 0 });
    e.minutes += minutes;
    e.sessions += 1;
    if (g.vigorous) e.vigorousMin += minutes;
  }
  for (const e of Object.values(out)) {
    e.minutes = Math.round(e.minutes);
    e.vigorousMin = Math.round(e.vigorousMin);
  }
  return out;
}

export const maxHeartRate = (age: number) => 208 - 0.7 * age;

/** Resting heart rate on `day`: median heart rate while asleep over the 28 nights up to that day (null with < 3 nights). */
export function restingHeartRate(log: HealthLog, day: string): number | null {
  const from = dayKey(addDays(parseDayKey(day), -(REST_NIGHTS - 1)));
  const values = Object.entries(log)
    .filter(([d, v]) => d >= from && d <= day && v.sleep?.sleepingHr !== undefined)
    .map(([, v]) => v.sleep!.sleepingHr!)
    .sort((a, b) => a - b);
  if (values.length < MIN_REST_NIGHTS) return null;
  const mid = values.length >> 1;
  return values.length % 2 ? values[mid] : (values[mid - 1] + values[mid]) / 2;
}

/** Minutes in the vigorous (60–84 % HRR) and very hard (≥ 85 % HRR) bands; a 5-bpm band is split in proportion when a limit falls inside. */
export function zoneMinutes(heart: HeartRateDay, rest: number, max: number): { vigorous: number; veryHard: number } {
  const vigorousFrom = rest + HRR_BANDS.vigorous * (max - rest);
  const veryHardFrom = rest + HRR_BANDS.veryHard * (max - rest);
  let vigorous = 0;
  let veryHard = 0;
  heart.bands.forEach((minutes, i) => {
    if (!minutes) return;
    const lo = HR_BANDS.start + i * HR_BANDS.width;
    const hi = i === HR_BANDS.count - 1 ? Infinity : lo + HR_BANDS.width;
    const share = (a: number, b: number) =>
      hi === Infinity ? (lo >= a && lo < b ? 1 : 0) : Math.max(0, Math.min(hi, b) - Math.max(lo, a)) / (hi - lo);
    vigorous += minutes * share(vigorousFrom, veryHardFrom);
    veryHard += minutes * share(veryHardFrom, Infinity);
  });
  return { vigorous: Math.round(vigorous), veryHard: Math.round(veryHard) };
}

export type Exertion = {
  /** Vigorous-equivalent minutes: vigorous + 3 × very hard. */
  load: number;
  vigorousMin: number;
  veryHardMin: number;
  source: 'heart-rate' | 'workouts';
};

/** Why exertion can't come from heart rate today (shown on screen), or null when it can. */
export function heartRateBlocker(
  log: HealthLog,
  day: string,
  age: number | null,
): 'no-age' | 'no-rest' | 'not-worn' | null {
  if ((log[day]?.heart?.minutes ?? 0) < MIN_HEART_MINUTES) return 'not-worn';
  if (age === null) return 'no-age';
  if (restingHeartRate(log, day) === null) return 'no-rest';
  return null;
}

/** The day's hard exertion: from heart rate when possible, otherwise from logged workouts, otherwise null (unknown). */
export function dailyExertion(log: HealthLog, day: string, age: number | null): Exertion | null {
  const entry = log[day];
  if (entry?.heart && heartRateBlocker(log, day, age) === null) {
    const { vigorous, veryHard } = zoneMinutes(entry.heart, restingHeartRate(log, day)!, maxHeartRate(age!));
    return {
      load: vigorous + VERY_HARD_WEIGHT * veryHard,
      vigorousMin: vigorous,
      veryHardMin: veryHard,
      source: 'heart-rate',
    };
  }
  if (entry?.exercise) {
    const e = entry.exercise;
    return { load: e.vigorousMin, vigorousMin: e.vigorousMin, veryHardMin: 0, source: 'workouts' };
  }
  return null;
}
