/**
 * Connects the screens to the model: turns the stored check-ins, weather and (if connected) Health Connect data into
 * tomorrow's forecast (screen "Demà") and the triggers report (screen "Desencadenants" + PDF). The maths lives in
 * `risk-model.ts`; this file only adapts data and writes the Catalan explanations. How watch data becomes model inputs:
 * `health/model-inputs.ts`.
 */
import {
  EFFECT_REFERENCE,
  FACTOR_INFO,
  PRESENT,
  type DailyPoint,
  type FactorId,
  type FatigueForecast,
  type ForecastReason,
  type HighFatigueEpisode,
  type ReportPeriod,
  type TomorrowWeather,
  type TriggerFactor,
  type TriggersReport,
} from '@/data/factors';
import weightsJson from '@/data/weights-population.json';
import { addDays, dayKey, parseDayKey, startOfDay } from '@/lib/dates';
import {
  NO_WEARABLE,
  formatSleepHours,
  formatSteps,
  formatWearable,
  stepsCoverHours,
  stepsUntil,
  wearableSources,
  wearableValue,
  type HealthSources,
} from '@/lib/health/model-inputs';
import { HEALTH_METRICS, type HealthLog, type HealthMetric } from '@/lib/health/types';
import {
  BAD_DAY_ABSOLUTE,
  BAD_DAY_DELTA,
  buildFeatures,
  inputZ,
  isHighFatigueDay,
  learnFromHistory,
  predict,
  usualFatigue,
  weightTable,
  type DayRecord,
  type DayWeather,
  type FeatureName,
  type PersonalState,
  type PopulationWeights,
} from '@/lib/risk-model';
import type { CheckIn } from '@/lib/store';

const POPULATION = weightsJson as PopulationWeights;

export type WeatherLog = Record<string, DayWeather>;

const FEATURE_OF: Record<FactorId, FeatureName> = {
  'fatigue-prev': 'fatigue_today',
  'temp-change': 'temp_change',
  heat: 'heat',
  cold: 'cold',
  sleep: 'sleep',
  stress: 'stress',
  activity: 'activity',
};

const LABEL: Record<FeatureName, string> = {
  fatigue_today: 'la teva fatiga d’avui',
  sleep: 'el son',
  activity: 'l’activitat física',
  stress: 'l’estrès',
  temp_change: 'els canvis de temperatura',
  heat: 'la calor',
  cold: 'el fred',
};

const round1 = (v: number) => Math.round(v * 10) / 10;
const clamp10 = (v: number) => Math.max(0, Math.min(10, v));

/** Watch data for the model, and which metrics take it instead of the check-in sliders. */
type HealthInput = { log: HealthLog; sources: HealthSources };
const NO_HEALTH: HealthInput = { log: {}, sources: NO_WEARABLE };

function healthInput(log: HealthLog | undefined, todayKey: string): HealthInput {
  if (!log || !Object.keys(log).length) return NO_HEALTH;
  return { log, sources: wearableSources(log, todayKey) };
}

/**
 * The model's history: one record per check-in, with sleep, stress and activity from the watch for the metrics that use
 * it (a day without watch data then counts as "as usual"). Watch days before the first check-in are added without
 * fatigue, so the watch inputs are compared with the person's usual from the very first check-in. The day just before
 * the first check-in is left out so that learning days stay pairs of consecutive check-ins (docs/07-risk-model.md §5c).
 */
