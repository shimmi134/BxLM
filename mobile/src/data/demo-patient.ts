/**
 * SIMULATED patient for demos ("Dades d'exemple"). Not a real person and not a real statistic.
 *
 * 120 days of check-ins and temperatures ending yesterday, generated deterministically. The simulated person is
 * heat-sensitive and sleep-sensitive by construction (the made-up rule is below), so the demo shows the real model
 * learning a personal pattern from scratch. Temperatures follow a smooth Mediterranean-like seasonal curve plus noise:
 * they are invented, not observed weather.
 */
import { addDays, dayKey, startOfDay } from '@/lib/dates';
import type { DayWeather } from '@/lib/risk-model';
import type { CheckIn } from '@/lib/store';

const DAYS = 120;

/** Made-up "true" pattern of the simulated person (fatigue points). */
const SIM = { usual: 4.2, persistence: 0.3, heatPerC: 0.25, heatFrom: 25, swingPerC: 0.1, poorSleep: 0.5, stress: 0.3 };

function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function buildDemoPatient(today: Date = new Date()): { checkIns: Record<string, CheckIn>; weatherLog: Record<string, DayWeather> } {
  const rand = seeded(20261212);
  const normal = () => {
    const u = Math.max(rand(), 1e-9);
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rand());
  };
  const clamp = (v: number) => Math.max(0, Math.min(10, Math.round(v)));

  const end = startOfDay(today);
  const checkIns: Record<string, CheckIn> = {};
  const weatherLog: Record<string, DayWeather> = {};
  let prevFatigue = SIM.usual;
  let prevSleep = 6;
  let prevStress = 4;
  let prevTMax: number | null = null;

  for (let i = DAYS; i >= 1; i--) {
    const date = addDays(end, -i);
    const doy = Math.floor((date.getTime() - new Date(date.getFullYear(), 0, 0).getTime()) / 86_400_000);
    const tMax = 21 + 9 * Math.sin((2 * Math.PI * (doy - 110)) / 365) + normal() * 2.5;
    const tMin = tMax - 7 + normal() * 1.5;
    weatherLog[dayKey(date)] = { tMax: Math.round(tMax * 10) / 10, tMin: Math.round(tMin * 10) / 10 };

    const swing = prevTMax === null ? 0 : Math.abs(tMax - prevTMax);
    const fatigue =
      SIM.usual +
      SIM.persistence * (prevFatigue - SIM.usual) +
      SIM.heatPerC * Math.max(0, tMax - SIM.heatFrom) +
      SIM.swingPerC * swing +
      SIM.poorSleep * ((6 - prevSleep) / 1.8) +
      SIM.stress * ((prevStress - 4) / 2) +
      normal() * 0.8;
    const sleep = clamp(6 + normal() * 1.8);
    const stress = clamp(4 + normal() * 2);
    const activity = clamp(5 + normal() * 2);

    // Like a real person, some days are not logged.
    if (rand() > 0.08) {
      const key = dayKey(date);
      checkIns[key] = {
        date: key,
        fatigue: clamp(fatigue),
        sleep,
        stress,
        activity,
        submittedAt: new Date(date.getFullYear(), date.getMonth(), date.getDate(), 21).toISOString(),
      };
    }
    prevFatigue = fatigue;
    prevSleep = sleep;
    prevStress = stress;
    prevTMax = tMax;
  }
  return { checkIns, weatherLog };
}
