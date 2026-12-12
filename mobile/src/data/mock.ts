/**
 * EXAMPLE DATA and PLACEHOLDER logic for the prototype UI. Nothing here is a trained model and nothing is a real statistic.
 *
 * - `getTriggersReport()` returns example factor effects and high-fatigue days (screen 3 and the PDF).
 * - `getForecast()` is a PLACEHOLDER: it adds the example effects of the factors present tomorrow (real temperature from
 *   Open-Meteo + today's check-in) to an example usual level. The model team replaces both functions with real output of the
 *   same types; the screens should not need changes.
 *
 * The model only uses six factors: heat, sudden temperature change, cold, sleep, stress and physical activity
 * (humidity and pressure are not used; team decision 2026-12-12, docs/decisions.md).
 */
import type { SFSymbol } from 'expo-symbols';

import { addDays, startOfDay } from '@/lib/dates';

export type Icon = { ios: SFSymbol; android: string; web: string };

/* ------------------------------------------------------------------ */
/* The six factors                                                     */
/* ------------------------------------------------------------------ */

export type FactorId = 'temp-change' | 'heat' | 'cold' | 'sleep' | 'stress' | 'activity';

/**
 * Thresholds that define when a factor is "present". ⚠️ Placeholders for the prototype: the heat and cold limits should be
 * checked against local Meteocat/AEMET warning thresholds (docs/02-datasets.md §2.4) or learned per person.
 */
export const THRESHOLDS = {
  heatTMax: 28, // °C, max temperature at or above
  coldTMin: 5, // °C, min temperature at or below
  tempChange: 5, // °C, change of max temperature vs the day before (up or down)
  poorSleep: 4, // sleep quality at or below (0–10)
  highStress: 7, // stress at or above (0–10)
  highActivity: 8, // physical activity at or above (0–10), the day before
} as const;

export const FACTOR_INFO: Record<FactorId, { name: string; definition: string; icon: Icon; color: string }> = {
  'temp-change': {
    name: 'Canvi brusc de temperatura',
    definition: `La màxima puja o baixa ${THRESHOLDS.tempChange} °C o més respecte del dia anterior`,
    icon: { ios: 'arrow.up.arrow.down', android: 'swap_vert', web: 'swap_vert' },
    color: '#FF9500',
  },
  heat: {
    name: 'Calor',
    definition: `Temperatura màxima de ${THRESHOLDS.heatTMax} °C o més`,
    icon: { ios: 'sun.max.fill', android: 'sunny', web: 'sunny' },
    color: '#FF3B30',
  },
  cold: {
    name: 'Fred',
    definition: `Temperatura mínima de ${THRESHOLDS.coldTMin} °C o menys`,
    icon: { ios: 'snowflake', android: 'ac_unit', web: 'ac_unit' },
    color: '#30B0C7',
  },
  sleep: {
    name: 'Son de mala qualitat',
    definition: `Qualitat del son de ${THRESHOLDS.poorSleep}/10 o menys al registre del dia anterior`,
    icon: { ios: 'bed.double.fill', android: 'bed', web: 'bed' },
    color: '#5856D6',
  },
  stress: {
    name: 'Estrès alt',
    definition: `Estrès de ${THRESHOLDS.highStress}/10 o més el dia anterior`,
    icon: { ios: 'brain.head.profile', android: 'psychology', web: 'psychology' },
    color: '#AF52DE',
  },
  activity: {
    name: 'Activitat física intensa',
    definition: `Activitat física de ${THRESHOLDS.highActivity}/10 o més el dia anterior`,
    icon: { ios: 'figure.run', android: 'directions_run', web: 'directions_run' },
    color: '#FF2D55',
  },
};

/** Example effects (points of fatigue on a 0–10 scale) with their uncertainty interval and days observed. */
const EXAMPLE_EFFECTS: Record<FactorId, { effect: number; low: number; high: number; daysObserved: number }> = {
  'temp-change': { effect: 1.8, low: 1.2, high: 2.4, daysObserved: 21 },
  sleep: { effect: 1.4, low: 0.9, high: 1.9, daysObserved: 19 },
  heat: { effect: 1.2, low: 0.6, high: 1.8, daysObserved: 15 },
  stress: { effect: 0.9, low: 0.4, high: 1.4, daysObserved: 17 },
  activity: { effect: 0.7, low: 0.1, high: 1.3, daysObserved: 9 },
  cold: { effect: 0.6, low: 0.1, high: 1.1, daysObserved: 11 },
};

/** Example usual fatigue of the person (the starting point of every explanation). */
const EXAMPLE_BASELINE = 4.3;

/* ------------------------------------------------------------------ */
/* Screen 2 · Tomorrow's forecast                                      */
/* ------------------------------------------------------------------ */

/** Temperatures from Open-Meteo for the person's location. */
export type TomorrowWeather = {
  /** Municipality name, or null when it can't be resolved (e.g. on web). */
  place: string | null;
  /** True when location was not available and a default place is used. */
  isDefaultPlace: boolean;
  tMaxTomorrow: number;
  tMinTomorrow: number;
  tMaxToday: number;
};