function toHistory(checkIns: Record<string, CheckIn>, health: HealthInput = NO_HEALTH): DayRecord[] {
  const { log, sources } = health;
  const records: DayRecord[] = Object.values(checkIns).map((c) => ({
    date: c.date,
    fatigue: c.fatigue,
    sleep: sources.sleep ? wearableValue(log[c.date], 'sleep') : c.sleep,
    stress: sources.stress ? wearableValue(log[c.date], 'stress') : c.stress,
    activity: sources.activity ? wearableValue(log[c.date], 'activity') : c.activity,
  }));
  const watched = HEALTH_METRICS.filter((m) => sources[m]);
  const first = Object.keys(checkIns).sort()[0];
  if (!watched.length || !first) return records;
  const lastBefore = dayKey(addDays(parseDayKey(first), -2));
  for (const [date, day] of Object.entries(log)) {
    if (date > lastBefore) continue;
    const record: DayRecord = { date };
    for (const m of watched) record[m] = wearableValue(day, m);
    if (watched.some((m) => record[m] !== null)) records.push(record);
  }
  return records;
}

/** The person's model, learnt from all stored check-ins (cheap: a few hundred 7×7 updates). */
export function personalModel(
  checkIns: Record<string, CheckIn>,
  weatherLog: WeatherLog,
  healthLog?: HealthLog,
  todayKey: string = dayKey(),
): PersonalState {
  return learnFromHistory(POPULATION, toHistory(checkIns, healthInput(healthLog, todayKey)), weatherLog);
}

type InputSource = 'watch' | 'check-in';

/**
 * Today's sleep, stress and activity, and the history they are compared with. A metric that uses the watch but has no
 * watch value today falls back to today's slider answer, compared with past slider answers: both are "standard deviations
 * from your usual", the scale the weights are in (docs/07-risk-model.md §3, "Watch or form"). Today's steps only cover
 * the day so far, so past days are taken up to the same time.
 */
function todayInputs(
  checkIn: CheckIn,
  checkIns: Record<string, CheckIn>,
  health: HealthInput,
  todayKey: string,
  history: DayRecord[],
) {
  const day = health.log[todayKey];
  const source = Object.fromEntries(
    HEALTH_METRICS.map((m) => [m, health.sources[m] && wearableValue(day, m) !== null ? 'watch' : 'check-in']),
  ) as Record<HealthMetric, InputSource>;
  const stepsHours = source.activity === 'watch' ? stepsCoverHours(day, todayKey) : 24;
  const today: Pick<DayRecord, HealthMetric> = {};
  for (const m of HEALTH_METRICS) today[m] = source[m] === 'watch' ? wearableValue(day, m) : checkIn[m];
  const past = history.map((d) => {
    const r: DayRecord = { ...d };
    for (const m of HEALTH_METRICS) {
      if (health.sources[m] && source[m] === 'check-in') r[m] = checkIns[d.date]?.[m] ?? null;
    }
    if (source.activity === 'watch' && stepsHours < 24) {
      const steps = stepsUntil(health.log[d.date], stepsHours);
      r.activity = steps === null ? null : Math.log1p(steps);
    }
    return r;
  });
  return { today, history: past, source, stepsHours };
}

/* ------------------------------------------------------------------ */
/* Screen 2 · Tomorrow                                                 */
/* ------------------------------------------------------------------ */

export type ForecastInput = {
  weather: TomorrowWeather | null;
  todayKey: string;
  checkIns: Record<string, CheckIn>;
  weatherLog: WeatherLog;
  /** Daily summaries from Health Connect (sleep, steps, HRV), when connected. */
  healthLog?: HealthLog;
};

/** Days the personal model must have learnt from for the forecast's confidence to be "mitjana" and "alta". */
export const CONFIDENCE_DAYS = { medium: 14, high: 60 } as const;

/** |ΔTmax| from today to tomorrow that the app calls a sudden change (°C), as in Desencadenants. */
const TEMP_CHANGE_SUDDEN = 5;

/** Icons and colours of the daily check-in questions (screen "Avui"), so each input looks the same everywhere. */
const CHECK_IN_LOOK = {
  fatigue: { icon: { ios: 'battery.25percent', android: 'battery_2_bar', web: 'battery_2_bar' }, color: '#FF9500' },
  stress: { icon: { ios: 'brain.head.profile', android: 'psychology', web: 'psychology' }, color: '#AF52DE' },
  sleep: { icon: { ios: 'bed.double.fill', android: 'bed', web: 'bed' }, color: '#5856D6' },
  activity: { icon: { ios: 'figure.walk', android: 'directions_walk', web: 'directions_walk' }, color: '#34C759' },
} as const;

