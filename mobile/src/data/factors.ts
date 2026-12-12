/**
 * The six factors the app talks about (team decision 2026-12-12, docs/decisions.md) and the types the screens use.
 * The numbers behind them come from the model in `src/lib/forecast.ts` + `src/lib/risk-model.ts`.
 */
import type { SFSymbol } from 'expo-symbols';

import weights from '@/data/weights-population.json';
import { BAD_DAY_DELTA, isHighFatigueDay } from '@/lib/risk-model';

export type Icon = { ios: SFSymbol; android: string; web: string };

export type FactorId = 'fatigue-prev' | 'temp-change' | 'heat' | 'cold' | 'sleep' | 'stress' | 'activity';

/**
 * When a factor counts as "present" on a day (used to count days and flag the conditions of high-fatigue days).
 * Heat and cold are the model's own thresholds (heat: Tmax ≥ 25 °C, the meteorological "summer day"; cold: Tmin ≤ 5 °C).
 * Sleep, stress and activity use the model's own comparison: the previous day's answer is at least `personalZ` standard
 * deviations away from the person's previous 28 days (worse sleep, more stress, more activity), the same size of change
 * the effect in "Desencadenants" is given for (EFFECT_REFERENCE = ±1).
 */
export const THRESHOLDS = {
  heatTMax: weights.heat_threshold_c, // °C, max temperature at or above
  coldTMin: weights.cold_threshold_c, // °C, min temperature at or below
  tempChange: 5, // °C, change of max temperature vs the day before (up or down)
  personalZ: 1, // sleep/stress/activity: standard deviations away from the person's own usual
} as const;

/**
 * Size of the factor used to show its effect in "Desencadenants": the model's weight × this amount.
 * Weather in °C; check-in factors in "one clearly different day for you" (one standard deviation of your own answers).
 */
export const EFFECT_REFERENCE: Record<FactorId, number> = {
  'fatigue-prev': BAD_DAY_DELTA, // the day before was 1.5 points above usual
  'temp-change': 5,
  heat: 5,
  cold: 5,
  sleep: -1, // one night clearly worse than usual
  stress: 1,
  activity: 1,
};

/**
 * One short, general tip per factor on how to lower its effect, shown in "Historial". Common-sense self-care ideas, not
 * clinical advice ⚠️ (to review with the clinical team).
 */
export const FACTOR_TIPS: Record<FactorId, string> = {
  'fatigue-prev': "Després d'un dia esgotador, guarda energia i fes pauses.",
  'temp-change': 'Si el temps canvia molt, adapta la roba i el ritme del dia.',
  heat: "Amb calor, refresca't i evita les hores centrals del dia.",
  cold: "Amb fred, abriga't bé i escalfa't abans de sortir.",
  sleep: 'Mantén uns horaris de son regulars i un descans tranquil.',
  stress: 'Busca moments de calma i descans durant el dia.',
  activity: "Reparteix l'esforç i fes pauses abans d'esgotar-te.",
};

