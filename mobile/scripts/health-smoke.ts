/**
 * Checks of the Health Connect path in Node (no phone needed). From mobile/:
 *   TZ=Europe/Madrid npx tsx scripts/health-smoke.ts
 * 1. Daily summaries from Health Connect records (sleep by wake-up day, hourly steps, HRV).
 * 2. Syncing keeps old days and replaces the window it read (deleted data disappears; revoked metrics are removed).
 * 3. The forecast learns from watch data, falls back to the slider when today's watch value is missing, and compares
 *    today's steps-so-far with past days at the same hour. Uses a simulated patient whose fatigue follows sleep hours.
 */
import {
  hrvByDay,
  mergeHealthWindow,
  sleepByWakeDay,
  sleepingHeartRateByWakeDay,
  stepsByDay,
  syncStartDay,
} from '@/lib/health/aggregate';
import { stepsUntil, wearableSources } from '@/lib/health/model-inputs';
import type { HealthLog } from '@/lib/health/types';
import { addDays, dayKey, parseDayKey } from '@/lib/dates';
import { getForecast, getTriggersReport, personalModel } from '@/lib/forecast';
import { weightTable } from '@/lib/risk-model';
import type { CheckIn } from '@/lib/store';

let failures = 0;
function check(name: string, ok: boolean, detail = '') {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures++;
}
const near = (a: number, b: number, tol = 1e-6) => Math.abs(a - b) <= tol;
/** Local time on a day, as an ISO string. */
const at = (key: string, hour: number, minute = 0) => {
  const d = parseDayKey(key);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
};
const shift = (key: string, days: number) => dayKey(addDays(parseDayKey(key), days));

/* 1. Aggregation ---------------------------------------------------- */
{
  const D = '2026-12-10';
  const prev = shift(D, -1);
  const sleep = sleepByWakeDay([
    // Night with stages: 30 min awake, then asleep until 07:00.
    {
      startTime: at(prev, 23),
      endTime: at(D, 7),
      stages: [
        { startTime: at(prev, 23), endTime: at(prev, 23, 30), stage: 1 },
        { startTime: at(prev, 23, 30), endTime: at(D, 3), stage: 4 },
        { startTime: at(D, 3), endTime: at(D, 7), stage: 5 },
      ],
    },
    // The same night written by a second app, without stages: merged, not added twice.
    { startTime: at(prev, 23, 15), endTime: at(D, 6, 45) },
    // A nap that ends before 18:00 counts for the same day; a sleep that ends after 18:00 counts for the next day.
    { startTime: at(D, 14), endTime: at(D, 14, 45) },
    { startTime: at(D, 18, 30), endTime: at(D, 19, 30) },
  ]);
  check('sleep: overlapping sessions merged + nap', near(sleep[D], 7.75 + 0.75), `${sleep[D]} h`);
  check('sleep: ends after 18:00 → next day', near(sleep[shift(D, 1)], 1), `${sleep[shift(D, 1)]} h`);

  const buckets = [8, 9, 10, 14].map((h) => ({ startTime: at(D, h), endTime: at(D, h + 1), count: 1000 }));
  buckets.push({ startTime: at(prev, 12), endTime: at(prev, 13), count: 500 });
  const steps = stepsByDay(buckets, new Date(at(D, 15, 30)));
  check('steps: daily total', steps[D].steps === 4000);
  check('steps: running total by hour', steps[D].stepsByHour?.[9] === 2000 && steps[D].stepsByHour?.[23] === 4000);
  check('steps: only today has "as of"', !!steps[D].stepsAsOf && !steps[prev].stepsAsOf);
  check('steps: until 9:30 interpolates', near(stepsUntil(steps[D], 9.5)!, 1500));

  // Heart rate while asleep: only samples inside asleep intervals (not the awake stage, not the afternoon).
  const hr = sleepingHeartRateByWakeDay(
    [
      {
        startTime: at(prev, 23),
        endTime: at(D, 7),
        stages: [
          { startTime: at(prev, 23), endTime: at(prev, 23, 30), stage: 1 },
          { startTime: at(prev, 23, 30), endTime: at(D, 7), stage: 4 },
        ],
      },
    ],
    [
      { time: at(prev, 23, 10), bpm: 90 }, // awake stage: left out
      { time: at(D, 1), bpm: 54 },
      { time: at(D, 4), bpm: 58 },
      { time: at(D, 15), bpm: 100 }, // daytime: left out
    ],
  );
  check('sleeping heart rate: only asleep samples', hr[D]?.bpm === 56 && hr[D]?.samples === 2, JSON.stringify(hr[D]));

  const hrv = hrvByDay([
    { time: at(D, 3), rmssdMs: 20 },
    { time: at(D, 4), rmssdMs: 80 },
  ]);
  check('hrv: geometric mean', near(hrv[D].hrvRmssd!, 40), `${hrv[D].hrvRmssd} ms`);
}