/** The person's usual fatigue today (the forecast's starting point) and how many days they have logged. */
export function getUsualFatigue(
  checkIns: Record<string, CheckIn>,
  weatherLog: WeatherLog,
  todayKey: string,
  healthLog?: HealthLog,
) {
  const history = toHistory(checkIns, healthInput(healthLog, todayKey));
  const state = learnFromHistory(POPULATION, history, weatherLog);
  return { usual: round1(usualFatigue(state, history, todayKey, weatherLog)), daysOfData: Object.keys(checkIns).length };
}

/**
 * Tomorrow's forecast, or null when the model does not have all its inputs: today's check-in (fatigue, sleep, stress,
 * activity) and today's and tomorrow's temperature. The app never forecasts with missing inputs.
 */
export function getForecast({ weather, todayKey, checkIns, weatherLog, healthLog }: ForecastInput): FatigueForecast | null {
  const checkIn = checkIns[todayKey];
  const tomorrowKey = dayKey(addDays(parseDayKey(todayKey), 1));
  const wToday: DayWeather | undefined = weather ? { tMax: weather.tMaxToday, tMin: weather.tMinToday } : weatherLog[todayKey];
  const wTomorrow: DayWeather | undefined = weather
    ? { tMax: weather.tMaxTomorrow, tMin: weather.tMinTomorrow }
    : weatherLog[tomorrowKey];
  if (!checkIn || !wToday || !wTomorrow) return null;

  const health = healthInput(healthLog, todayKey);
  const history = toHistory(checkIns, health);
  const state = learnFromHistory(POPULATION, history, weatherLog);
  const usual = usualFatigue(state, history, todayKey, weatherLog);
  const inputs = todayInputs(checkIn, checkIns, health, todayKey, history);
  const today: DayRecord = { date: todayKey, fatigue: checkIn.fatigue, ...inputs.today };
  const x = buildFeatures(state, today, todayKey, inputs.history, usual, wToday, wTomorrow);
  const p = predict(state, x, usual);
  const weights = weightTable(state);

  // One explanation row per model input, always. `title` is the factor's name and `detail` says, in words, how it is today.
  // Status: "none" = the input is as usual / absent today, so it adds nothing to this forecast; "unclear" = it is present
  // today but the person's weight for it is still uncertain (its 90% interval includes zero, as "Efecte no clar" in
  // Desencadenants); "effect" = present and the weight is clear.
  const reasons: ForecastReason[] = [];
  let shown = 0;
  const c = p.contributions;
  const v = p.values;
  const add = (feature: FeatureName, present: boolean, r: Omit<ForecastReason, 'contribution' | 'status'>) => {
    const w = weights[feature];
    const status: ForecastReason['status'] = !present ? 'none' : w.low90 <= 0 && w.high90 >= 0 ? 'unclear' : 'effect';
    reasons.push({ ...r, contribution: round1(c[feature]), status });
    shown += c[feature];
  };
  // "As usual" bands: within a quarter of the person's own spread (check-in answers) or half a point (fatigue).
  const AS_USUAL_Z = 0.25;
  const AS_USUAL_FATIGUE = 0.5;
  const vsUsual = (value: number, band: number, more: string, less: string, same: string) =>
    Math.abs(value) < band ? same : value > 0 ? more : less;
  // When an input comes from the watch, its measured value follows the words ("· 6 h 40 min").
  const watchDay = health.log[todayKey];
  const measured = (m: HealthMetric) => {
    if (inputs.source[m] !== 'watch' || !watchDay) return '';
    if (m === 'sleep') return ` · ${formatSleepHours(watchDay.sleepHours!)}`;
    if (m === 'activity') return ` · ${formatSteps(watchDay.steps!)} passos${inputs.stepsHours < 24 ? ' fins ara' : ''}`;
    return ` · ${Math.round(watchDay.hrvRmssd!)} ms`;
  };

  add('fatigue_today', Math.abs(v.fatigue_today) >= AS_USUAL_FATIGUE, {
    id: 'fatigue-today',
    title: "Fatiga d'avui",
    detail: vsUsual(
      v.fatigue_today,
      AS_USUAL_FATIGUE,
      'Avui estàs més cansat/da del normal',
      'Avui estàs menys cansat/da del normal',
      'Avui estàs com sempre',
    ),
    ...CHECK_IN_LOOK.fatigue,
  });
  add('sleep', Math.abs(v.sleep) >= AS_USUAL_Z, {
    id: 'sleep',
    title: 'Son',
    detail:
      inputs.source.sleep === 'watch'
        ? vsUsual(v.sleep, AS_USUAL_Z, 'Has dormit més del normal', 'Has dormit menys del normal', 'Has dormit com sempre') +
          measured('sleep')
        : vsUsual(v.sleep, AS_USUAL_Z, 'Has dormit millor del normal', 'Has dormit pitjor del normal', 'Has dormit com sempre'),
    ...CHECK_IN_LOOK.sleep,
  });
  add('stress', Math.abs(v.stress) >= AS_USUAL_Z, {
    id: 'stress',
    title: 'Estrès',
    detail:
      inputs.source.stress === 'watch'
        ? vsUsual(
            v.stress,
            AS_USUAL_Z,
            'VFC més baixa del normal (més estrès)',
            'VFC més alta del normal (menys estrès)',
            'VFC com sempre',
          ) + measured('stress')
        : vsUsual(v.stress, AS_USUAL_Z, 'Més estrès del normal', 'Menys estrès del normal', 'Estrès com sempre'),
    ...CHECK_IN_LOOK.stress,
  });
  add('activity', Math.abs(v.activity) >= AS_USUAL_Z, {
    id: 'activity',
    title: 'Activitat física',
    detail:
      vsUsual(
        v.activity,
        AS_USUAL_Z,
        'Més activitat física del normal',
        'Menys activitat física del normal',
        'Activitat física com sempre',
      ) + measured('activity'),
    ...CHECK_IN_LOOK.activity,
  });
  const delta = wTomorrow.tMax - wToday.tMax;
  add('temp_change', Math.abs(delta) >= 1, {
    id: 'temp-change',
    title: 'Canvi de temperatura',
    detail:
      Math.abs(delta) < 1
        ? 'Demà farà la mateixa temperatura que avui'
        : Math.abs(delta) >= TEMP_CHANGE_SUDDEN
          ? `Demà farà bastant ${delta > 0 ? 'més calor' : 'més fred'} que avui`
          : 'Demà la temperatura canviarà poc',
    icon: FACTOR_INFO['temp-change'].icon,
    color: FACTOR_INFO['temp-change'].color,
  });
  add('heat', v.heat > 0, {
    id: 'heat',
    title: 'Calor',
    detail: v.heat > 0 ? 'Demà farà calor' : 'Demà no farà calor',
    icon: FACTOR_INFO.heat.icon,
    color: FACTOR_INFO.heat.color,
  });
  add('cold', v.cold > 0, {
    id: 'cold',
    title: 'Fred',
    detail: v.cold > 0 ? 'Demà farà fred' : 'Demà no farà fred',
    icon: FACTOR_INFO.cold.icon,
    color: FACTOR_INFO.cold.color,
  });
  const rest = p.expected - usual - shown; // only clamping to 0–10 and rounding
  if (Math.abs(rest) >= 0.05) {
    reasons.push({
      id: 'other',
      title: 'Límit de l’escala',
      detail: 'La fatiga no pot passar de 0 a 10.',
      contribution: round1(rest),
      status: 'effect',
      icon: { ios: 'ellipsis.circle', android: 'more_horiz', web: 'more_horiz' },
      color: '#8E8E93',
    });
  }
  // Most influential first (largest push up or down on this forecast); factors with no effect today go last.
  const rank = (r: ForecastReason) => (r.status === 'none' ? -1 : Math.abs(r.contribution));
  reasons.sort((a, b) => rank(b) - rank(a));

  const expected = round1(clamp10(p.expected));
  // The rows are rounded to 0.1, so they can miss the total by a rounding step: put it on the biggest row so the
  // explanation the person reads always adds up (usual + rows = expected).
  const gap = round1(expected - round1(usual) - reasons.reduce((s, r) => s + r.contribution, 0));
  if (gap !== 0 && reasons.length) {
    const biggest = reasons.reduce((a, b) => (Math.abs(b.contribution) > Math.abs(a.contribution) ? b : a));
    biggest.contribution = round1(biggest.contribution + gap);
  }
  const label = expected >= 7 ? 'alta' : expected >= 4 ? 'moderada' : 'baixa';
  const pushing = reasons.filter((r) => r.status === 'effect' && r.contribution > 0 && r.id !== 'other').slice(0, 2);
  const riskText = `Probabilitat d’un dia de fatiga alta: ${Math.round(p.risk * 100)}%.`;
  const summary = pushing.length
    ? `Demà la teva fatiga podria ser ${label}, sobretot per: ${pushing.map((r) => r.title.toLowerCase()).join(' i ')}. ${riskText}`
    : `S’espera una fatiga semblant a la teva habitual. ${riskText}`;

  const z80 = 1.2816; // 80% interval
  return {
    date: addDays(startOfDay(parseDayKey(todayKey)), 1),
    expected,
    low: round1(clamp10(p.expected - z80 * p.sd)),
    high: round1(clamp10(p.expected + z80 * p.sd)),
    baseline: round1(usual),
    risk: p.risk,
    confidence: state.nDays < CONFIDENCE_DAYS.medium ? 'baixa' : state.nDays < CONFIDENCE_DAYS.high ? 'mitjana' : 'alta',
    daysOfData: Object.keys(checkIns).length,
    daysLearnt: state.nDays,
    summary,
    reasons,
    uncertainty: p.uncertainFeature
      ? `Encara no sabem bé com t’afecta ${LABEL[p.uncertainFeature]}: per això l’interval és ampli. Cada registre l’afina.`
      : null,
  };
}