export const FACTOR_INFO: Record<FactorId, { name: string; definition: string; icon: Icon; color: string }> = {
  'fatigue-prev': {
    name: 'Fatiga alta el dia anterior',
    definition: `El dia anterior la fatiga va ser ${String(BAD_DAY_DELTA).replace('.', ',')} punts per sobre de la teva habitual`,
    icon: { ios: 'battery.25percent', android: 'battery_2_bar', web: 'battery_2_bar' },
    color: '#FF9500', // same icon and colour as the "Fatiga" question of the check-in
  },
  'temp-change': {
    name: 'Canvi brusc de temperatura',
    definition: `La màxima canvia ${THRESHOLDS.tempChange} °C respecte del dia anterior`,
    icon: { ios: 'arrow.up.arrow.down', android: 'swap_vert', web: 'swap_vert' },
    color: '#FF9500',
  },
  heat: {
    name: 'Calor',
    definition: `Màxima de ${THRESHOLDS.heatTMax + EFFECT_REFERENCE.heat} °C (${EFFECT_REFERENCE.heat} °C per sobre de ${THRESHOLDS.heatTMax} °C)`,
    icon: { ios: 'sun.max.fill', android: 'sunny', web: 'sunny' },
    color: '#FF3B30',
  },
  cold: {
    name: 'Fred',
    definition: `Mínima de ${THRESHOLDS.coldTMin - EFFECT_REFERENCE.cold} °C (${EFFECT_REFERENCE.cold} °C per sota de ${THRESHOLDS.coldTMin} °C)`,
    icon: { ios: 'snowflake', android: 'ac_unit', web: 'ac_unit' },
    color: '#30B0C7',
  },
  sleep: {
    name: 'Son de mala qualitat',
    definition: 'Una nit clarament pitjor del que és habitual en tu, al registre del dia anterior',
    icon: { ios: 'bed.double.fill', android: 'bed', web: 'bed' },
    color: '#5856D6',
  },
  stress: {
    name: 'Estrès alt',
    definition: 'Un dia clarament més estressant del que és habitual en tu, el dia anterior',
    icon: { ios: 'brain.head.profile', android: 'psychology', web: 'psychology' },
    color: '#AF52DE',
  },
  activity: {
    name: 'Activitat física intensa',
    definition: 'Un dia clarament més actiu del que és habitual en tu, el dia anterior',
    icon: { ios: 'figure.walk', android: 'directions_walk', web: 'directions_walk' },
    color: '#34C759', // same icon and colour as the "Activitat física" question of the check-in
  },
};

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
  tMinToday: number;
  /** Max/min per day (`YYYY-MM-DD`): the last 14 days, today and tomorrow. Saved so the model can learn. */
  days: Record<string, { tMax: number; tMin: number }>;
};

export type ForecastReason = {
  id: FactorId | 'fatigue-today' | 'other';
  title: string;
  detail: string;
  /** Points of fatigue (0–10 scale) this input adds to (or, if negative, takes from) the person's usual level. */
  contribution: number;
  /**
   * `none`: the input is as usual (or absent) today, so it adds nothing to this forecast. `unclear`: it is present today
   * but the person's weight for it is still uncertain (90% interval includes zero). `effect`: present, with a clear weight.
   */
  status: 'effect' | 'unclear' | 'none';
  icon: Icon;
  color: string;
};

export type FatigueForecast = {
  date: Date;
  expected: number;
  low: number;
  high: number;
  baseline: number;
  /** Probability (0–1) of a high-fatigue day: ≥ usual + 1.5 or ≥ 7. */
  risk: number;
  confidence: 'baixa' | 'mitjana' | 'alta';
  daysOfData: number;
  /** Days the personal model has learnt from (pairs of consecutive check-ins). */
  daysLearnt: number;
  summary: string;
  reasons: ForecastReason[];
  /** Why the forecast is uncertain, when one input dominates the uncertainty. */
  uncertainty: string | null;
};

/* ------------------------------------------------------------------ */
/* Screen 3 · Triggers report                                          */
/* ------------------------------------------------------------------ */

/** Conditions recorded on a day (null = not recorded). */
export type HighFatigueEpisode = {
  date: Date;
  fatigue: number;
  /** The person's usual fatigue at that date (last 90 rated days without the weather's known effect, or the population value). */
  usual: number;
  /** Fatigue logged the day before, and the usual level then (null = not logged). */
  fatiguePrev: number | null;
  usualPrev: number | null;
  tMax: number | null;
  tMin: number | null;
  /** Change of max temperature vs the day before (°C). */
  tMaxDelta: number | null;
  /**
   * Personal data from the check-in of the day before (0–10): the model predicts a day from the previous day's check-in
   * plus that day's temperature.
   */
  sleepPrev: number | null;
  stressPrev: number | null;
  activityPrev: number | null;
  /** The same answers compared with the person's own previous 28 days (standard deviations, as the model sees them). */
  sleepPrevZ: number | null;
  stressPrevZ: number | null;
  activityPrevZ: number | null;
  /**
   * Set when the input comes from the watch (Health Connect) instead of the slider: the measured value of the day
   * before ("6 h 40 min", "4.230 passos", "VFC 32 ms", or "—" without watch data). Screens show it instead of "x/10".
   */
  sleepPrevText?: string;
  stressPrevText?: string;
  activityPrevText?: string;
};