/* 2. Sync window ---------------------------------------------------- */
{
  const prev: HealthLog = {
    '2026-11-01': { sleepHours: 7, steps: 5000, hrvRmssd: 30 },
    '2026-12-05': { sleepHours: 6 },
  };
  const fresh: HealthLog = { '2026-12-04': { steps: 3000 } };
  const merged = mergeHealthWindow(prev, fresh, '2026-12-03', '2026-12-06', ['sleep', 'activity']);
  check('merge: old day outside the window kept', merged['2026-11-01']?.sleepHours === 7 && merged['2026-11-01']?.steps === 5000);
  check('merge: revoked metric removed everywhere', merged['2026-11-01']?.hrvRmssd === undefined);
  check('merge: day deleted in Health Connect disappears', merged['2026-12-05'] === undefined);
  check('merge: fresh day added', merged['2026-12-04']?.steps === 3000);
  const now = new Date(at('2026-12-12', 10));
  check('sync start: first time = 30 days', dayKey(syncStartDay(now, null, 30, 365)) === '2026-11-13');
  check('sync start: 3 days before the last read', dayKey(syncStartDay(now, '2026-12-10', 30, 365)) === '2026-12-07');
}

/* 3. Forecast with watch data --------------------------------------- */
// Simulated patient: tomorrow's fatigue = 4 + 0.5 × (7 − hours slept today) + noise. Slider answers are random.
let seed = 7;
const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const normal = () => Math.sqrt(-2 * Math.log(rand() + 1e-12)) * Math.cos(2 * Math.PI * rand());
const clamp = (v: number) => Math.max(0, Math.min(10, Math.round(v)));

const todayKey = '2026-12-12';
const N = 90;
const checkIns: Record<string, CheckIn> = {};
const healthLog: HealthLog = {};
const weatherLog: Record<string, { tMax: number; tMin: number }> = {};
const hourlyPattern = [0, 0, 0, 0, 0, 0, 0, 200, 600, 400, 300, 300, 500, 400, 300, 300, 400, 600, 500, 300, 200, 100, 0, 0];
let sleptBefore = 7;
// 20 days of watch data before the first check-in (the 30-day read when connecting), then check-ins every day.
for (let i = N + 20; i >= 0; i--) {
  const key = shift(todayKey, -i);
  const hours = 7 + 1.2 * normal();
  const scale = Math.exp(0.25 * normal());
  let running = 0;
  const byHour = hourlyPattern.map((h) => (running += Math.round(h * scale)));
  healthLog[key] = { sleepHours: Math.round(hours * 100) / 100, steps: running, stepsByHour: byHour, hrvRmssd: 35 * Math.exp(0.2 * normal()) };
  weatherLog[key] = { tMax: 15, tMin: 8 };
  if (i <= N) {
    checkIns[key] = {
      date: key,
      fatigue: clamp(4 + 0.5 * (7 - sleptBefore) + 0.8 * normal()),
      sleep: clamp(5 + 2 * normal()),
      stress: clamp(5 + 2 * normal()),
      activity: clamp(5 + 2 * normal()),
      submittedAt: at(key, 21),
    };
  }
  sleptBefore = hours;
}
weatherLog[shift(todayKey, 1)] = { tMax: 15, tMin: 8 };
const weather = { place: 'Test', isDefaultPlace: false, tMaxToday: 15, tMinToday: 8, tMaxTomorrow: 15, tMinTomorrow: 8, days: {} };

