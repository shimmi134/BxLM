/**
 * Transparent, personalisable next-day fatigue model (the app version of model/risk_model.py).
 *
 *   expected fatigue tomorrow = usual fatigue + Σ weight_j × input_j        (each term is shown to the person)
 *   risk of a high-fatigue day = P(fatigue ≥ usual + 1.5  or  ≥ 7)         (Normal predictive distribution)
 *
 * - Inputs from the check-in (sleep, stress, activity) are z-scores against the person's own last 90 days, so it does not
 *   matter whether they come from the 0–10 sliders or, later, from a watch. Weather inputs are in °C.
 * - Starting weights: population weights learnt from the ETH Zurich MS dataset (`src/data/weights-population.json`, written
 *   by model/train_population.py). Every day with a check-in after a forecast day updates the person's weights (exact
 *   Bayesian update). "Usual" fatigue is the last 90 days without the weather's known effect. The state is rebuilt from the stored check-ins and weather (`learnFromHistory`), so nothing extra
 *   needs to be saved.
 * - Pure TypeScript, no React Native imports: it is checked against the Python reference by model/ts/parityCheck.ts.
 *
 * - Days with possible relapse symptoms (`relapse`), and their recovery (up to RELAPSE_RECOVERY_DAYS after the last of them,
 *   less if fatigue is back to its pre-relapse level first), are left out of
 *   everything the model learns: the learning pairs, the usual fatigue and the sleep/stress/activity baselines. Only
 *   pseudo-relapse days are predictable, so only they may teach it.
 *
 * Details, evidence and limits: docs/07-risk-model.md. Not a diagnosis: relapses are out of scope (see RelapseAlert).
 */

export const BAD_DAY_DELTA = 1.5; // fatigue points above usual
export const BAD_DAY_ABSOLUTE = 7; // ...or this absolute level (0–10)
// Sleep/stress/activity are compared with the same 90 days as the usual fatigue: on simulated 2-year patients it gave a
// lower error and weights closer to the true ones than 28 days, and was no worse when the person changed how they rate
// (docs/07-risk-model.md §5e).
export const BASELINE_WINDOW_DAYS = 90;
export const USUAL_WINDOW_DAYS = 90; // usual fatigue = mean of the last 90 rated days, without the weather's known effect
export const MIN_DAYS_FOR_BASELINE = 5; // fewer days of an input -> it counts as "as usual" (contributes 0)
/**
 * Days after a possible-relapse day that are still left out of learning (recovery). Symptoms starting within 30 days of a
 * relapse's onset count as the same relapse in the McDonald criteria (2010 revision, Polman et al., Ann Neurol 2011) and in
 * trial relapse definitions. ⚠️ We count from the last "yes" (not the onset) to also cover recovery: a team choice.
 */
export const RELAPSE_RECOVERY_DAYS = 30;
/**
 * Recovery ends earlier once fatigue is back near its pre-relapse level for this many logged days in a row, at most this
 * many points above it. ⚠️ Team choice: 3 days so one good day is not enough; 0.5 points is the band Demà calls "com sempre".
 */
export const RECOVERY_NORMAL_RUN = 3;
export const RECOVERY_NORMAL_MARGIN = 0.5;

/** A high-fatigue day: at least usual + 1.5 points, or at least 7/10. The same rule as the forecast's risk. */
export function isHighFatigueDay(fatigue: number, usual: number): boolean {
  return fatigue >= usual + BAD_DAY_DELTA || fatigue >= BAD_DAY_ABSOLUTE;
}

export const FEATURE_NAMES = ['fatigue_today', 'sleep', 'activity', 'stress', 'temp_change', 'heat', 'cold'] as const;
export type FeatureName = (typeof FEATURE_NAMES)[number];

/** Shape of src/data/weights-population.json (fields used here). */
export type PopulationWeights = {
  weights: Record<FeatureName, number>;
  prior_sd: Record<FeatureName, number>;
  noise_sd: number;
  population_usual_fatigue: number;
  heat_threshold_c: number;
  cold_threshold_c: number;
};

/** One day of inputs. All optional: missing values count as "as usual for you". */
export type DayRecord = {
  date: string; // YYYY-MM-DD
  fatigue?: number | null; // 0–10
  sleep?: number | null; // sleep quality 0–10 (higher = better) or hours; only compared with the person's own values
  stress?: number | null; // 0–10
  activity?: number | null; // 0–10
  /** Possible relapse that day (new symptoms or > 24 h): the day is ignored for learning and baselines. */
  relapse?: boolean;
  /** Within RELAPSE_RECOVERY_DAYS after a possible-relapse day: ignored like one (set by `markRelapseRecovery`). */
  recovery?: boolean;
};

export type DayWeather = { tMax: number; tMin: number };

