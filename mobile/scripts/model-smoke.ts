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
  console.log(`\n=== ${title} ===`);
  console.log(`expected ${f.expected} [${f.low}–${f.high}] usual ${f.baseline} risk ${Math.round(f.risk * 100)}% confidence ${f.confidence} learnt ${f.daysLearnt} days`);
  for (const r of f.reasons) console.log(`  ${r.contribution > 0 ? '+' : ''}${r.contribution}  ${r.title} — ${r.detail}`);
  const sum = Math.round((f.baseline + f.reasons.reduce((s, r) => s + r.contribution, 0)) * 10) / 10;
  console.log(`  sum check: ${f.baseline} + reasons = ${sum} (expected ${f.expected})`);
  console.log(`  ${f.summary}`);
  if (f.uncertainty) console.log(`  ${f.uncertainty}`);
  const rep = getTriggersReport(ci, log, today);
  console.log(`  triggers: ${rep.daysLogged} days logged, ${rep.episodes.length} high-fatigue days`);
  for (const fa of rep.factors) console.log(`    ${fa.name.padEnd(28)} ${fa.effect >= 0 ? '+' : ''}${fa.effect} [${fa.low}, ${fa.high}]  present ${fa.daysObserved} days`);
  if (Math.abs(sum - f.expected) > 0.15) throw new Error('explanation does not add up');
}

show('Simulated demo patient (120 days)', checkIns, weatherLog);
show('New user (only today)', { [todayKey]: checkIns[todayKey] }, {});
