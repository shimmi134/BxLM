/**
 * How the watch fills in the daily check-in: the sleep and activity questions get a suggested answer (0–10) that the person
 * can change. What is saved, and what the model learns from, is the person's answer, so they always have the last word.
 * Pure TypeScript (tested in scripts/health-smoke.ts).
 *
 * - Sleep ("Com has dormit aquesta nit?", 0 = very badly, 10 = very well): our sleep score ÷ 10 (`sleep-score.ts`).
 * - Activity ("Quanta activitat física intensa has fet avui?", 0 = none, 10 = too much): from hard exertion in
 *   vigorous-equivalent minutes (`exertion.ts`; walking counts 0). The goal is to catch EXCESS, so the middle is the good
 *   amount: 5 = 30 minutes, one full exercise session as in the MS exercise guidelines (30-minute sessions, vigorous work up to
 *   about RPE 15; Canadian MS guidelines), done hard. Every doubling adds 2 points: ≈ 60 min → 7, ≈ 2 h → 9, ≥ 3 h → 10
 *   (too much); ≈ 15 min → 3, ≈ 7.5 min → 1, under ≈ 5 min → 0.
 *   ⚠️ The anchor and the log scale are our choice.
 */
import { dayKey } from '@/lib/dates';

import { dailyExertion, type Exertion } from './exertion';
import { sleepScore } from './sleep-score';
import type { HealthLog } from './types';

/** The "just right" amount of hard exertion (answer 5): one 30-minute session, as in the MS exercise guidelines. */
export const GOOD_HARD_MIN = 30;

const clamp10 = (v: number) => Math.max(0, Math.min(10, Math.round(v)));

export const sleepAnswer = (score: number) => clamp10(score / 10);

export const activityAnswer = (load: number) => (load <= 0 ? 0 : clamp10(5 + 2 * Math.log2(load / GOOD_HARD_MIN)));

export type WatchSuggestion = {
  sleep?: { value: number; score: number; hours: number; staged: boolean };
  activity?: { value: number; partial: boolean } & Exertion;
};

/** Suggested answers for `day` from the watch, for the questions it can answer. */
export function watchSuggestion(log: HealthLog, day: string, age: number | null): WatchSuggestion {
  const out: WatchSuggestion = {};
  const sleep = log[day]?.sleep;
  if (sleep) {
    const score = sleepScore(sleep, age);
    out.sleep = { value: sleepAnswer(score), score, hours: sleep.hours, staged: sleep.staged };
  }
  const exertion = dailyExertion(log, day, age);
  if (exertion) {
    // Read during that same day: it only covers the day so far.
    const asOf = log[day]?.asOf;
    const partial = !!asOf && dayKey(new Date(asOf)) === day;
    out.activity = { value: activityAnswer(exertion.load), partial, ...exertion };
  }
  return out;
}
