/**
 * Smoke test of the model as the screens use it, in Node (no simulator needed). From mobile/:
 *   npx tsx scripts/model-smoke.ts
 * Prints tomorrow's forecast and the learnt factor effects for the simulated demo patient and for a brand-new user.
 */
import { buildDemoPatient } from '@/data/demo-patient';
import { dayKey } from '@/lib/dates';
import { getForecast, getTriggersReport } from '@/lib/forecast';
import weightsJson from '@/data/weights-population.json';
import {
  learnFromHistory,
  markRelapseRecovery,
  RECOVERY_NORMAL_MARGIN,
  RECOVERY_NORMAL_RUN,
  RELAPSE_RECOVERY_DAYS,
  type DayRecord,
  type PopulationWeights,
} from '@/lib/risk-model';

const today = new Date();
const todayKey = dayKey(today);
const weather = { place: 'Barcelona', isDefaultPlace: true, tMaxToday: 27, tMinToday: 19, tMaxTomorrow: 33, tMinTomorrow: 22, days: {} };
const { checkIns, weatherLog } = buildDemoPatient(today);
checkIns[todayKey] = { date: todayKey, fatigue: 6, sleep: 3, stress: 7, activity: 5, submittedAt: today.toISOString() };

function show(title: string, ci: typeof checkIns, log: typeof weatherLog) {
  const f = getForecast({ weather, todayKey, checkIns: ci, weatherLog: log });
  if (!f) throw new Error('no forecast although the check-in and the weather are there');
  console.log(`\n=== ${title} ===`);
  console.log(`expected ${f.expected} [${f.low}–${f.high}] usual ${f.baseline} risk ${Math.round(f.risk * 100)}% confidence ${f.confidence} learnt ${f.daysLearnt} days`);
  for (const r of f.reasons) console.log(`  ${r.contribution > 0 ? '+' : ''}${r.contribution}  ${r.title} — ${r.detail} [${r.status}]`);
  const sum = Math.round((f.baseline + f.reasons.reduce((s, r) => s + r.contribution, 0)) * 10) / 10;
  console.log(`  sum check: ${f.baseline} + reasons = ${sum} (expected ${f.expected})`);
  const rep = getTriggersReport(ci, log, today);
  console.log(`  triggers: ${rep.daysLogged} days logged, ${rep.episodes.length} high-fatigue days`);
  for (const fa of rep.factors) console.log(`    ${fa.name.padEnd(28)} ${fa.effect >= 0 ? '+' : ''}${fa.effect} [${fa.low}, ${fa.high}]  present ${fa.daysObserved} days`);
  if (Math.abs(sum - f.expected) > 0.001) throw new Error('explanation does not add up');
}

show('Simulated demo patient (120 days)', checkIns, weatherLog);
show('New user (only today)', { [todayKey]: checkIns[todayKey] }, {});

// Without today's check-in or without the temperature there is no forecast.
const withoutToday = { ...checkIns };
delete withoutToday[todayKey];
if (getForecast({ weather, todayKey, checkIns: withoutToday, weatherLog }) !== null) throw new Error('forecast without check-in');
if (getForecast({ weather: null, todayKey, checkIns, weatherLog: {} }) !== null) throw new Error('forecast without weather');
console.log('\nno check-in or no weather -> no forecast: OK');

// Possible relapse (new symptoms or > 24 h): no forecast, not learnt from, not a high-fatigue episode.
const withRelapse = { ...checkIns, [todayKey]: { ...checkIns[todayKey], relapseSymptoms: true } };
if (getForecast({ weather, todayKey, checkIns: withRelapse, weatherLog }) !== null) throw new Error('forecast on a relapse day');
const yesterdayKey = dayKey(new Date(today.getTime() - 86_400_000));
const flagged = { ...withRelapse, [yesterdayKey]: { ...withRelapse[yesterdayKey], fatigue: 9, relapseSymptoms: true } };
const before = getTriggersReport(checkIns, weatherLog, today);
const after = getTriggersReport(flagged, weatherLog, today);
if (after.daysLearnt !== before.daysLearnt - 2) throw new Error(`relapse days still learnt: ${before.daysLearnt} -> ${after.daysLearnt}`);
if (after.episodes.some((e) => dayKey(e.date) === yesterdayKey)) throw new Error('relapse day counted as high fatigue');
if (after.relapseDays.length !== 2) throw new Error('relapse days not listed');
console.log('possible relapse -> no forecast, not learnt (2 learning days fewer), listed apart: OK');

