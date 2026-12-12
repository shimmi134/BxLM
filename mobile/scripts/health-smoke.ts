/**
 * Checks of the watch (Health Connect) path in Node, no phone needed. From mobile/:
 *   TZ=Europe/Madrid npx tsx scripts/health-smoke.ts
 * 1. Our sleep score (stages, duplicates, naps, age range, heart rate while asleep).
 * 2. Hard exertion: heart-rate bands, resting heart rate, HRR zones (walking = 0), workouts fallback.
 * 3. The answers the watch suggests for the check-in.
 * 4. Sync window (deleted data, revoked permissions) and reminder times.
 * 5. The forecast: HRV for stress on a simulated patient, and the "(rellotge)" notes.
 */
import { mergeHealthWindow, syncStartDay } from '@/lib/health/aggregate';
import {
  dailyExertion,
  exerciseByDay,
  heartRateBlocker,
  heartRateByDay,
  maxHeartRate,
  restingHeartRate,
  zoneMinutes,
} from '@/lib/health/exertion';
import { wearableSources } from '@/lib/health/model-inputs';
import { sleepByWakeDay, sleepScore } from '@/lib/health/sleep-score';
import type { HealthLog } from '@/lib/health/types';
import { activityAnswer, GOOD_HARD_MIN, sleepAnswer, watchSuggestion } from '@/lib/health/watch-form';
import { addDays, dayKey, parseDayKey } from '@/lib/dates';
import { getForecast, getTriggersReport, personalModel } from '@/lib/forecast';
import { reminderTimes } from '@/lib/reminder-times';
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
/** One heart-rate sample per minute from `start` for `minutes`. */
const minutesAt = (key: string, hour: number, minute: number, minutes: number, bpm: number) =>
  Array.from({ length: minutes }, (_, i) => ({
    time: new Date(Date.parse(at(key, hour, minute)) + i * 60_000).toISOString(),
    bpm,
  }));

const D = '2026-12-10';
const prev = shift(D, -1);

/* 1. Sleep score ----------------------------------------------------- */
{
  const night = {
    startTime: at(prev, 23),
    endTime: at(D, 7),
    stages: [
      { startTime: at(prev, 23), endTime: at(prev, 23, 20), stage: 1 }, // awake before falling asleep
      { startTime: at(prev, 23, 20), endTime: at(D, 3), stage: 4 },
      { startTime: at(D, 3), endTime: at(D, 3, 30), stage: 1 }, // one awakening of 30 min
      { startTime: at(D, 3, 30), endTime: at(D, 7), stage: 5 },
    ],
  };
  const heart = [...minutesAt(prev, 23, 0, 20, 80), ...minutesAt(D, 1, 0, 60, 54), ...minutesAt(D, 15, 0, 30, 110)];
  const s = sleepByWakeDay(
    [
      night,
      { startTime: at(prev, 23, 10), endTime: at(D, 6, 50) }, // same night from a second app, no stages
      { startTime: at(D, 14), endTime: at(D, 14, 40) }, // nap: not the main sleep
    ],
    heart,
  )[D];
  check('sleep: main night, staged copy wins', near(s.hours, 7.17, 0.01) && s.staged, `${s.hours} h`);
  check(
    'sleep: efficiency, WASO, awakenings',
    near(s.efficiency!, 0.9, 0.01) && s.wasoMin === 30 && s.awakenings === 1,
  );
  // Duration ≥ 70 %: 70 (7.2 h) + 10.5 (30 min awake) + 9 (1 awakening) + 7 (90 % efficiency) = 96.5
  check('sleep score: 97 for that night', sleepScore(s) === 97, `${sleepScore(s)}`);
  const lessEfficient = { ...s, efficiency: 0.85 };
  check(
    'efficiency: stricter (85 % → half of its 7 points)',
    sleepScore(lessEfficient) === 93,
    `${sleepScore(lessEfficient)}`,
  );
  check('duration dominates: 6 h → 73', sleepScore({ ...s, hours: 6 }) === 73, `${sleepScore({ ...s, hours: 6 })}`);
  check('sleep: heart rate only while asleep', s.sleepingHr === 54, `${s.sleepingHr}`);

  const short = sleepByWakeDay([{ startTime: at(prev, 1), endTime: at(prev, 6, 30) }])[prev];
  check(
    'sleep score without stages = duration only (5.5 h → 50)',
    !short.staged && sleepScore(short) === 50,
    `${sleepScore(short)}`,
  );

  const long = sleepByWakeDay([
    {
      startTime: at(prev, 22),
      endTime: at(D, 6, 30),
      stages: [{ startTime: at(prev, 22), endTime: at(D, 6, 30), stage: 2 }],
    },
  ])[D];
  check(
    'sleep score: 8.5 h is ideal at 40 (100), a bit long at 70 (91)',
    sleepScore(long, 40) === 100 && sleepScore(long, 70) === 91,
    `${sleepScore(long, 40)} / ${sleepScore(long, 70)}`,
  );
  check(
    'sleep: a sleep ending after 18:00 counts for the next day',
    !!sleepByWakeDay([{ startTime: at(D, 17), endTime: at(D, 19) }])[shift(D, 1)],
  );
}