/** The person's learnt model. Plain JSON. */
export type PersonalState = {
  mean: number[]; // current weights (fatigue points per unit of each input)
  cov: number[][]; // uncertainty of the weights
  priorMean: number[]; // population weights
  noiseSd: number;
  populationUsualFatigue: number;
  heatThreshold: number;
  coldThreshold: number;
  nDays: number; // days learnt from
};

export type Prediction = {
  usual: number;
  expected: number; // usual + Σ contributions, clamped to 0–10
  sd: number;
  risk: number; // 0–1
  contributions: Record<FeatureName, number>;
  values: Record<FeatureName, number>;
  daysLearnt: number;
};

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

const isNum = (v: number | null | undefined): v is number => typeof v === 'number' && Number.isFinite(v);
const dot = (a: number[], b: number[]) => a.reduce((s, ai, i) => s + ai * b[i], 0);
const matVec = (m: number[][], v: number[]) => m.map((row) => dot(row, v));
const record = <T,>(values: T[]) => Object.fromEntries(FEATURE_NAMES.map((f, i) => [f, values[i]])) as Record<FeatureName, T>;

/** erfc with |error| < 1.2e-7 (Numerical Recipes). */
function erfc(x: number): number {
  const z = Math.abs(x);
  const t = 1 / (1 + 0.5 * z);
  const r =
    t *
    Math.exp(
      -z * z -
        1.26551223 +
        t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 +
        t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))),
    );
  return x >= 0 ? r : 2 - r;
}

/** True for days the model must not learn from: a possible relapse or its recovery. */
const leftOut = (d: DayRecord) => d.relapse === true || d.recovery === true;

/** Days strictly before `date` (relapse and recovery days left out), most recent first, within the window. */
function recent(history: DayRecord[], date: string, window = BASELINE_WINDOW_DAYS): DayRecord[] {
  return history
    .filter((d) => d.date < date && !leftOut(d))
    .sort((a, b) => (a.date < b.date ? 1 : -1))
    .slice(0, window);
}

const shiftDay = (key: string, days: number) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
};

/**
 * Recovery after a possible relapse: the days after the last "yes", up to RELAPSE_RECOVERY_DAYS, are marked `recovery`
 * (left out of learning). It ends earlier when fatigue is back near its pre-relapse level: from the first of
 * RECOVERY_NORMAL_RUN logged days in a row at or below that level + RECOVERY_NORMAL_MARGIN, the days count again.
 * The pre-relapse level is the plain mean fatigue of the (up to USUAL_WINDOW_DAYS) logged days before the relapse began;
 * with fewer than MIN_DAYS_FOR_BASELINE of them, recovery always lasts the full window. Idempotent; returns new records.
 */
export function markRelapseRecovery(history: DayRecord[]): DayRecord[] {
  const days = [...history].sort((a, b) => (a.date < b.date ? -1 : 1));
  const relapseDays = days.filter((d) => d.relapse).map((d) => d.date);
  if (!relapseDays.length) return history.some((d) => d.recovery) ? history.map((d) => ({ ...d, recovery: false })) : history;

  // For each relapse day that starts a recovery (the last "yes" before a normal-answer day), the date recovery ends.
  const endOf = new Map<string, string>();
  const recoveryEnd = (last: string): string => {
    const cached = endOf.get(last);
    if (cached) return cached;
    const windowEnd = shiftDay(last, RELAPSE_RECOVERY_DAYS); // last day that can still be recovery
    // The relapse episode began at the first "yes" of a chain of "yes" days less than RELAPSE_RECOVERY_DAYS apart.
    let onset = last;
    for (let k = relapseDays.indexOf(last) - 1; k >= 0 && relapseDays[k] >= shiftDay(onset, -RELAPSE_RECOVERY_DAYS); k--) {
      onset = relapseDays[k];
    }
    const before = days
      .filter((d) => d.date < onset && !d.relapse && isNum(d.fatigue))
      .slice(-USUAL_WINDOW_DAYS)
      .map((d) => d.fatigue as number);
    let end = shiftDay(windowEnd, 1); // default: the whole window is recovery
    if (before.length >= MIN_DAYS_FOR_BASELINE) {
      const level = before.reduce((a, b) => a + b, 0) / before.length + RECOVERY_NORMAL_MARGIN;
      const after = days.filter((d) => d.date > last && d.date <= windowEnd && !d.relapse);
      for (let k = 0; k + RECOVERY_NORMAL_RUN <= after.length; k++) {
        const run = after.slice(k, k + RECOVERY_NORMAL_RUN);
        if (run.every((d) => isNum(d.fatigue) && (d.fatigue as number) <= level)) {
          end = after[k].date;
          break;
        }
      }
    }
    endOf.set(last, end);
    return end;
  };

  return history.map((d) => {
    let last: string | null = null; // the latest relapse day strictly before d
    for (const r of relapseDays) {
      if (r < d.date) last = r;
      else break;
    }
    const recovery = !d.relapse && last !== null && d.date < recoveryEnd(last);
    return recovery === Boolean(d.recovery) ? d : { ...d, recovery };
  });
}

