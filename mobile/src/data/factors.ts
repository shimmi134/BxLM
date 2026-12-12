/**
 * The six factors the app talks about (team decision 2026-12-12, docs/decisions.md) and the types the screens use.
 * The numbers behind them come from the model in `src/lib/forecast.ts` + `src/lib/risk-model.ts`.
 */
import type { SFSymbol } from 'expo-symbols';

import weights from '@/data/weights-population.json';

export type Icon = { ios: SFSymbol; android: string; web: string };

export type FactorId = 'temp-change' | 'heat' | 'cold' | 'sleep' | 'stress' | 'activity';

/**
 * When a factor counts as "present" on a day (used to flag the conditions of high-fatigue days).
 * Heat and cold are the model's own thresholds (heat: Tmax ≥ 25 °C, the meteorological "summer day"; cold: Tmin ≤ 5 °C).
 * The check-in thresholds (sleep, stress, activity; checked on the previous day's check-in) are prototype placeholders ⚠️.
 */
export const THRESHOLDS = {
  heatTMax: weights.heat_threshold_c, // °C, max temperature at or above
  coldTMin: weights.cold_threshold_c, // °C, min temperature at or below
  tempChange: 5, // °C, change of max temperature vs the day before (up or down)
  poorSleep: 4, // sleep quality at or below (0–10)
  highStress: 7, // stress at or above (0–10)
  highActivity: 8, // physical activity at or above (0–10), the day before
} as const;

/**
 * Size of the factor used to show its effect in "Desencadenants": the model's weight × this amount.
 * Weather in °C; check-in factors in "one clearly different day for you" (one standard deviation of your own answers).
 */
export const EFFECT_REFERENCE: Record<FactorId, number> = {
  'temp-change': 5,
  heat: 5,
  cold: 5,
  sleep: -1, // one night clearly worse than usual
  stress: 1,
  activity: 1,
};

export const FACTOR_INFO: Record<FactorId, { name: string; definition: string; icon: Icon; color: string }> = {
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
    icon: { ios: 'figure.run', android: 'directions_run', web: 'directions_run' },
    color: '#FF2D55',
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
};

export type ForecastReason = {
  id: FactorId | 'fatigue-today' | 'other';
  title: string;
  detail: string;
  /** Points of fatigue (0–10 scale) this input adds to (or, if negative, takes from) the person's usual level. */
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
  /** Inputs that are missing, so the forecast is less complete. */
  missing: ('temperatura' | 'registre')[];
};

/* ------------------------------------------------------------------ */
/* Screen 3 · Triggers report                                          */
/* ------------------------------------------------------------------ */

/** Conditions recorded on a day (null = not recorded). */
export type HighFatigueEpisode = {
  date: Date;
  fatigue: number;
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

export type DailyPoint = { date: Date; fatigue: number | null; tMax: number | null };

export type TriggersReport = {
  patientCode: string;
  periodStart: Date;
  periodEnd: Date;
  daysInPeriod: number;
  daysLogged: number;
  meanFatigue: number;
  threshold: number;
  /** Days the personal model has learnt from. */
  daysLearnt: number;
  factors: TriggerFactor[];
  episodes: HighFatigueEpisode[];
  daily: DailyPoint[];
};

const isNum = (v: number | null): v is number => v !== null && Number.isFinite(v);

export const PRESENT: Record<FactorId, (e: HighFatigueEpisode) => boolean> = {
  'temp-change': (e) => isNum(e.tMaxDelta) && Math.abs(e.tMaxDelta) >= THRESHOLDS.tempChange,
  heat: (e) => isNum(e.tMax) && e.tMax >= THRESHOLDS.heatTMax,
  cold: (e) => isNum(e.tMin) && e.tMin <= THRESHOLDS.coldTMin,
  sleep: (e) => isNum(e.sleepPrev) && e.sleepPrev <= THRESHOLDS.poorSleep,
  stress: (e) => isNum(e.stressPrev) && e.stressPrev >= THRESHOLDS.highStress,
  activity: (e) => isNum(e.activityPrev) && e.activityPrev >= THRESHOLDS.highActivity,
};

export function strengthOf(factor: Pick<TriggerFactor, 'effect' | 'low' | 'high'>): { label: string; color: string } {
  if (factor.low <= 0 && factor.high >= 0) return { label: 'Efecte no clar', color: '#8E8E93' };
  if (factor.effect < 0) return { label: 'Et sol ajudar', color: '#34C759' };
  if (factor.effect >= 1.5) return { label: 'Efecte fort', color: '#FF3B30' };
  if (factor.effect >= 0.8) return { label: 'Efecte moderat', color: '#FF9500' };
  return { label: 'Efecte lleu', color: '#FFCC00' };
}