/* 2. Exertion -------------------------------------------------------- */
{
  const samples = [
    ...minutesAt(D, 0, 0, 480, 60), // resting
    ...minutesAt(D, 10, 0, 25, 115), // brisk walk: moderate, counts 0
    ...minutesAt(D, 18, 0, 50, 150), // hard run: vigorous
    ...minutesAt(D, 18, 50, 10, 170), // all-out finish: very hard
  ];
  // Each sample lasts until the next one, at most 5 min: the last sample before a gap counts 5 min (4 extra minutes after
  // the rest and the walk; the finish is the last sample of all, 1 min). Duplicated samples add no time.
  const heart = heartRateByDay([...samples, ...samples.slice(0, 100)])[D];
  check('heart: minutes counted once', heart.minutes === 480 + 4 + 25 + 4 + 50 + 10, `${heart.minutes}`);

  const night = (sleepingHr: number) => ({
    sleep: { hours: 7, spanHours: 8, efficiency: 0.9, wasoMin: 10, awakenings: 0, staged: true, sleepingHr },
  });
  const log: HealthLog = {
    [shift(D, -3)]: night(55),
    [shift(D, -2)]: night(60),
    [shift(D, -1)]: night(58),
    [D]: { heart, asOf: at(D, 20) },
  };
  const rest = restingHeartRate(log, D);
  check('resting heart rate = median of nights asleep', rest === 58, `${rest}`);
  // Age 40: HRmax 180, reserve 122 → vigorous from 131.2 bpm, very hard from 161.7 bpm; the walk (115) counts 0.
  const zones = zoneMinutes(heart, 58, maxHeartRate(40));
  check(
    'zones: walk 0, 50 min vigorous, 10 very hard',
    zones.vigorous === 50 && zones.veryHard === 10,
    JSON.stringify(zones),
  );
  const e = dailyExertion(log, D, 40)!;
  check('hard exertion = vigorous + 3 × very hard = 80', e.source === 'heart-rate' && e.load === 80, JSON.stringify(e));
  const walkOnly = dailyExertion({ ...log, [D]: { heart: heartRateByDay(minutesAt(D, 8, 0, 300, 115))[D] } }, D, 40)!;
  check('a day of walking = 0', walkOnly.load === 0, JSON.stringify(walkOnly));
  check(
    'no age → heart rate can’t be used',
    heartRateBlocker(log, D, null) === 'no-age' && dailyExertion(log, D, null) === null,
  );

  const workouts = exerciseByDay([
    { startTime: at(D, 18), endTime: at(D, 18, 30), exerciseType: 56 }, // running
    { startTime: at(D, 18, 5), endTime: at(D, 18, 25), exerciseType: 79 }, // the same, as walking, from another app
    { startTime: at(D, 8), endTime: at(D, 9), exerciseType: 79 }, // a walk: counts 0
  ])[D];
  check(
    'workouts: duplicate once, as vigorous; walking 0',
    workouts.vigorousMin === 30 && workouts.minutes === 90,
    JSON.stringify(workouts),
  );
  const fallback = dailyExertion({ [D]: { exercise: workouts } }, D, 40)!;
  check('no heart rate → vigorous workouts only', fallback.source === 'workouts' && fallback.load === 30);

  /* 3. Suggested answers */
  check('sleep answer = score ÷ 10', sleepAnswer(94) === 9 && sleepAnswer(50) === 5);
  check(
    'activity answer: 30 min → 5 (just right), 1 h → 7, 15 min → 3, 5 min → 0, 3 h → 10',
    activityAnswer(GOOD_HARD_MIN) === 5 &&
      activityAnswer(2 * GOOD_HARD_MIN) === 7 &&
      activityAnswer(0) === 0 &&
      activityAnswer(5) === 0 &&
      activityAnswer(15) === 3 &&
      activityAnswer(80) === 8 &&
      activityAnswer(180) === 10,
  );
  const suggestion = watchSuggestion(
    {
      ...log,
      [D]: {
        ...log[D],
        sleep: { hours: 7.2, spanHours: 8, efficiency: 0.9, wasoMin: 30, awakenings: 1, staged: true },
      },
    },
    D,
    40,
  );
  check(
    'suggestion: sleep 10, activity 8 (so far)',
    suggestion.sleep?.value === 10 && suggestion.activity?.value === 8 && suggestion.activity.partial === true,
    JSON.stringify(suggestion),
  );
}