export type TriggerFactor = {
  id: FactorId;
  name: string;
  definition: string;
  /** Points of fatigue the model adds for the size of factor in `definition`. */
  effect: number;
  low: number;
  high: number;
  daysObserved: number;
  icon: Icon;
  color: string;
  presentOn: (episode: HighFatigueEpisode) => boolean;
};

/** Stretch of time shown in "Historial" and the PDF: the last 90 days, the last year, or everything since the first check-in. */
export type ReportPeriod = '90d' | '1y' | 'max';

export type DailyPoint = { date: Date; fatigue: number | null; tMax: number | null; /** High-fatigue day by the shared rule. */ high: boolean };

export type TriggersReport = {
  patientCode: string;
  periodStart: Date;
  periodEnd: Date;
  /** Which stretch of time the report covers. */
  period: ReportPeriod;
  daysInPeriod: number;
  daysLogged: number;
  meanFatigue: number;
  /** High-fatigue day: fatigue ≥ usual + `deltaThreshold` or ≥ `threshold`. */
  threshold: number;
  deltaThreshold: number;
  /** True when the report shows the simulated demo patient. */
  demo: boolean;
  /** Days the personal model has learnt from. */
  daysLearnt: number;
  factors: TriggerFactor[];
  episodes: HighFatigueEpisode[];
  daily: DailyPoint[];
};

const isNum = (v: number | null): v is number => v !== null && Number.isFinite(v);

export const PRESENT: Record<FactorId, (e: HighFatigueEpisode) => boolean> = {
  'fatigue-prev': (e) => isNum(e.fatiguePrev) && isNum(e.usualPrev) && isHighFatigueDay(e.fatiguePrev, e.usualPrev),
  'temp-change': (e) => isNum(e.tMaxDelta) && Math.abs(e.tMaxDelta) >= THRESHOLDS.tempChange,
  heat: (e) => isNum(e.tMax) && e.tMax >= THRESHOLDS.heatTMax,
  cold: (e) => isNum(e.tMin) && e.tMin <= THRESHOLDS.coldTMin,
  sleep: (e) => isNum(e.sleepPrevZ) && e.sleepPrevZ <= -THRESHOLDS.personalZ,
  stress: (e) => isNum(e.stressPrevZ) && e.stressPrevZ >= THRESHOLDS.personalZ,
  activity: (e) => isNum(e.activityPrevZ) && e.activityPrevZ >= THRESHOLDS.personalZ,
};

/**
 * The same classification as `strengthOf`, for what one input adds to one day's forecast (points). A single day's push
 * has no interval, so there is no "Efecte no clar"; a negative push lowers the expected fatigue.
 */
export function contributionStrength(points: number): { label: string; color: string } {
  if (points < 0) return { label: 'Redueix la fatiga', color: '#34C759' };
  return strengthOf({ effect: points, low: points, high: points });
}

export function strengthOf(factor: Pick<TriggerFactor, 'effect' | 'low' | 'high'>): { label: string; color: string } {
  if (factor.low <= 0 && factor.high >= 0) return { label: 'Efecte no clar', color: '#8E8E93' };
  if (factor.effect < 0) return { label: 'Et sol ajudar', color: '#34C759' };
  if (factor.effect >= 1.5) return { label: 'Efecte fort', color: '#FF3B30' };
  if (factor.effect >= 0.8) return { label: 'Efecte moderat', color: '#FF9500' };
  return { label: 'Efecte lleu', color: '#FFCC00' };
}
