/**
 * Smoke test of the model as the screens use it, in Node (no simulator needed). From mobile/:
 *   npx tsx scripts/model-smoke.ts
 * Prints tomorrow's forecast and the learnt factor effects for the simulated demo patient and for a brand-new user.
 */
import { buildDemoPatient } from '@/data/demo-patient';
import { dayKey } from '@/lib/dates';
import { getForecast, getTriggersReport } from '@/lib/forecast';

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