/* 4. Sync window and reminders --------------------------------------- */
{
  const s = { hours: 7, spanHours: 8, efficiency: 0.9, wasoMin: 10, awakenings: 0, staged: true, sleepingHr: 55 };
  const prevLog: HealthLog = {
    '2026-11-01': { sleep: s, heart: { bands: [], minutes: 10 }, hrvRmssd: 30 },
    '2026-12-05': { sleep: s },
  };
  const fresh: HealthLog = { '2026-12-04': { steps: 3000, asOf: '2026-12-04T10:00:00.000Z' } };
  const merged = mergeHealthWindow(prevLog, fresh, '2026-12-03', '2026-12-06', [
    'SleepSession',
    'Steps',
    'HeartRateVariabilityRmssd',
  ]);
  check(
    'merge: old day kept, revoked heart rate removed (also while asleep)',
    !!merged['2026-11-01']?.sleep &&
      !merged['2026-11-01']?.heart &&
      merged['2026-11-01']?.sleep?.sleepingHr === undefined,
  );
  check('merge: day deleted in Health Connect disappears', merged['2026-12-05'] === undefined);
  check(
    'merge: fresh day added with its read time',
    merged['2026-12-04']?.steps === 3000 && !!merged['2026-12-04']?.asOf,
  );
  const now = new Date(at('2026-12-12', 10));
  check(
    'sync start: first time 30 days, then 3 days before the last read',
    dayKey(syncStartDay(now, null, 30, 365)) === '2026-11-13' &&
      dayKey(syncStartDay(now, '2026-12-10', 30, 365)) === '2026-12-07',
  );

  const evening = reminderTimes(new Date(at('2026-12-12', 19)), false, 20, 0);
  check(
    'reminder: today at 20:00 if not done yet',
    evening.length === 14 && dayKey(evening[0]) === '2026-12-12' && evening[0].getHours() === 20,
  );
  const done = reminderTimes(new Date(at('2026-12-12', 10)), true, 20, 0);
  check('reminder: none today once done', dayKey(done[0]) === '2026-12-13' && done.length === 13);
  const late = reminderTimes(new Date(at('2026-12-12', 21)), false, 20, 0);
  check('reminder: none today after the time', dayKey(late[0]) === '2026-12-13');
}

/* 5. Forecast: HRV for stress, watch notes ---------------------------- */
// Simulated patient: tomorrow's fatigue = 4 + 1.2 × (ln 35 − ln HRV today) + noise. Stress answers are random.
let seed = 11;
const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const normal = () => Math.sqrt(-2 * Math.log(rand() + 1e-12)) * Math.cos(2 * Math.PI * rand());
const clamp = (v: number) => Math.max(0, Math.min(10, Math.round(v)));