{
  const sources = wearableSources(healthLog, todayKey);
  check('sources: all three from the watch', sources.sleep && sources.activity && sources.stress);

  const sliders = weightTable(personalModel(checkIns, weatherLog, undefined, todayKey)).sleep;
  const watch = weightTable(personalModel(checkIns, weatherLog, healthLog, todayKey)).sleep;
  check(
    'learning: sleep effect found with the watch, not with random sliders',
    watch.high90 < 0 && sliders.high90 > 0,
    `watch ${watch.weight.toFixed(2)} [${watch.low90.toFixed(2)}, ${watch.high90.toFixed(2)}], sliders ${sliders.weight.toFixed(2)}`,
  );

  // A short night today: the forecast should rise and say how long the person slept.
  const short: HealthLog = { ...healthLog, [todayKey]: { ...healthLog[todayKey], sleepHours: 4.5 } };
  const f = getForecast({ weather, todayKey, checkIns, weatherLog, healthLog: short })!;
  const sleepReason = f.reasons.find((r) => r.id === 'sleep')!;
  check('forecast: short night pushes fatigue up', sleepReason.contribution > 0.5, `${sleepReason.contribution} — ${sleepReason.detail}`);
  check('forecast: shows the measured hours', sleepReason.detail.includes('4 h 30 min'));
  const sum = Math.round((f.baseline + f.reasons.reduce((s, r) => s + r.contribution, 0)) * 10) / 10;
  check('forecast: explanation adds up', near(sum, f.expected), `${f.baseline} + reasons = ${sum} vs ${f.expected}`);
  check('forecast: days of data = check-ins', f.daysOfData === N + 1, `${f.daysOfData}`);

  // No sleep from the watch today: falls back to today's slider answer.
  const noSleep: HealthLog = { ...healthLog, [todayKey]: { ...healthLog[todayKey], sleepHours: undefined } };
  const g = getForecast({ weather, todayKey, checkIns, weatherLog, healthLog: noSleep })!;
  const fallback = g.reasons.find((r) => r.id === 'sleep')!;
  check('fallback: slider used when the watch has no sleep today', !fallback.detail.includes(' · '), fallback.detail);

  // Steps so far at 10:00, at the person's usual pace: compared with past days up to 10:00, it is "as usual".
  let running = 0;
  const partial = hourlyPattern.map((h, hour) => (hour < 10 ? (running += h) : running));
  const morning: HealthLog = {
    ...healthLog,
    [todayKey]: { ...healthLog[todayKey], steps: running, stepsByHour: partial, stepsAsOf: at(todayKey, 10) },
  };
  const m = getForecast({ weather, todayKey, checkIns, weatherLog, healthLog: morning })!;
  const act = m.reasons.find((r) => r.id === 'activity')!;
  check('partial day: morning steps compared with the same hours', act.detail.startsWith('Activitat física com sempre'), act.detail);
  check('partial day: says "fins ara"', act.detail.includes('fins ara'));

  // Triggers report shows the watch values of the day before.
  const report = getTriggersReport(checkIns, weatherLog, parseDayKey(todayKey), 'Test', false, 'max', healthLog);
  const ep = report.episodes[0];
  check(
    'report: watch values instead of x/10',
    !!ep && /h/.test(ep.sleepPrevText ?? '') && /passos/.test(ep.activityPrevText ?? '') && /VFC/.test(ep.stressPrevText ?? ''),
    ep ? `${ep.sleepPrevText} · ${ep.activityPrevText} · ${ep.stressPrevText}` : 'no high-fatigue day',
  );
  const sleepFactor = report.factors.find((x) => x.id === 'sleep')!;
  console.log(`     sleep factor in Desencadenants: ${sleepFactor.effect} [${sleepFactor.low}, ${sleepFactor.high}], present ${sleepFactor.daysObserved} days`);
}

if (failures) {
  console.error(`\n${failures} check(s) failed`);
  process.exit(1);
}
console.log('\nAll Health Connect checks passed.');
