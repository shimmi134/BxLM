/**
 * How Health Connect data becomes model inputs (docs/07-risk-model.md §3, "Watch or form"). The model compares every
 * input with the person's own past values (z-score), so a watch value only has to move in the same direction as the
 * check-in slider it replaces:
 *
 *   sleep    = hours asleep last night                  (more = better, like the "sleep quality" slider)
 *   activity = ln(1 + steps of the day)                 (log, as in the ETH training data)
 *   stress   = −ln(HRV RMSSD)                           (low HRV = more physiological stress; sign flipped, log)
 *
 * A metric comes from the watch when it has at least MIN_DAYS_FOR_BASELINE days in the last 28 (the same minimum the
 * model needs to compare with "usual"); otherwise the slider is used. One source per metric for the whole history, so the
 * comparison is never between hours and slider answers. Pure TypeScript (no React Native imports).
 */
import { addDays, dayKey, parseDayKey } from '@/lib/dates';
import { BASELINE_WINDOW_DAYS, MIN_DAYS_FOR_BASELINE } from '@/lib/risk-model';

import { HEALTH_METRICS, type HealthDay, type HealthLog, type HealthMetric } from './types';

export type HealthSources = Record<HealthMetric, boolean>;

export const NO_WEARABLE: HealthSources = { sleep: false, activity: false, stress: false };

/** The model input a day's watch data gives for `metric`, or null when there is none. */
export function wearableValue(day: HealthDay | undefined, metric: HealthMetric): number | null {
  if (!day) return null;
  switch (metric) {
    case 'sleep':
      return day.sleepHours !== undefined && day.sleepHours > 0 ? day.sleepHours : null;
    case 'activity':
      return day.steps !== undefined && day.steps > 0 ? Math.log1p(day.steps) : null;
    case 'stress':
      return day.hrvRmssd !== undefined && day.hrvRmssd > 0 ? -Math.log(day.hrvRmssd) : null;
  }
}

/** Days with watch data for each metric in the 28 days up to `todayKey`. */
export function wearableDayCounts(log: HealthLog, todayKey: string): Record<HealthMetric, number> {
  const from = dayKey(addDays(parseDayKey(todayKey), -(BASELINE_WINDOW_DAYS - 1)));
  const days = Object.entries(log).filter(([day]) => day >= from && day <= todayKey);
  const out: Record<HealthMetric, number> = { sleep: 0, activity: 0, stress: 0 };
  for (const metric of HEALTH_METRICS) out[metric] = days.filter(([, d]) => wearableValue(d, metric) !== null).length;
  return out;
}

/** Which metrics have enough watch days (≥ MIN_DAYS_FOR_BASELINE in the 28 days up to `todayKey`) to replace the slider. */
export function wearableSources(log: HealthLog, todayKey: string): HealthSources {
  const counts = wearableDayCounts(log, todayKey);
  const out = { ...NO_WEARABLE };
  for (const metric of HEALTH_METRICS) out[metric] = counts[metric] >= MIN_DAYS_FOR_BASELINE;
  return out;
}

/** Hours since local midnight that today's step count covers (24 = whole day, or unknown). */
export function stepsCoverHours(day: HealthDay | undefined, dayKeyOfDay: string): number {
  if (!day?.stepsAsOf) return 24;
  const asOf = new Date(day.stepsAsOf);
  if (dayKey(asOf) !== dayKeyOfDay) return 24;
  const hours = (asOf.getTime() - parseDayKey(dayKeyOfDay).getTime()) / 3_600_000;
  return Math.max(0, Math.min(24, hours));
}

/** Steps a day had reached after `hours` hours (interpolated inside the hour), or null without hourly data. */
export function stepsUntil(day: HealthDay | undefined, hours: number): number | null {
  if (!day?.stepsByHour || day.stepsByHour.length !== 24) return null;
  if (hours >= 24) return day.stepsByHour[23];
  const i = Math.max(0, Math.floor(hours));
  const before = i > 0 ? day.stepsByHour[i - 1] : 0;
  return before + (hours - i) * (day.stepsByHour[i] - before);
}

/* ------------------------------------------------------------------ */
/* Catalan text for the screens                                        */
/* ------------------------------------------------------------------ */

/** "6 h 40 min" */
export function formatSleepHours(hours: number): string {
  const total = Math.round(hours * 60);
  const h = Math.floor(total / 60);
  const m = total % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

/** "4.230" (Catalan thousands separator, no Intl so it is the same on every platform). */
export function formatSteps(steps: number): string {
  return String(Math.round(steps)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/** How a day's watch value for `metric` is shown, or null without data. */
export function formatWearable(day: HealthDay | undefined, metric: HealthMetric): string | null {
  if (wearableValue(day, metric) === null || !day) return null;
  if (metric === 'sleep') return formatSleepHours(day.sleepHours!);
  if (metric === 'activity') return `${formatSteps(day.steps!)} passos`;
  return `VFC ${Math.round(day.hrvRmssd!)} ms`;
}