export type ForecastInput = {
  weather: TomorrowWeather | null;
  checkIn: { sleep: number; stress: number; activity: number } | undefined;
};

export type ForecastReason = {
  id: FactorId;
  title: string;
  detail: string;
  /** Points of fatigue (0–10 scale) this factor adds to the person's usual level. */
  contribution: number;
  icon: Icon;
  color: string;
};

export type FatigueForecast = {
  date: Date;
  expected: number;
  low: number;
  high: number;
  baseline: number;
  confidence: 'baixa' | 'mitjana' | 'alta';
  daysOfData: number;
  summary: string;
  reasons: ForecastReason[];
  /** Inputs that are missing, so the forecast is less complete. */
  missing: ('temperatura' | 'registre')[];
};

const round1 = (v: number) => Math.round(v * 10) / 10;
const clamp10 = (v: number) => Math.max(0, Math.min(10, v));

/** PLACEHOLDER forecast: example usual level + example effect of each factor present. Replace with the model. */
export function getForecast({ weather, checkIn }: ForecastInput, today: Date = new Date()): FatigueForecast {
  const reasons: ForecastReason[] = [];
  const add = (id: FactorId, title: string, detail: string) =>
    reasons.push({ id, title, detail, contribution: EXAMPLE_EFFECTS[id].effect, icon: FACTOR_INFO[id].icon, color: FACTOR_INFO[id].color });

  if (weather) {
    const delta = Math.round(weather.tMaxTomorrow - weather.tMaxToday);
    if (Math.abs(delta) >= THRESHOLDS.tempChange) {
      add(
        'temp-change',
        'Canvi brusc de temperatura',
        `Demà farà ${Math.abs(delta)} °C ${delta > 0 ? 'més' : 'menys'} que avui (màxima de ${Math.round(weather.tMaxTomorrow)} °C).`,
      );
    }
    if (weather.tMaxTomorrow >= THRESHOLDS.heatTMax) {
      add('heat', 'Calor', `Demà s'esperen ${Math.round(weather.tMaxTomorrow)} °C de màxima.`);
    }
    if (weather.tMinTomorrow <= THRESHOLDS.coldTMin) {
      add('cold', 'Fred', `Demà la mínima serà de ${Math.round(weather.tMinTomorrow)} °C.`);
    }
  }
  if (checkIn) {
    if (checkIn.sleep <= THRESHOLDS.poorSleep) add('sleep', 'Has dormit malament', `Qualitat del son de ${checkIn.sleep}/10.`);
    if (checkIn.stress >= THRESHOLDS.highStress) add('stress', 'Estrès alt', `Avui has indicat un estrès de ${checkIn.stress}/10.`);
    if (checkIn.activity >= THRESHOLDS.highActivity) {
      add('activity', 'Activitat física intensa', `Avui has fet molta activitat física (${checkIn.activity}/10).`);
    }
  }
  reasons.sort((a, b) => b.contribution - a.contribution);

  const expected = round1(clamp10(EXAMPLE_BASELINE + reasons.reduce((s, r) => s + r.contribution, 0)));
  const label = expected >= 7 ? 'alta' : expected >= 4 ? 'moderada' : 'baixa';
  const top = reasons.slice(0, 2).map((r) => r.title.charAt(0).toLowerCase() + r.title.slice(1));
  const summary = reasons.length
    ? `Demà la teva fatiga podria ser ${label}, sobretot per: ${top.join(' i ')}.`
    : 'No hi ha cap factor de risc conegut per a demà: s’espera una fatiga semblant a la teva habitual.';

  const missing: FatigueForecast['missing'] = [];
  if (!weather) missing.push('temperatura');
  if (!checkIn) missing.push('registre');

  return {
    date: addDays(startOfDay(today), 1),
    expected,
    low: round1(clamp10(expected - 1)),
    high: round1(clamp10(expected + 1)),
    baseline: EXAMPLE_BASELINE,
    confidence: missing.length ? 'baixa' : 'mitjana',
    daysOfData: getTriggersReport(today).daysLogged,
    summary,
    reasons,
    missing,
  };
}

/* ------------------------------------------------------------------ */
/* Screen 3 · Triggers report                                          */
/* ------------------------------------------------------------------ */

/** Conditions recorded on a day with high fatigue. */
export type HighFatigueEpisode = {
  date: Date;
  fatigue: number;
  tMax: number;
  tMin: number;
  /** Change of max temperature vs the day before (°C). */
  tMaxDelta: number;
  /**
   * Personal data from the check-in of the day before (0–10), because the forecast for a day uses the
   * forecast temperature of that day plus what the person logged the previous day.
   */
  sleepPrev: number;
  stressPrev: number;
  activityPrev: number;
};

export type TriggerFactor = {
  id: FactorId;
  name: string;
  definition: string;
  /** Average change in fatigue (points, 0–10 scale) on days with the factor. */
  effect: number;
  low: number;
  high: number;
  daysObserved: number;
  icon: Icon;
  color: string;
  presentOn: (episode: HighFatigueEpisode) => boolean;
};