/** z-score of today's value against the person's own recent values; 0 = as usual or not enough data. */
function personalZ(today: number | null | undefined, past: (number | null | undefined)[]): number {
  if (!isNum(today)) return 0;
  const vals = past.filter(isNum);
  if (vals.length < MIN_DAYS_FOR_BASELINE) return 0;
  const mean = vals.reduce((s, v) => s + v, 0) / vals.length;
  const sd = Math.sqrt(vals.reduce((s, v) => s + (v - mean) ** 2, 0) / (vals.length - 1));
  return sd > 0 ? (today - mean) / sd : 0;
}

/* ------------------------------------------------------------------ */
/* Inputs                                                              */
/* ------------------------------------------------------------------ */

/** How far a check-in input of `date` is from the person's own previous 90 days, in standard deviations: the same value the
 *  model uses as input. 0 = as usual, or fewer than MIN_DAYS_FOR_BASELINE earlier days with that input. */
export function inputZ(history: DayRecord[], date: string, field: 'sleep' | 'stress' | 'activity'): number {
  const day = history.find((d) => d.date === date);
  return personalZ(day?.[field], recent(history, date).map((d) => d[field]));
}

/** Points the weather of day `date` itself added to that day's fatigue, according to the person's current weights. */
function directWeatherEffect(state: PersonalState, weather: Record<string, DayWeather> | undefined, date: string): number {
  const w = weather?.[date];
  if (!w) return 0;
  const wPrev = weather?.[shiftDay(date, -1)];
  const at = (f: FeatureName) => state.mean[FEATURE_NAMES.indexOf(f)];
  return (
    at('heat') * Math.max(0, w.tMax - state.heatThreshold) +
    at('cold') * Math.max(0, state.coldThreshold - w.tMin) +
    (wPrev ? at('temp_change') * Math.abs(w.tMax - wPrev.tMax) : 0)
  );
}

/** How many earlier days of weather are followed when adding up what is carried over through yesterday's fatigue. */
const CARRY_DAYS = 14;

/**
 * All the points the weather put into the fatigue of day `date`: that day's own effect plus what earlier days left through
 * fatigue persistence. In the model fatigue tomorrow = usual + persistence × (fatigue today − usual) + weather + ..., so a hot
 * day still shows in the next days' fatigue: effect(d) = direct(d) + persistence × effect(d − 1). Persistence is kept in
 * [0, 0.95] so the sum stays finite.
 */
function weatherEffect(state: PersonalState, weather: Record<string, DayWeather> | undefined, date: string): number {
  if (!weather) return 0;
  const persistence = Math.min(0.95, Math.max(0, state.mean[FEATURE_NAMES.indexOf('fatigue_today')]));
  let total = 0;
  let factor = 1;
  for (let k = 0; k < CARRY_DAYS && factor > 1e-4; k++) {
    total += factor * directWeatherEffect(state, weather, shiftDay(date, -k));
    factor *= persistence;
  }
  return total;
}

/**
 * The person's usual fatigue: mean of the last 90 rated days before `date`, minus what the weather is already known to have
 * added on each of those days (its own effect and the part carried over from earlier days), or the population value at the
 * start. Without that correction a hot fortnight raises "usual" and then counts again as heat (checked on simulated patients:
 * with no correction the heat weight came out at about half its true value; removing only each day's own effect still
 * over-forecast by about 0.13 points, removing the carried-over part too leaves about 0.02, docs/07-risk-model.md §5g).
 */
export function usualFatigue(
  state: PersonalState,
  history: DayRecord[],
  date: string,
  weather?: Record<string, DayWeather>,
): number {
  const vals = recent(history, date, USUAL_WINDOW_DAYS)
    .filter((d) => isNum(d.fatigue))
    .map((d) => (d.fatigue as number) - weatherEffect(state, weather, d.date));
  if (vals.length < MIN_DAYS_FOR_BASELINE) return state.populationUsualFatigue;
  return vals.reduce((s, v) => s + v, 0) / vals.length;
}

