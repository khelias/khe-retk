/*
 * The live forecast near a day, asked by the page itself from Open-Meteo:
 * keyless, CC BY 4.0, free for a site without ads, so there is no server of
 * ours behind it. A stop's averages in trips.json need no network and are what
 * the page shows whenever no forecast has arrived.
 */
import { useCallback, useSyncExternalStore } from 'react';
import { z } from 'zod';
import type { Stop } from '@/data/types';

const API = 'https://api.open-meteo.com/v1/forecast';
/** A forecast older than this is asked again when it is next looked at. */
const FRESH_MS = 60 * 60 * 1000;
/** After a failed ask the service is left alone this long, unless the phone
 *  has just come back online. */
const RETRY_MS = 5 * 60 * 1000;

export interface ForecastDay {
  date: string;
  /** Whole °C. */
  high: number;
  low: number;
  /** Chance of rain, whole percent, when the service gives one. */
  rain?: number;
}

const values = z.array(z.number().nullable());
const answer = z.object({
  daily: z.object({
    time: z.array(z.string()),
    temperature_2m_max: values,
    temperature_2m_min: values,
    precipitation_probability_max: values,
  }),
});

/** The request for a base's forecast, its point rounded to about a kilometre. */
export function forecastRequest({ coords: [latitude, longitude], weather }: Pick<Stop, 'coords' | 'weather'>): string {
  const query = new URLSearchParams({
    latitude: latitude.toFixed(2),
    longitude: longitude.toFixed(2),
    daily: 'temperature_2m_max,temperature_2m_min,precipitation_probability_max',
    timezone: 'auto',
    forecast_days: '16',
  });
  if (weather?.elevation !== undefined) query.set('elevation', String(weather.elevation));
  return `${API}?${query.toString()}`;
}

/** The answer's days, leaving out any without both temperatures. */
export function parseForecast(body: unknown): readonly ForecastDay[] {
  const parsed = answer.safeParse(body);
  if (!parsed.success) return [];
  const { time, temperature_2m_max: highs, temperature_2m_min: lows, precipitation_probability_max: chances } = parsed.data.daily;
  return time.flatMap((date, i) => {
    const high = highs[i];
    const low = lows[i];
    const rain = chances[i];
    if (typeof high !== 'number' || typeof low !== 'number') return [];
    return [{ date, high: Math.round(high), low: Math.round(low), ...(typeof rain === 'number' && { rain: Math.round(rain) }) }];
  });
}

const answers = new Map<string, { at: number; days: readonly ForecastDay[] }>();
const asking = new Set<string>();
const failed = new Map<string, number>();
const listeners = new Set<() => void>();

async function ask(url: string, backOnline = false): Promise<void> {
  const last = answers.get(url);
  if (asking.has(url) || (last && Date.now() - last.at < FRESH_MS)) return;
  const failure = failed.get(url);
  if (!backOnline && failure !== undefined && Date.now() - failure < RETRY_MS) return;
  asking.add(url);
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error(String(response.status));
    answers.set(url, { at: Date.now(), days: parseForecast(await response.json()) });
    failed.delete(url);
    for (const listener of listeners) listener();
  } catch {
    // Offline, or the service is down: the page keeps the averages.
    failed.set(url, Date.now());
  } finally {
    asking.delete(url);
  }
}

/** The forecast at `url` once it has arrived; nothing without a `url`. Asked
 *  again when the page comes back into view or online, and while it stays open
 *  once the answer has aged. */
export function useForecast(url: string | undefined): readonly ForecastDay[] | undefined {
  const subscribe = useCallback(
    (listener: () => void) => {
      if (url === undefined) return () => undefined;
      const again = () => {
        if (document.visibilityState !== 'hidden') void ask(url);
      };
      const online = () => void ask(url, true);
      listeners.add(listener);
      document.addEventListener('visibilitychange', again);
      window.addEventListener('online', online);
      const timer = setInterval(again, RETRY_MS);
      again();
      return () => {
        clearInterval(timer);
        listeners.delete(listener);
        document.removeEventListener('visibilitychange', again);
        window.removeEventListener('online', online);
      };
    },
    [url],
  );
  const snapshot = () => (url === undefined ? undefined : answers.get(url)?.days);
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}
