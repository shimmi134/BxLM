/**
 * Watch data the model reads directly (docs/07-risk-model.md §3, "Watch or form"). Sleep and activity no longer come in
 * here: the watch fills in those check-in questions and the model learns from the person's answers (`watch-form.ts`).
 * Stress has no watch suggestion on the form, so HRV replaces the stress slider directly, as before:
 *
 *   stress = −ln(HRV RMSSD)        (low HRV = more physiological stress; sign flipped, log)
 *
 * HRV is used when it has at least MIN_DAYS_FOR_BASELINE days in the last 28 (the minimum the model needs to compare with
 * "usual"); otherwise the slider. One source for the whole history, so HRV is never compared with slider answers.
 * Pure TypeScript (no React Native imports).
 */
import { addDays, dayKey, parseDayKey } from '@/lib/dates';
import { BASELINE_WINDOW_DAYS, MIN_DAYS_FOR_BASELINE } from '@/lib/risk-model';

import type { HealthDay, HealthLog } from './types';

export type HealthSources = { stress: boolean };

export const NO_WEARABLE: HealthSources = { stress: false };

/** The stress input a day's HRV gives, or null without HRV. */
export function wearableStress(day: HealthDay | undefined): number | null {
  return day?.hrvRmssd !== undefined && day.hrvRmssd > 0 ? -Math.log(day.hrvRmssd) : null;
}

/** Days with HRV in the 28 days up to `todayKey`. */
export function hrvDayCount(log: HealthLog, todayKey: string): number {
  const from = dayKey(addDays(parseDayKey(todayKey), -(BASELINE_WINDOW_DAYS - 1)));
  return Object.entries(log).filter(([day, d]) => day >= from && day <= todayKey && wearableStress(d) !== null).length;
}

/** Whether stress comes from HRV (≥ MIN_DAYS_FOR_BASELINE days with HRV in the last 28). */
export function wearableSources(log: HealthLog, todayKey: string): HealthSources {
  return { stress: hrvDayCount(log, todayKey) >= MIN_DAYS_FOR_BASELINE };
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

/** "VFC 32 ms", or null without HRV. */
export function formatHrv(day: HealthDay | undefined): string | null {
  return wearableStress(day) === null ? null : `VFC ${Math.round(day!.hrvRmssd!)} ms`;
}