export type DailyPoint = { date: Date; fatigue: number | null; tMax: number };

export type TriggersReport = {
  patientCode: string;
  periodStart: Date;
  periodEnd: Date;
  daysInPeriod: number;
  daysLogged: number;
  meanFatigue: number;
  threshold: number;
  factors: TriggerFactor[];
  episodes: HighFatigueEpisode[];
  daily: DailyPoint[];
};

const PRESENT: Record<FactorId, (e: HighFatigueEpisode) => boolean> = {
  'temp-change': (e) => Math.abs(e.tMaxDelta) >= THRESHOLDS.tempChange,
  heat: (e) => e.tMax >= THRESHOLDS.heatTMax,
  cold: (e) => e.tMin <= THRESHOLDS.coldTMin,
  sleep: (e) => e.sleepPrev <= THRESHOLDS.poorSleep,
  stress: (e) => e.stressPrev >= THRESHOLDS.highStress,
  activity: (e) => e.activityPrev >= THRESHOLDS.highActivity,
};

const FACTORS: TriggerFactor[] = (Object.keys(FACTOR_INFO) as FactorId[]).map((id) => ({
  id,
  ...FACTOR_INFO[id],
  ...EXAMPLE_EFFECTS[id],
  presentOn: PRESENT[id],
}));

/** [days ago, fatigue, tMax, tMin, ΔtMax that day; sleep, stress, activity logged the day before] */
const EPISODE_ROWS: [number, number, number, number, number, number, number, number][] = [
  [86, 8, 31, 21, 6, 4, 6, 5],
  [80, 7, 29, 19, 5, 6, 8, 2],
  [71, 9, 32, 22, 7, 3, 7, 8],
  [62, 7, 28, 18, 2, 4, 5, 3],
  [49, 8, 24, 15, 6, 5, 8, 9],
  [37, 7, 21, 12, 5, 3, 4, 2],
  [25, 8, 13, 4, -6, 4, 7, 3],
  [14, 7, 12, 3, -1, 2, 6, 8],
  [5, 8, 17, 9, 8, 5, 7, 3],
];

const PERIOD_DAYS = 90;

/** Deterministic pseudo-random numbers so the example looks the same on every render. */
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function getTriggersReport(today: Date = new Date()): TriggersReport {
  const end = startOfDay(today);
  const start = addDays(end, -(PERIOD_DAYS - 1));
  const rand = seeded(42);

  const episodes: HighFatigueEpisode[] = EPISODE_ROWS.map(
    ([ago, fatigue, tMax, tMin, tMaxDelta, sleepPrev, stressPrev, activityPrev]) => ({
      date: addDays(end, -ago),
      fatigue,
      tMax,
      tMin,
      tMaxDelta,
      sleepPrev,
      stressPrev,
      activityPrev,
    }),
  );
  const byAgo = new Map(EPISODE_ROWS.map((row, i) => [row[0], episodes[i]]));

  const daily: DailyPoint[] = [];
  for (let i = 0; i < PERIOD_DAYS; i++) {
    const ago = PERIOD_DAYS - 1 - i;
    const date = addDays(start, i);
    const episode = byAgo.get(ago);
    // Seasonal cooling from late summer to December, plus noise.
    const tMax = Math.round(27 - (13 * i) / PERIOD_DAYS + (rand() - 0.5) * 5);
    const fatigue = Math.min(6, Math.max(1, Math.round(4 + (rand() - 0.5) * 4)));
    const missing = ago > 0 && rand() < 0.07;
    daily.push(
      episode
        ? { date, fatigue: episode.fatigue, tMax: episode.tMax }
        : { date, fatigue: missing ? null : fatigue, tMax },
    );
  }

  const logged = daily.filter((d) => d.fatigue !== null) as { fatigue: number }[];
  const meanFatigue = logged.reduce((sum, d) => sum + d.fatigue, 0) / logged.length;

  return {
    patientCode: 'P-0427',
    periodStart: start,
    periodEnd: end,
    daysInPeriod: PERIOD_DAYS,
    daysLogged: logged.length,
    meanFatigue,
    threshold: 7,
    factors: FACTORS,
    episodes: [...episodes].sort((a, b) => b.date.getTime() - a.date.getTime()),
    daily,
  };
}

export function strengthOf(factor: Pick<TriggerFactor, 'effect' | 'low' | 'high'>): { label: string; color: string } {
  if (factor.low <= 0 && factor.high >= 0) return { label: 'Efecte no clar', color: '#8E8E93' };
  if (factor.effect < 0) return { label: 'Et sol ajudar', color: '#34C759' };
  if (factor.effect >= 1.5) return { label: 'Efecte fort', color: '#FF3B30' };
  if (factor.effect >= 0.8) return { label: 'Efecte moderat', color: '#FF9500' };
  return { label: 'Efecte lleu', color: '#FFCC00' };
}
