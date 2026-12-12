/**
 * Connects the screens to the model: turns the stored check-ins and weather into tomorrow's forecast (screen "Demà")
 * and the triggers report (screen "Desencadenants" + PDF). The maths lives in `risk-model.ts`; this file only adapts
 * data and writes the Catalan explanations.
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
  type TomorrowWeather,
  type TriggerFactor,
  type TriggersReport,
} from '@/data/factors';
import weightsJson from '@/data/weights-population.json';
import { addDays, dayKey, parseDayKey, startOfDay } from '@/lib/dates';
import { formatNumber } from '@/lib/format';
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

function toHistory(checkIns: Record<string, CheckIn>): DayRecord[] {
  return Object.values(checkIns).map((c) => ({
    date: c.date,
    fatigue: c.fatigue,
    sleep: c.sleep,
    stress: c.stress,
    activity: c.activity,
  }));
}

/** The person's model, learnt from all stored check-ins (cheap: a few hundred 7×7 updates). */
export function personalModel(checkIns: Record<string, CheckIn>, weatherLog: WeatherLog): PersonalState {
  return learnFromHistory(POPULATION, toHistory(checkIns), weatherLog);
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

const comparedWithUsual = (z: number, more: string, less: string) => (z > 0 ? more : less);

export function getForecast({ weather, todayKey, checkIns, weatherLog }: ForecastInput): FatigueForecast {
  const history = toHistory(checkIns);
  const state = learnFromHistory(POPULATION, history, weatherLog);
  const checkIn = checkIns[todayKey];
  const usual = usualFatigue(state, history, todayKey);
  const tomorrowKey = dayKey(addDays(parseDayKey(todayKey), 1));
  const wToday: DayWeather | undefined = weather ? { tMax: weather.tMaxToday, tMin: weather.tMinToday } : weatherLog[todayKey];
  const wTomorrow: DayWeather | undefined = weather
    ? { tMax: weather.tMaxTomorrow, tMin: weather.tMinTomorrow }
    : weatherLog[tomorrowKey];

  const today: DayRecord | undefined = checkIn
    ? { date: todayKey, fatigue: checkIn.fatigue, sleep: checkIn.sleep, stress: checkIn.stress, activity: checkIn.activity }
    : undefined;
  const x = buildFeatures(state, today, todayKey, history, usual, wToday, wTomorrow);
  const p = predict(state, x, usual);

  // One explanation row per input that moves the forecast by at least 0.05 points.
  const reasons: ForecastReason[] = [];
  let shown = 0;
  const c = p.contributions;
  const v = p.values;
  const add = (contribution: number, r: Omit<ForecastReason, 'contribution'>) => {
    if (Math.abs(contribution) < 0.05) return;
    reasons.push({ ...r, contribution: round1(contribution) });
    shown += contribution;
  };
  if (checkIn) {
    add(c.fatigue_today, {
      id: 'fatigue-today',
      title: 'Com estàs avui',
      detail: `Avui has marcat ${checkIn.fatigue}/10 de fatiga; el teu habitual és ${formatNumber(usual, 1)}. La fatiga tendeix a durar.`,
      icon: { ios: 'battery.25percent', android: 'battery_2_bar', web: 'battery_2_bar' },
      color: '#FF9500',
    });
    add(c.sleep, {
      id: 'sleep',
      title: comparedWithUsual(v.sleep, 'Has dormit millor del normal', 'Has dormit pitjor del normal'),
      detail: `Qualitat del son de ${checkIn.sleep}/10 aquesta nit.`,
      icon: FACTOR_INFO.sleep.icon,
      color: FACTOR_INFO.sleep.color,
    });
    add(c.stress, {
      id: 'stress',
      title: comparedWithUsual(v.stress, 'Més estrès del normal', 'Menys estrès del normal'),
      detail: `Avui has indicat un estrès de ${checkIn.stress}/10.`,
      icon: FACTOR_INFO.stress.icon,
      color: FACTOR_INFO.stress.color,
    });
    add(c.activity, {
      id: 'activity',
      title: comparedWithUsual(v.activity, 'Més activitat física del normal', 'Menys activitat física del normal'),
      detail: `Avui has fet una activitat física de ${checkIn.activity}/10.`,
      icon: FACTOR_INFO.activity.icon,
      color: FACTOR_INFO.activity.color,
    });
  }
  if (wToday && wTomorrow) {
    const delta = Math.round(wTomorrow.tMax - wToday.tMax);
    add(c.temp_change, {
      id: 'temp-change',
      title: 'Canvi de temperatura',
      detail: `Demà farà ${Math.abs(delta)} °C ${delta > 0 ? 'més' : 'menys'} que avui (màxima de ${Math.round(wTomorrow.tMax)} °C).`,
      icon: FACTOR_INFO['temp-change'].icon,
      color: FACTOR_INFO['temp-change'].color,
    });
  }
  if (wTomorrow) {
    add(c.heat, {
      id: 'heat',
      title: 'Calor',
      detail: `Demà s'esperen ${Math.round(wTomorrow.tMax)} °C de màxima.`,
      icon: FACTOR_INFO.heat.icon,
      color: FACTOR_INFO.heat.color,
    });
    add(c.cold, {
      id: 'cold',
      title: 'Fred',
      detail: `Demà la mínima serà de ${Math.round(wTomorrow.tMin)} °C.`,
      icon: FACTOR_INFO.cold.icon,
      color: FACTOR_INFO.cold.color,
    });
  }
  const rest = p.expected - usual - shown; // small terms not shown (+ clamping to 0–10)
  if (Math.abs(rest) >= 0.05) {
    reasons.push({
      id: 'other',
      title: 'Altres efectes petits',
      detail: 'La suma dels factors que gairebé no influeixen avui.',
      contribution: round1(rest),
      icon: { ios: 'ellipsis.circle', android: 'more_horiz', web: 'more_horiz' },
      color: '#8E8E93',
    });
  }
  reasons.sort((a, b) => b.contribution - a.contribution);

  const expected = round1(clamp10(p.expected));
  const label = expected >= 7 ? 'alta' : expected >= 4 ? 'moderada' : 'baixa';
  const pushing = reasons.filter((r) => r.contribution > 0 && r.id !== 'other').slice(0, 2);
  const riskText = `Probabilitat d’un dia de fatiga alta: ${Math.round(p.risk * 100)}%.`;
  const summary = pushing.length
    ? `Demà la teva fatiga podria ser ${label}, sobretot per: ${pushing.map((r) => r.title.toLowerCase()).join(' i ')}. ${riskText}`
    : `S’espera una fatiga semblant a la teva habitual. ${riskText}`;

  const missing: FatigueForecast['missing'] = [];
  if (!wTomorrow) missing.push('temperatura');
  if (!checkIn) missing.push('registre');

  const z80 = 1.2816; // 80% interval
  return {
    date: addDays(startOfDay(parseDayKey(todayKey)), 1),
    expected,
    low: round1(clamp10(p.expected - z80 * p.sd)),
    high: round1(clamp10(p.expected + z80 * p.sd)),
    baseline: round1(usual),
    risk: p.risk,
    confidence: state.nDays < 14 ? 'baixa' : state.nDays < 60 ? 'mitjana' : 'alta',
    daysOfData: history.length,
    daysLearnt: state.nDays,
    summary,
    reasons,
    uncertainty: p.uncertainFeature
      ? `Encara no sabem bé com t’afecta ${LABEL[p.uncertainFeature]}: per això l’interval és ampli. Cada registre l’afina.`
      : null,
    missing,
  };
}

/* ------------------------------------------------------------------ */
/* Screen 3 · Triggers report                                          */
/* ------------------------------------------------------------------ */

const PERIOD_DAYS = 90;

export function getTriggersReport(
  checkIns: Record<string, CheckIn>,
  weatherLog: WeatherLog,
  today: Date = new Date(),
  patientCode = 'Sense codi',
  demo = false,
): TriggersReport {
  const history = toHistory(checkIns);
  const state = learnFromHistory(POPULATION, history, weatherLog);
  const table = weightTable(state);
  const end = startOfDay(today);
  const start = addDays(end, -(PERIOD_DAYS - 1));

  // Conditions of every logged day in the period.
  const days: HighFatigueEpisode[] = [];
  const daily: DailyPoint[] = [];
  for (let i = 0; i < PERIOD_DAYS; i++) {
    const date = addDays(start, i);
    const key = dayKey(date);
    const prevKey = dayKey(addDays(date, -1));
    const ci = checkIns[key];
    const w = weatherLog[key];
    const wPrev = weatherLog[prevKey];
    const prev = checkIns[prevKey];
    // Same high-fatigue rule as the forecast: ≥ usual + 1.5 or ≥ 7, with the usual level the person had at that date.
    const usual = usualFatigue(state, history, key);
    daily.push({ date, fatigue: ci?.fatigue ?? null, tMax: w?.tMax ?? null, high: ci ? isHighFatigueDay(ci.fatigue, usual) : false });
    if (!ci) continue;
    days.push({
      date,
      fatigue: ci.fatigue,
      usual,
      fatiguePrev: prev?.fatigue ?? null,
      usualPrev: prev ? usualFatigue(state, history, prevKey) : null,
      tMax: w ? Math.round(w.tMax) : null,
      tMin: w ? Math.round(w.tMin) : null,
      tMaxDelta: w && wPrev ? Math.round(w.tMax - wPrev.tMax) : null,
      sleepPrev: prev?.sleep ?? null,
      stressPrev: prev?.stress ?? null,
      activityPrev: prev?.activity ?? null,
      // Same comparison the model makes: the previous day's answer vs the person's own 28 days before it.
      sleepPrevZ: prev ? inputZ(history, prevKey, 'sleep') : null,
      stressPrevZ: prev ? inputZ(history, prevKey, 'stress') : null,
      activityPrevZ: prev ? inputZ(history, prevKey, 'activity') : null,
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
    daysInPeriod: PERIOD_DAYS,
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