const todayKey = '2026-12-12';
const N = 90;
const checkIns: Record<string, CheckIn> = {};
const healthLog: HealthLog = {};
const weatherLog: Record<string, { tMax: number; tMin: number }> = {};
let hrvBefore = 35;
for (let i = N + 20; i >= 0; i--) {
  const key = shift(todayKey, -i);
  const hrv = 35 * Math.exp(0.3 * normal());
  healthLog[key] = { hrvRmssd: Math.round(hrv * 100) / 100, hrvReadings: 1 };
  weatherLog[key] = { tMax: 15, tMin: 8 };
  if (i <= N) {
    checkIns[key] = {
      date: key,
      fatigue: clamp(4 + 1.2 * (Math.log(35) - Math.log(hrvBefore)) * 4 + 0.8 * normal()),
      sleep: clamp(5 + 2 * normal()),
      stress: clamp(5 + 2 * normal()),
      activity: clamp(5 + 2 * normal()),
      submittedAt: at(key, 21),
    };
  }
  hrvBefore = hrv;
}
weatherLog[shift(todayKey, 1)] = { tMax: 15, tMin: 8 };
const weather = {
  place: 'Test',
  isDefaultPlace: false,
  tMaxToday: 15,
  tMinToday: 8,
  tMaxTomorrow: 15,
  tMinTomorrow: 8,
  days: {},
};
{
  check('sources: stress from HRV', wearableSources(healthLog, todayKey).stress);
  const withHrv = weightTable(personalModel(checkIns, weatherLog, healthLog, todayKey)).stress;
  const sliders = weightTable(personalModel(checkIns, weatherLog, undefined, todayKey)).stress;
  check(
    'learning: stress effect found with HRV, not with random answers',
    withHrv.low90 > 0 && sliders.low90 < 0,
    `HRV ${withHrv.weight.toFixed(2)} [${withHrv.low90.toFixed(2)}, ${withHrv.high90.toFixed(2)}], answers ${sliders.weight.toFixed(2)}`,
  );

  const lowHrv: HealthLog = { ...healthLog, [todayKey]: { hrvRmssd: 18, hrvReadings: 1 } };
  const ci = checkIns[todayKey];
  checkIns[todayKey] = {
    ...ci,
    watch: {
      sleep: { value: ci.sleep, score: 81, hours: 7.5, staged: true },
      activity: {
        value: ci.activity,
        load: 40,
        vigorousMin: 25,
        veryHardMin: 5,
        source: 'heart-rate',
        partial: false,
      },
      accepted: ['sleep', 'activity'],
    },
  };
  const f = getForecast({ weather, todayKey, checkIns, weatherLog, healthLog: lowHrv })!;
  const stress = f.reasons.find((r) => r.id === 'stress')!;
  check(
    'forecast: low HRV pushes fatigue up',
    stress.contribution > 0.5 && stress.detail.includes('18 ms'),
    `${stress.contribution} — ${stress.detail}`,
  );
  const sleep = f.reasons.find((r) => r.id === 'sleep')!;
  const activity = f.reasons.find((r) => r.id === 'activity')!;
  check(
    'forecast: notes where the answers came from',
    sleep.detail.includes('son 81/100 (rellotge)') && activity.detail.includes('40 min d’esforç dur (rellotge)'),
    `${sleep.detail} | ${activity.detail}`,
  );
  const sum = Math.round((f.baseline + f.reasons.reduce((s, r) => s + r.contribution, 0)) * 10) / 10;
  check('forecast: explanation adds up', near(sum, f.expected), `${f.baseline} + reasons = ${sum} vs ${f.expected}`);

  const noHrvToday: HealthLog = { ...healthLog, [todayKey]: {} };
  const g = getForecast({ weather, todayKey, checkIns, weatherLog, healthLog: noHrvToday })!;
  check(
    'fallback: stress answer when there is no HRV today',
    !g.reasons.find((r) => r.id === 'stress')!.detail.includes('VFC'),
  );

  const report = getTriggersReport(checkIns, weatherLog, parseDayKey(todayKey), 'Test', false, 'max', healthLog);
  const ep = report.episodes[0];
  check(
    'report: HRV of the day before instead of x/10',
    !!ep && /VFC \d+ ms/.test(ep.stressPrevText ?? ''),
    ep ? `${ep.stressPrevText}` : 'no episode',
  );
}

if (failures) {
  console.error(`\n${failures} check(s) failed`);
  process.exit(1);
}
console.log('\nAll watch checks passed.');
