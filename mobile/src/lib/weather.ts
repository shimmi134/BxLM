/**
 * Tomorrow's temperature for the person's location, from the Open-Meteo forecast API
 * (no key; data CC BY 4.0, attribution "Weather data by Open-Meteo.com"; docs/02-datasets.md §2.1).
 *
 * Privacy: only a coarse location leaves the phone (coordinates rounded to 2 decimals, about 1 km).
 * If location is not available, a default place (Barcelona) is used and the screen says so.
 */
import * as Location from 'expo-location';
import { useCallback, useEffect, useState } from 'react';
import { Platform } from 'react-native';

import type { TomorrowWeather } from '@/data/factors';
import { dayKey } from '@/lib/dates';

const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';
const DEFAULT_PLACE = { latitude: 41.39, longitude: 2.17, name: 'Barcelona' };

type CoarseLocation = { latitude: number; longitude: number; place: string | null; isDefault: boolean };

const round2 = (v: number) => Math.round(v * 100) / 100;

async function getCoarseLocation(): Promise<CoarseLocation> {
  const fallback: CoarseLocation = {
    latitude: DEFAULT_PLACE.latitude,
    longitude: DEFAULT_PLACE.longitude,
    place: DEFAULT_PLACE.name,
    isDefault: true,
  };
  try {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') return fallback;
    const position =
      (await Location.getLastKnownPositionAsync({ maxAge: 3 * 60 * 60 * 1000 })) ??
      (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low }));
    const latitude = round2(position.coords.latitude);
    const longitude = round2(position.coords.longitude);

    let place: string | null = null;
    if (Platform.OS !== 'web') {
      try {
        const [address] = await Location.reverseGeocodeAsync({ latitude, longitude });
        place = address?.city ?? address?.subregion ?? address?.region ?? null;
      } catch {
        place = null;
      }
    }
    return { latitude, longitude, place, isDefault: false };
  } catch {
    return fallback;
  }
}

/** Days before today that are fetched too, so the model has the temperature of days the app was not opened. */
const PAST_DAYS = 14;

/**
 * Max/min temperature for the last PAST_DAYS days, today and tomorrow at the given coordinates (local time zone of the
 * place). Past days are Open-Meteo's best estimate of what happened; today and tomorrow are forecasts.
 */
export async function fetchTemperatures(latitude: number, longitude: number) {
  const params = new URLSearchParams({
    latitude: String(latitude),
    longitude: String(longitude),
    daily: 'temperature_2m_max,temperature_2m_min',
    timezone: 'auto',
    past_days: String(PAST_DAYS),
    forecast_days: '2',
  });
  const response = await fetch(`${FORECAST_URL}?${params.toString()}`);
  if (!response.ok) throw new Error(`Open-Meteo ha respost ${response.status}`);
  const json = (await response.json()) as {
    daily?: { time: string[]; temperature_2m_max: (number | null)[]; temperature_2m_min: (number | null)[] };
  };
  const time = json.daily?.time ?? [];
  const max = json.daily?.temperature_2m_max ?? [];
  const min = json.daily?.temperature_2m_min ?? [];
  const n = time.length;
  // The last two days are today and tomorrow.
  const [iToday, iTomorrow] = [n - 2, n - 1];
  if (n < 2 || max[iToday] == null || max[iTomorrow] == null || min[iToday] == null || min[iTomorrow] == null) {
    throw new Error('Falten dades de temperatura');
  }
  const days: Record<string, { tMax: number; tMin: number }> = {};
  time.forEach((day, i) => {
    const tMax = max[i];
    const tMin = min[i];
    if (tMax != null && tMin != null) days[day] = { tMax, tMin };
  });
  return {
    tMaxToday: max[iToday] as number,
    tMinToday: min[iToday] as number,
    tMaxTomorrow: max[iTomorrow] as number,
    tMinTomorrow: min[iTomorrow] as number,
    days,
  };
}

export async function getTomorrowWeather(): Promise<TomorrowWeather> {
  const loc = await getCoarseLocation();
  const t = await fetchTemperatures(loc.latitude, loc.longitude);
  return { place: loc.place, isDefaultPlace: loc.isDefault, ...t };
}

// One fetch per day is enough: keep the result while the app is open.
let cache: { day: string; weather: TomorrowWeather } | null = null;

export type WeatherState =
  | { status: 'loading'; weather: null; error: null }
  | { status: 'ready'; weather: TomorrowWeather; error: null }
  | { status: 'error'; weather: null; error: string };

/**
 * Tomorrow's weather for `today`. `onLoaded` (optional, keep it stable) receives every day's max/min when a fetch succeeds.
 * Nothing is requested (no location permission, no network) while `enabled` is false, i.e. before the person's consent.
 */
export function useTomorrowWeather(
  today: string,
  onLoaded?: (days: TomorrowWeather['days']) => void,
  enabled = true,
): WeatherState & { reload: () => void } {
  const cached = cache && cache.day === today ? cache.weather : null;
  const [state, setState] = useState<WeatherState>(
    cached ? { status: 'ready', weather: cached, error: null } : { status: 'loading', weather: null, error: null },
  );
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    if (cache && cache.day === today && attempt === 0) return;
    let cancelled = false;
    getTomorrowWeather()
      .then((weather) => {
        cache = { day: dayKey(), weather };
        onLoaded?.(weather.days);
        if (!cancelled) setState({ status: 'ready', weather, error: null });
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setState({ status: 'error', weather: null, error: error instanceof Error ? error.message : String(error) });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [today, attempt, onLoaded, enabled]);

  const reload = useCallback(() => {
    cache = null;
    setState({ status: 'loading', weather: null, error: null });
    setAttempt((n) => n + 1);
  }, []);

  return { ...state, reload };
}