/* ------------------------------------------------------------------ */
/* Screen 3 · Triggers report                                          */
/* ------------------------------------------------------------------ */

/** Days shown for each period; "max" goes back to the first check-in. */
const PERIOD_DAYS: Record<Exclude<ReportPeriod, 'max'>, number> = { '90d': 90, '1y': 365 };

/** Number of days from `start` to `end`, both included. */
const daysBetween = (start: Date, end: Date) => Math.round((startOfDay(end).getTime() - startOfDay(start).getTime()) / 86_400_000) + 1;

/** How the watch inputs of a day are shown in the report, for the metrics that come from the watch. */
function watchTexts(
  health: HealthInput,
  key: string,
): Pick<HighFatigueEpisode, 'sleepPrevText' | 'stressPrevText' | 'activityPrevText'> {
  const text = (m: HealthMetric) => (health.sources[m] ? (formatWearable(health.log[key], m) ?? '—') : undefined);
  return { sleepPrevText: text('sleep'), stressPrevText: text('stress'), activityPrevText: text('activity') };
}

export function getTriggersReport(
  checkIns: Record<string, CheckIn>,
  weatherLog: WeatherLog,
  today: Date = new Date(),
  patientCode = 'Sense codi',
  demo = false,
  period: ReportPeriod = '90d',
  healthLog?: HealthLog,
): TriggersReport {
  const health = healthInput(healthLog, dayKey(today));
  const history = toHistory(checkIns, health);
  const state = learnFromHistory(POPULATION, history, weatherLog);
  const table = weightTable(state);
  const end = startOfDay(today);
  const firstKey = Object.keys(checkIns).sort()[0];
  const periodDays =
    period === 'max'
      ? firstKey
        ? Math.max(1, daysBetween(parseDayKey(firstKey), end))
        : PERIOD_DAYS['90d']
      : PERIOD_DAYS[period];
  const start = addDays(end, -(periodDays - 1));

  // Conditions of every logged day in the period.
  const days: HighFatigueEpisode[] = [];
  const daily: DailyPoint[] = [];
  for (let i = 0; i < periodDays; i++) {
    const date = addDays(start, i);
    const key = dayKey(date);
    const prevKey = dayKey(addDays(date, -1));
    const ci = checkIns[key];
    const w = weatherLog[key];
    const wPrev = weatherLog[prevKey];
    const prev = checkIns[prevKey];
    // Same high-fatigue rule as the forecast: ≥ usual + 1.5 or ≥ 7, with the usual level the person had at that date.
    const usual = usualFatigue(state, history, key, weatherLog);
    daily.push({ date, fatigue: ci?.fatigue ?? null, tMax: w?.tMax ?? null, high: ci ? isHighFatigueDay(ci.fatigue, usual) : false });
    if (!ci) continue;
    days.push({
      date,
      fatigue: ci.fatigue,
      usual,
      fatiguePrev: prev?.fatigue ?? null,
      usualPrev: prev ? usualFatigue(state, history, prevKey, weatherLog) : null,
      tMax: w ? Math.round(w.tMax) : null,
      tMin: w ? Math.round(w.tMin) : null,
      tMaxDelta: w && wPrev ? Math.round(w.tMax - wPrev.tMax) : null,
      sleepPrev: prev?.sleep ?? null,
      stressPrev: prev?.stress ?? null,
      activityPrev: prev?.activity ?? null,
      // Same comparison the model makes: the previous day's input vs the person's own 28 days before it.
      sleepPrevZ: prev ? inputZ(history, prevKey, 'sleep') : null,
      stressPrevZ: prev ? inputZ(history, prevKey, 'stress') : null,
      activityPrevZ: prev ? inputZ(history, prevKey, 'activity') : null,
      // Inputs that come from the watch are shown as measured ("6 h 40 min", "VFC 32 ms"), not as the slider answer.
      ...(prev ? watchTexts(health, prevKey) : {}),
    });
  }

  const factors: TriggerFactor[] = (Object.keys(FACTOR_INFO) as FactorId[]).map((id) => {
    const row = table[FEATURE_OF[id]];
    const ref = EFFECT_REFERENCE[id];
    const a = row.low90 * ref;
    const b = row.high90 * ref;
    return {
      id,
      ...FACTOR_INFO[id],
      effect: round1(row.weight * ref),
      low: round1(Math.min(a, b)),
      high: round1(Math.max(a, b)),
      daysObserved: days.filter((d) => PRESENT[id](d)).length,
      presentOn: PRESENT[id],
    };
  });

  const logged = days.length;
  return {
    patientCode,
    periodStart: start,
    periodEnd: end,
    period,
    daysInPeriod: periodDays,
    daysLogged: logged,
    meanFatigue: logged ? days.reduce((s, d) => s + d.fatigue, 0) / logged : 0,
    threshold: BAD_DAY_ABSOLUTE,
    deltaThreshold: BAD_DAY_DELTA,
    demo,
    daysLearnt: state.nDays,
    factors,
    episodes: days.filter((d) => isHighFatigueDay(d.fatigue, d.usual)).sort((x, y) => y.date.getTime() - x.date.getTime()),
    daily,
  };
}