// A 5-day relapse in the middle of the history, with extreme answers: the learnt weights must be exactly the same as if
// those days and their recovery had never been logged (nothing reaches the weights, the usual fatigue or the baselines).
const pop = weightsJson as PopulationWeights;
const base: DayRecord[] = Object.values(checkIns).map((c) => ({ date: c.date, fatigue: c.fatigue, sleep: c.sleep, stress: c.stress, activity: c.activity }));
const sorted = [...base].sort((x, y) => (x.date < y.date ? -1 : 1));
const relapseKeys = new Set(sorted.slice(50, 55).map((d) => d.date));
const withRelapseDays = base.map((d) => (relapseKeys.has(d.date) ? { ...d, fatigue: 10, sleep: 0, stress: 10, activity: 0, relapse: true } : d));
const a = learnFromHistory(pop, withRelapseDays, weatherLog);
const naive = learnFromHistory(pop, withRelapseDays.map((d) => ({ ...d, relapse: false })), weatherLog);
const moved = Math.max(...naive.mean.map((m, i) => Math.abs(m - a.mean[i])));
console.log(`5-day relapse with extreme answers: without the flag the weights would move up to ${moved.toFixed(3)}`);

// Recovery: after the last relapse day, days are left out until fatigue is back near its pre-relapse level for
// RECOVERY_NORMAL_RUN days in a row, and never longer than RELAPSE_RECOVERY_DAYS. Then learning resumes.
const lastRelapse = [...relapseKeys].sort().pop()!;
const firstRelapse = [...relapseKeys].sort()[0];
const shift = (k: string, n: number) => new Date(Date.parse(k) + n * 86_400_000).toISOString().slice(0, 10);
const windowEnd = shift(lastRelapse, RELAPSE_RECOVERY_DAYS);
const preDays = sorted.filter((d) => d.date < firstRelapse).slice(-90);
const level = preDays.reduce((s2, d) => s2 + (d.fatigue as number), 0) / preDays.length + RECOVERY_NORMAL_MARGIN;

function checkRecovery(label: string, hist: DayRecord[], expectEarlyEnd: boolean) {
  const marked = markRelapseRecovery(hist);
  const inWindow = marked.filter((d) => d.date > lastRelapse && d.date <= windowEnd).sort((x, y) => (x.date < y.date ? -1 : 1));
  const firstNormal = inWindow.findIndex((d) => !d.recovery);
  const rec = inWindow.filter((d) => d.recovery);
  if (marked.some((d) => d.recovery && (d.date <= lastRelapse || d.date > windowEnd))) throw new Error(`${label}: recovery outside the window`);
  if (firstNormal >= 0) {
    if (inWindow.slice(firstNormal).some((d) => d.recovery)) throw new Error(`${label}: recovery resumes after it ended`);
    const run = inWindow.slice(firstNormal, firstNormal + RECOVERY_NORMAL_RUN);
    if (run.length < RECOVERY_NORMAL_RUN || !run.every((d) => (d.fatigue as number) <= level)) throw new Error(`${label}: ended without ${RECOVERY_NORMAL_RUN} normal days`);
    if (inWindow.slice(0, firstNormal).some((_, k) => inWindow.slice(k, k + RECOVERY_NORMAL_RUN).every((d) => (d.fatigue as number) <= level) && k + RECOVERY_NORMAL_RUN <= inWindow.length)) {
      throw new Error(`${label}: recovery should have ended earlier`);
    }
  }
  if (expectEarlyEnd !== firstNormal >= 0) throw new Error(`${label}: early end ${firstNormal >= 0}, expected ${expectEarlyEnd}`);
  const left = new Set(marked.filter((d) => d.relapse || d.recovery).map((d) => d.date));
  const learnt = learnFromHistory(pop, hist, weatherLog);
  const reference = learnFromHistory(pop, hist.filter((d) => !left.has(d.date)).map((d) => ({ ...d, relapse: false })), weatherLog);
  const same =
    learnt.nDays === reference.nDays &&
    learnt.mean.every((m, k) => Math.abs(m - reference.mean[k]) < 1e-12) &&
    learnt.cov.every((row, k) => row.every((v, j) => Math.abs(v - reference.cov[k][j]) < 1e-12));
  if (!same) throw new Error(`${label}: relapse or recovery days changed the learnt weights`);
  console.log(`${label}: ${rec.length} recovery days left out${firstNormal >= 0 ? `, back to normal on ${inWindow[firstNormal].date}` : ' (whole window)'}; weights identical to never logging them: OK`);
}

// Fatigue back to usual soon after the relapse: recovery ends early.
checkRecovery('quick recovery', withRelapseDays.map((d) => (d.date > lastRelapse && d.date <= shift(lastRelapse, 4) ? { ...d, fatigue: 9 } : d.date > shift(lastRelapse, 4) && d.date <= windowEnd ? { ...d, fatigue: 3 } : d)), true);
// Fatigue stays high: the whole 30-day window is left out.
checkRecovery('slow recovery', withRelapseDays.map((d) => (d.date > lastRelapse && d.date <= windowEnd ? { ...d, fatigue: 9 } : d)), false);
