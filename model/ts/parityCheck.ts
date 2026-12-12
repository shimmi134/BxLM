/**
 * Checks the app's model (mobile/src/lib/risk-model.ts) against the Python reference (model/risk_model.py).
 * From the repository root:
 *   python model/ts/make_parity_fixture.py        (after retraining)
 *   npx tsx model/ts/parityCheck.ts               (Node >= 20; on Node 18 compile with tsc and run the JS)
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  FEATURE_NAMES,
  buildFeatures,
  createPersonalState,
  learnFromHistory,
  predict,
  update,
  usualFatigue,
  type DayRecord,
  type PopulationWeights,
} from '../../mobile/src/lib/risk-model';

const pop = JSON.parse(readFileSync(join('mobile', 'src', 'data', 'weights-population.json'), 'utf8')) as PopulationWeights;
const fx = JSON.parse(readFileSync(join('model', 'ts', 'parity_fixture.json'), 'utf8'));

let fails = 0;
const close = (a: number, b: number, tol: number, what: string) => {
  if (!(Math.abs(a - b) <= tol)) {
    fails++;
    console.error(`MISMATCH ${what}: ts=${a} expected=${b}`);
  }
};

if (JSON.stringify(fx.features) !== JSON.stringify(FEATURE_NAMES)) {
  fails++;
  console.error('feature order differs');
}

// 1. Update + predict maths vs Python
let s = createPersonalState(pop);
fx.steps.forEach((st: { x: number[]; usual: number; y: number; mu: number; sd: number; risk: number }, i: number) => {
  const p = predict(s, st.x, st.usual);
  close(p.expected, st.mu, 1e-9, `expected[${i}]`);
  close(p.sd, st.sd, 1e-9, `sd[${i}]`);
  close(p.risk, st.risk, 1e-6, `risk[${i}]`);
  s = update(s, st.x, st.y);
});
fx.final_mean.forEach((m: number, i: number) => close(s.mean[i], m, 1e-9, `final mean[${i}]`));
fx.final_cov_diag.forEach((c: number, i: number) => close(s.cov[i][i], c, 1e-9, `final cov[${i}]`));

// 2. Inputs from check-ins, checked by hand
const hist: DayRecord[] = [3, 4, 5, 4, 3, 5].map((f, i) => ({
  date: `2026-07-0${i + 1}`,
  fatigue: f,
  sleep: 7 + (i % 2),
  stress: 2 + (i % 3),
  activity: 5,
}));
const today: DayRecord = { date: '2026-07-07', fatigue: 6, sleep: 5, stress: 4, activity: 5 };
const st0 = createPersonalState(pop);
const x = buildFeatures(st0, today, today.date, hist, 4, { tMax: 30, tMin: 19 }, { tMax: 34, tMin: 22 });
close(x[0], 2, 1e-12, 'fatigue_today'); // 6 - 4
close(x[1], (5 - 7.5) / Math.sqrt(0.3), 1e-9, 'sleep'); // mean 7.5, sd sqrt(0.3)
close(x[2], 0, 1e-12, 'activity (no variation -> 0)');
close(x[4], 4, 1e-12, 'temp_change'); // |34 - 30|
close(x[5], 34 - pop.heat_threshold_c, 1e-12, 'heat');
close(x[6], 0, 1e-12, 'cold');

// 3. learnFromHistory = manual sequence of updates
const days = [...hist, today];
const learnt = learnFromHistory(pop, days, {});
close(learnt.nDays, 6, 0, 'days learnt (6 consecutive pairs)');

// 4. Usual fatigue removes the weather's known effect: one hot day (30 °C) with a heat weight of 0.2 counts 1 point less.
{
  const st = createPersonalState(pop);
  st.mean[FEATURE_NAMES.indexOf('heat')] = 0.2;
  const five = ['2026-07-01', '2026-07-02', '2026-07-03', '2026-07-04', '2026-07-05'].map((date) => ({ date, fatigue: 5 }));
  const wx = { '2026-07-05': { tMax: pop.heat_threshold_c + 5, tMin: 18 } };
  close(usualFatigue(st, five, '2026-07-06'), 5, 1e-12, 'usual without weather');
  st.mean[FEATURE_NAMES.indexOf('fatigue_today')] = 0;
  close(usualFatigue(st, five, '2026-07-06', wx), 5 - 1 / 5, 1e-12, 'usual minus heat effect');
  // With persistence 0.5 the hot day of 07-04 also left 0.5 point in 07-05 and nothing else is hot: (1 + 0.5) / 5 points less.
  st.mean[FEATURE_NAMES.indexOf('fatigue_today')] = 0.5;
  const wx2 = { '2026-07-04': { tMax: pop.heat_threshold_c + 5, tMin: 18 }, '2026-07-05': { tMax: pop.heat_threshold_c, tMin: 18 } };
  st.mean[FEATURE_NAMES.indexOf('temp_change')] = 0;
  close(usualFatigue(st, five, '2026-07-06', wx2), 5 - 1.5 / 5, 1e-12, 'usual minus heat effect carried over');
}

console.log(fails ? `\n${fails} FAILURES` : 'PARITY OK: app model matches the Python reference');
process.exit(fails ? 1 : 0);