/** Input vector for a forecast made on `today.date` for the next day. */
export function buildFeatures(
  state: PersonalState,
  today: DayRecord | undefined,
  todayDate: string,
  history: DayRecord[],
  usual: number,
  weatherToday: DayWeather | null | undefined,
  weatherTomorrow: DayWeather | null | undefined,
): number[] {
  const past = recent(history, todayDate);
  const values: Record<FeatureName, number> = {
    fatigue_today: today && isNum(today.fatigue) ? today.fatigue - usual : 0,
    sleep: personalZ(today?.sleep, past.map((d) => d.sleep)),
    activity: personalZ(today?.activity, past.map((d) => d.activity)),
    stress: personalZ(today?.stress, past.map((d) => d.stress)),
    temp_change: weatherToday && weatherTomorrow ? Math.abs(weatherTomorrow.tMax - weatherToday.tMax) : 0,
    heat: weatherTomorrow ? Math.max(0, weatherTomorrow.tMax - state.heatThreshold) : 0,
    cold: weatherTomorrow ? Math.max(0, state.coldThreshold - weatherTomorrow.tMin) : 0,
  };
  return FEATURE_NAMES.map((f) => values[f]);
}

/* ------------------------------------------------------------------ */
/* Model                                                               */
/* ------------------------------------------------------------------ */

export function createPersonalState(pop: PopulationWeights): PersonalState {
  const mean = FEATURE_NAMES.map((f) => pop.weights[f]);
  const sd = FEATURE_NAMES.map((f) => pop.prior_sd[f]);
  return {
    mean: [...mean],
    cov: sd.map((s, i) => sd.map((_, j) => (i === j ? s * s : 0))),
    priorMean: [...mean],
    noiseSd: pop.noise_sd,
    populationUsualFatigue: pop.population_usual_fatigue,
    heatThreshold: pop.heat_threshold_c,
    coldThreshold: pop.cold_threshold_c,
    nDays: 0,
  };
}

/** Exact Bayesian update with one observed day (Sherman–Morrison). Returns a new state. */
export function update(state: PersonalState, x: number[], fatigueDelta: number): PersonalState {
  const sx = matVec(state.cov, x);
  const denom = state.noiseSd ** 2 + dot(x, sx);
  const k = sx.map((v) => v / denom);
  const resid = fatigueDelta - dot(x, state.mean);
  return {
    ...state,
    mean: state.mean.map((m, i) => m + k[i] * resid),
    cov: state.cov.map((row, i) => row.map((c, j) => c - k[i] * sx[j])),
    nDays: state.nDays + 1,
  };
}

/**
 * Rebuild the person's model from what is stored: for every day D with a check-in and a check-in on D+1, learn
 * "inputs of D (and weather of D and D+1) → fatigue of D+1". Deterministic, so there is no extra state to keep in sync.
 * `onLearn` (optional) is called after each learning day with the date of D+1 (when its fatigue became known) and the new
 * state, e.g. to chart how a weight changed over time.
 */
export function learnFromHistory(
  pop: PopulationWeights,
  history: DayRecord[],
  weather: Record<string, DayWeather>,
  onLearn?: (date: string, state: PersonalState) => void,
): PersonalState {
  let state = createPersonalState(pop);
  const marked = markRelapseRecovery(history);
  const byDate = new Map(marked.map((d) => [d.date, d]));
  const days = [...marked].sort((a, b) => (a.date < b.date ? -1 : 1));
  for (const today of days) {
    const tomorrow = byDate.get(shiftDay(today.date, 1));
    if (!tomorrow || !isNum(tomorrow.fatigue)) continue;
    if (leftOut(today) || leftOut(tomorrow)) continue; // a relapse (or its recovery) is not predictable: don't learn from it
    const usual = usualFatigue(state, marked, today.date, weather);
    const x = buildFeatures(state, today, today.date, marked, usual, weather[today.date], weather[tomorrow.date]);
    state = update(state, x, tomorrow.fatigue - usual);
    onLearn?.(tomorrow.date, state);
  }
  return state;
}

export function predict(state: PersonalState, x: number[], usual: number): Prediction {
  const contrib = state.mean.map((w, i) => w * x[i]);
  const mu = contrib.reduce((s, c) => s + c, 0);
  const s2 = state.noiseSd ** 2;
  const variance = s2 + dot(x, matVec(state.cov, x));
  const threshold = Math.min(BAD_DAY_DELTA, BAD_DAY_ABSOLUTE - usual);
  const risk = 0.5 * erfc((threshold - mu) / Math.sqrt(variance) / Math.SQRT2);
  return {
    usual,
    expected: Math.min(10, Math.max(0, usual + mu)),
    sd: Math.sqrt(variance),
    risk,
    contributions: record(contrib),
    values: record(x),
    daysLearnt: state.nDays,
  };
}

/** Each personal weight with a 90% interval, next to the population weight ("your triggers"). */
export function weightTable(state: PersonalState): Record<FeatureName, { weight: number; low90: number; high90: number; population: number }> {
  return record(
    FEATURE_NAMES.map((_, i) => {
      const sd = Math.sqrt(state.cov[i][i]);
      return { weight: state.mean[i], low90: state.mean[i] - 1.645 * sd, high90: state.mean[i] + 1.645 * sd, population: state.priorMean[i] };
    }),
  );
}
