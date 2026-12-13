/**
 * Connects the screens to the model: turns the stored check-ins, weather and (if connected) Health Connect data into
 * tomorrow's forecast (screen "Demà") and the triggers report (screen "Desencadenants" + PDF). The maths lives in
 * `risk-model.ts`; this file only adapts data and writes the Catalan explanations. The watch reaches the model only
 * through the check-in answers it suggests (sleep and activity, `health/watch-form.ts`).
 */
import {
  EFFECT_REFERENCE,
  FACTOR_INFO,
  fatigueLevel,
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
import { Pastel } from '@/constants/palette';
import weightsJson from '@/data/weights-population.json';
import { addDays, dayKey, parseDayKey, startOfDay } from '@/lib/dates';
import { formatSleepHours } from '@/lib/health/model-inputs';
import {
  BAD_DAY_ABSOLUTE,
  BAD_DAY_DELTA,
  buildFeatures,
  FEATURE_NAMES,
  inputZ,
  isHighFatigueDay,
  MIN_DAYS_FOR_BASELINE,
  markRelapseRecovery,
  RELAPSE_RECOVERY_DAYS,
  learnFromHistory,
  predict,
  usualFatigue,
  weightTable,
  type DayRecord,
  type DayWeather,
  type FeatureName,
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

const round1 = (v: number) => Math.round(v * 10) / 10;
const clamp10 = (v: number) => Math.max(0, Math.min(10, v));

/** The stored check-ins as model records, with relapse days and their recovery marked (both left out of learning). */
/** The answer is the watch's suggestion, kept unchanged by the person (same rule as the forecast's reasons). */
const fromWatch = (ci: CheckIn | undefined, field: 'sleep' | 'activity') => !!ci?.watch?.accepted.includes(field);

function toHistory(checkIns: Record<string, CheckIn>): DayRecord[] {
  return markRelapseRecovery(
    Object.values(checkIns).map((c) => ({
      date: c.date,
      fatigue: c.fatigue,
      sleep: c.sleep,
      stress: c.stress,
      activity: c.activity,
      relapse: c.relapseSymptoms === true,
    })),
  );
}

/**
 * When today falls in the recovery after a possible relapse (today not a "yes"): the last relapse day and the latest day
 * recovery can last, so Demà can say the app is not learning until then. Null once recovery is over: the window has passed,
 * or fatigue was back near its pre-relapse level for a few days in a row (see `markRelapseRecovery`).
 */
export function getRelapseRecovery(checkIns: Record<string, CheckIn>, todayKey: string): { lastRelapse: Date; until: Date } | null {
  if (checkIns[todayKey]?.relapseSymptoms) return null;
  const history = toHistory(checkIns);
  const last = history
    .filter((d) => d.relapse && d.date < todayKey)
    .map((d) => d.date)
    .sort()
    .pop();
  if (!last) return null;
  const until = addDays(parseDayKey(last), RELAPSE_RECOVERY_DAYS);
  if (dayKey(until) < todayKey) return null;
  const ended = history.some((d) => d.date > last && d.date <= todayKey && !d.relapse && !d.recovery);
  return ended ? null : { lastRelapse: parseDayKey(last), until };
}

/* ------------------------------------------------------------------ */
/* Screen 2 · Tomorrow                                                 */
/* ------------------------------------------------------------------ */

export type ForecastInput = {
  weather: TomorrowWeather | null;
  todayKey: string;
  checkIns: Record<string, CheckIn>;
  weatherLog: WeatherLog;
};

/** Days the personal model must have learnt from for the forecast's confidence to be "mitjana" and "alta". */
export const CONFIDENCE_DAYS = { medium: 14, high: 60 } as const;

/** |ΔTmax| from today to tomorrow that the app calls a sudden change (°C), as in Desencadenants. */
const TEMP_CHANGE_SUDDEN = 5;

/** Icons and colours of the daily check-in questions (screen "Avui"), so each input looks the same everywhere. */
const CHECK_IN_LOOK = {
  fatigue: { icon: { ios: 'battery.25percent', android: 'battery_2_bar', web: 'battery_2_bar' }, color: Pastel.blue },
  stress: { icon: { ios: 'brain.head.profile', android: 'psychology', web: 'psychology' }, color: Pastel.teal },
  sleep: { icon: { ios: 'bed.double.fill', android: 'bed', web: 'bed' }, color: Pastel.indigo },
  activity: { icon: { ios: 'figure.walk', android: 'directions_walk', web: 'directions_walk' }, color: Pastel.green },
} as const;

/** Rated days before `dateKey`: with fewer than MIN_DAYS_FOR_BASELINE, "usual" is still the population mean. */
const usualFromPopulation = (history: DayRecord[], dateKey: string) =>
  history.filter((d) => d.date < dateKey && d.fatigue != null && !d.relapse && !d.recovery).length < MIN_DAYS_FOR_BASELINE;

/** The person's usual fatigue today (the forecast's starting point), and whether it is still the population mean. */
export function getUsualFatigue(checkIns: Record<string, CheckIn>, weatherLog: WeatherLog, todayKey: string) {
  const history = toHistory(checkIns);
  const state = learnFromHistory(POPULATION, history, weatherLog);
  return {
    usual: round1(usualFatigue(state, history, todayKey, weatherLog)),
    fromPopulation: usualFromPopulation(history, todayKey),
  };
}

/**
 * Tomorrow's forecast, or null when the model does not have all its inputs: today's check-in (fatigue, sleep, stress,
 * activity) and today's and tomorrow's temperature. The app never forecasts with missing inputs. Also null when today's
 * check-in reports possible relapse symptoms: a relapse can't be predicted, the person is referred to the clinical team.
 */
export function getForecast({ weather, todayKey, checkIns, weatherLog }: ForecastInput): FatigueForecast | null {
  const checkIn = checkIns[todayKey];
  const tomorrowKey = dayKey(addDays(parseDayKey(todayKey), 1));
  const wToday: DayWeather | undefined = weather ? { tMax: weather.tMaxToday, tMin: weather.tMinToday } : weatherLog[todayKey];
  const wTomorrow: DayWeather | undefined = weather
    ? { tMax: weather.tMaxTomorrow, tMin: weather.tMinTomorrow }
    : weatherLog[tomorrowKey];
  if (!checkIn || !wToday || !wTomorrow || checkIn.relapseSymptoms) return null;

  const history = toHistory(checkIns);
  const state = learnFromHistory(POPULATION, history, weatherLog);
  const usual = usualFatigue(state, history, todayKey, weatherLog);
  const today: DayRecord = {
    date: todayKey,
    fatigue: checkIn.fatigue,
    sleep: checkIn.sleep,
    activity: checkIn.activity,
    stress: checkIn.stress,
  };
  const x = buildFeatures(state, today, todayKey, history, usual, wToday, wTomorrow);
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
  // What the watch measured follows the words ("· 6 h 40 min, son 78/100 (rellotge)") when the answer came from it.
  const watch = checkIn.watch;
  const accepted = (field: 'sleep' | 'activity') => !!watch?.accepted.includes(field);
  const sleepNote =
    accepted('sleep') && watch?.sleep ? ` · ${formatSleepHours(watch.sleep.hours)}, son ${watch.sleep.score}/100 (rellotge)` : '';
  const activityNote =
    accepted('activity') && watch?.activity ? ` · ${watch.activity.load} min d’esforç dur (rellotge)` : '';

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
      vsUsual(v.sleep, AS_USUAL_Z, 'Has dormit millor del normal', 'Has dormit pitjor del normal', 'Has dormit com sempre') +
      sleepNote,
    ...CHECK_IN_LOOK.sleep,
  });
  add('stress', Math.abs(v.stress) >= AS_USUAL_Z, {
    id: 'stress',
    title: 'Estrès',
    detail: vsUsual(v.stress, AS_USUAL_Z, 'Més estrès del normal', 'Menys estrès del normal', 'Estrès com sempre'),
    ...CHECK_IN_LOOK.stress,
  });
  add('activity', Math.abs(v.activity) >= AS_USUAL_Z, {
    id: 'activity',
    title: 'Activitat física intensa',
    detail:
      vsUsual(
        v.activity,
        AS_USUAL_Z,
        'Més activitat intensa del normal',
        'Menys activitat intensa del normal',
        'Activitat intensa com sempre',
      ) + activityNote,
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
      color: Pastel.gray,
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
  const z80 = 1.2816; // 80% interval
  return {
    date: addDays(startOfDay(parseDayKey(todayKey)), 1),
    expected,
    level: fatigueLevel(expected, usual),
    low: round1(clamp10(p.expected - z80 * p.sd)),
    high: round1(clamp10(p.expected + z80 * p.sd)),
    baseline: round1(usual),
    risk: p.risk,
    confidence: state.nDays < CONFIDENCE_DAYS.medium ? 'baixa' : state.nDays < CONFIDENCE_DAYS.high ? 'mitjana' : 'alta',
    daysLearnt: state.nDays,
    reasons,
  };
}

/** One bar of Demà's week chart: a logged day (high = the shared high-fatigue rule) or tomorrow's forecast. */
export type WeekDay = { date: Date; value: number | null; high: boolean; kind: 'past' | 'today' | 'tomorrow' };

/** The last six days, today and tomorrow, each marked as a high-fatigue day with the same rule as Historial. */
export function getWeek(
  checkIns: Record<string, CheckIn>,
  weatherLog: WeatherLog,
  todayKey: string,
  forecast: FatigueForecast | null,
): WeekDay[] {
  const history = toHistory(checkIns);
  const state = learnFromHistory(POPULATION, history, weatherLog);
  const today = parseDayKey(todayKey);
  const logged: WeekDay[] = [6, 5, 4, 3, 2, 1, 0].map((ago) => {
    const date = addDays(today, -ago);
    const key = dayKey(date);
    const ci = checkIns[key];
    const fatigue = ci?.fatigue ?? null;
    const leftOut = history.some((d) => d.date === key && (d.relapse || d.recovery));
    const high = fatigue !== null && !leftOut && isHighFatigueDay(fatigue, usualFatigue(state, history, key, weatherLog));
    return { date, value: fatigue, high, kind: ago === 0 ? 'today' : 'past' };
  });
  return [
    ...logged,
    { date: addDays(today, 1), value: forecast?.expected ?? null, high: forecast?.level.id === 'high', kind: 'tomorrow' },
  ];
}

/* ------------------------------------------------------------------ */
/* Screen 3 · Triggers report                                          */
/* ------------------------------------------------------------------ */

/** Days shown for each period; "max" goes back to the first check-in. */
const PERIOD_DAYS: Record<Exclude<ReportPeriod, 'max'>, number> = { '90d': 90, '1y': 365 };

/** Number of days from `start` to `end`, both included. */
const daysBetween = (start: Date, end: Date) => Math.round((startOfDay(end).getTime() - startOfDay(start).getTime()) / 86_400_000) + 1;

export function getTriggersReport(
  checkIns: Record<string, CheckIn>,
  weatherLog: WeatherLog,
  today: Date = new Date(),
  patientCode = 'Sense codi',
  demo = false,
  period: ReportPeriod = '90d',
): TriggersReport {
  const history = toHistory(checkIns);
  // Keep each learning day's weights too, to chart how every factor's effect changed over the period.
  const learnt: { date: string; mean: number[] }[] = [];
  const state = learnFromHistory(POPULATION, history, weatherLog, (date, s) => learnt.push({ date, mean: s.mean }));
  const table = weightTable(state);
  const byDate = new Map(history.map((d) => [d.date, d]));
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
    const relapse = ci?.relapseSymptoms === true;
    const recovery = byDate.get(key)?.recovery === true;
    daily.push({
      date,
      fatigue: ci?.fatigue ?? null,
      tMax: w?.tMax ?? null,
      high: ci && !relapse && !recovery ? isHighFatigueDay(ci.fatigue, usual) : false,
    });
    if (!ci) continue;
    days.push({
      date,
      fatigue: ci.fatigue,
      usual,
      relapse,
      recovery,
      usualFromPopulation: usualFromPopulation(history, key),
      fatiguePrev: prev?.fatigue ?? null,
      usualPrev: prev ? usualFatigue(state, history, prevKey, weatherLog) : null,
      tMax: w ? Math.round(w.tMax) : null,
      tMin: w ? Math.round(w.tMin) : null,
      tMaxDelta: w && wPrev ? Math.round(w.tMax - wPrev.tMax) : null,
      sleepPrev: prev?.sleep ?? null,
      stressPrev: prev?.stress ?? null,
      activityPrev: prev?.activity ?? null,
      // Same comparison the model makes: the previous day's answer vs the person's own 90 days before it.
      sleepPrevZ: prev ? inputZ(history, prevKey, 'sleep') : null,
      stressPrevZ: prev ? inputZ(history, prevKey, 'stress') : null,
      activityPrevZ: prev ? inputZ(history, prevKey, 'activity') : null,
      sleepPrevWatch: fromWatch(prev, 'sleep'),
      activityPrevWatch: fromWatch(prev, 'activity'),
    });
  }

  // Weights at the end of each day of the period: the last learning day on or before it (the population prior before any).
  const weightsByDay: number[][] = [];
  let k = 0;
  let current = state.priorMean;
  for (const d of daily) {
    const key = dayKey(d.date);
    while (k < learnt.length && learnt[k].date <= key) current = learnt[k++].mean;
    weightsByDay.push(current);
  }

  const factors: TriggerFactor[] = (Object.keys(FACTOR_INFO) as FactorId[]).map((id) => {
    const row = table[FEATURE_OF[id]];
    const ref = EFFECT_REFERENCE[id];
    const fi = FEATURE_NAMES.indexOf(FEATURE_OF[id]);
    const a = row.low90 * ref;
    const b = row.high90 * ref;
    return {
      id,
      ...FACTOR_INFO[id],
      effect: round1(row.weight * ref),
      low: round1(Math.min(a, b)),
      high: round1(Math.max(a, b)),
      daysObserved: days.filter((d) => PRESENT[id](d)).length,
      trend: weightsByDay.map((w) => w[fi] * ref),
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
    // A possible relapse (or its recovery) is not a pseudo-relapse: never a high-fatigue episode; relapse days are listed apart.
    episodes: days
      .filter((d) => !d.relapse && !d.recovery && isHighFatigueDay(d.fatigue, d.usual))
      .sort((x, y) => y.date.getTime() - x.date.getTime()),
    relapseDays: days.filter((d) => d.relapse).map((d) => d.date).reverse(),
    recoveryDaysLogged: days.filter((d) => d.recovery).length,
    daily,
    watchDays: {
      sleep: days.filter((d) => fromWatch(checkIns[dayKey(d.date)], 'sleep')).length,
      activity: days.filter((d) => fromWatch(checkIns[dayKey(d.date)], 'activity')).length,
    },
  };
}
