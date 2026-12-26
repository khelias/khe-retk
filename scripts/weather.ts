/*
 * A base's measured weather from the Open-Meteo archive, shared by `npm run weather`, which
 * writes it into trips.json, and the reader (ADR-019), which keeps it beside its trips. See
 * `weather-normals.ts` for what the numbers mean.
 */
import { z } from 'zod';
import { stopWeather } from '../src/data/schema';
import type { StopWeather } from '../src/data/types';
import { isoPlusDays } from '../src/lib/trip-helpers';

const API = 'https://archive-api.open-meteo.com/v1/archive';
const ELEVATION_API = 'https://api.open-meteo.com/v1/elevation';
const NORMAL_YEARS = 20;
/** ERA5 reaches the archive about five days late: until then a stay's own dates are not
 *  all there, and a part of them would be kept as observed. */
const ARCHIVE_LAG_DAYS = 7;

/** The pause after a base: Open-Meteo meters by how much is asked for, and twenty years is
 *  worth a long one. */
export const weatherPauseMs = (past: boolean): number => (past ? 1_000 : 25_000);

export type Get = (url: string, init?: RequestInit) => Promise<Response>;
export type Sleep = (ms: number) => Promise<unknown>;

interface Daily {
  time: string[];
  temperature_2m_max: (number | null)[];
  temperature_2m_min: (number | null)[];
  precipitation_sum: (number | null)[];
}

/** True height of the coordinate itself, from a 90 m digital elevation model.
 *  Passed back to the archive so ERA5 is downscaled to where you actually
 *  stand, rather than to the average of a grid cell that holds a valley and
 *  its mountains. */
async function fetchElevation(lat: number, lon: number, get: Get): Promise<number> {
  const response = await get(`${ELEVATION_API}?latitude=${String(lat)}&longitude=${String(lon)}`);
  if (!response.ok) throw new Error(`elevation: HTTP ${String(response.status)}`, { cause: `${String(lat)},${String(lon)}` });
  const body = (await response.json()) as { elevation: number[] };
  const elevation = body.elevation[0];
  if (elevation === undefined) throw new Error('elevation: empty response', { cause: `${String(lat)},${String(lon)}` });
  return elevation;
}

/** Open-Meteo meters a free caller by how much data is asked for, not by how
 *  many requests are made, so a twenty-year pull is worth a couple of hundred
 *  ordinary calls and four of them in a row trip the per-minute ceiling. Pace
 *  by the size of the ask and back off when told to. */
async function fetchDaily(ask: WeatherAsk, elevation: number, get: Get, sleep: Sleep): Promise<Daily> {
  const { lat, lon, start, end } = ask;
  const url =
    `${API}?latitude=${String(lat)}&longitude=${String(lon)}&elevation=${String(elevation)}` +
    `&start_date=${start}&end_date=${end}` +
    `&daily=temperature_2m_max,temperature_2m_min,precipitation_sum&timezone=auto`;
  for (let attempt = 0; ; attempt += 1) {
    const response = await get(url);
    if (response.ok) {
      const body = (await response.json()) as { daily: Daily };
      return body.daily;
    }
    if (response.status !== 429 || attempt >= 4) {
      throw new Error(`${start}..${end}: HTTP ${String(response.status)}`, { cause: `${String(lat)},${String(lon)}` });
    }
    console.log('  rate limited, waiting 75s');
    await sleep(75_000);
  }
}

/** Days inside the stay's window, in any year. Month/day comparison rather than
 *  day-of-year, so a leap year does not shift the window by a day. */
function inWindow(iso: string, from: string, to: string): boolean {
  const md = iso.slice(5);
  const a = from.slice(5);
  const b = to.slice(5);
  return a <= b ? md >= a && md <= b : md >= a || md <= b;
}

export interface WeatherAsk {
  lat: number;
  lon: number;
  /** The nights slept at the base. */
  from: string;
  to: string;
  past: boolean;
  /** The years a normal is the mean of. */
  years?: string;
  start: string;
  end: string;
}

/** What to ask for a base: its own dates once they are past, else the same window over the
 *  last twenty full years. The nights slept at the base, so every day of the trip is one
 *  base's: the day a base is left belongs to the next one. */
export function weatherAsk(
  stop: { from: string; nights: number; coords: readonly [number, number] },
  today: string,
): WeatherAsk {
  const [lat, lon] = stop.coords;
  const from = stop.from;
  const to = isoPlusDays(stop.from, Math.max(stop.nights - 1, 0));
  const past = isoPlusDays(to, ARCHIVE_LAG_DAYS) < today;
  /** ERA5 lags reality by about five days; stay well clear of the edge. */
  const lastYear = Number(today.slice(0, 4)) - 1;
  const firstYear = lastYear - NORMAL_YEARS + 1;
  return {
    lat,
    lon,
    from,
    to,
    past,
    years: past ? undefined : `${String(firstYear)}-${String(lastYear)}`,
    start: past ? from : `${String(firstYear)}-01-01`,
    end: past ? to : `${String(lastYear)}-12-31`,
  };
}

/** Weather saved by the reader's generator and the demo, by the ask that made it. */
export const weatherCache = z.record(z.string(), stopWeather);
export const weatherKey = (ask: WeatherAsk): string => `${String(ask.lat)},${String(ask.lon)},${ask.start},${ask.end},${ask.from},${ask.to}`;

/** The block `Stop.weather` holds for one ask. */
export async function baseWeather(ask: WeatherAsk, get: Get, sleep: Sleep, live: boolean): Promise<StopWeather> {
  const elevation = Math.round(await fetchElevation(ask.lat, ask.lon, get));
  const daily = await fetchDaily(ask, elevation, get, sleep);
  const weather = summarise(daily, ask.from, ask.to, ask.past ? 'observed' : 'normal');
  weather.elevation = elevation;
  if (ask.years) weather.years = ask.years;
  if (live) weather.forecastUrl = forecastUrl(ask.lat, ask.lon);
  return weather;
}

function summarise(daily: Daily, from: string, to: string, basis: 'normal' | 'observed'): StopWeather {
  const highs: number[] = [];
  const lows: number[] = [];
  let wetDays = 0;
  let days = 0;
  daily.time.forEach((iso, i) => {
    if (!inWindow(iso, from, to)) return;
    const high = daily.temperature_2m_max[i];
    const low = daily.temperature_2m_min[i];
    const rain = daily.precipitation_sum[i];
    if (high === null || high === undefined || low === null || low === undefined) return;
    highs.push(high);
    lows.push(low);
    days += 1;
    if ((rain ?? 0) >= 1) wetDays += 1;
  });
  if (days === 0) throw new Error(`no usable days in ${from}..${to}`);
  const mean = (xs: number[]) => xs.reduce((sum, x) => sum + x, 0) / xs.length;
  return {
    high: Math.round(mean(highs)),
    low: Math.round(mean(lows)),
    wet: Math.round((wetDays / days) * 100) / 100,
    basis,
  };
}

/** Where to send someone who wants the actual forecast. weather.gov is the
 *  official NOAA point forecast and covers every US base; yr.no (Norwegian
 *  Met Institute) is the worldwide fallback and takes bare coordinates. */
function forecastUrl(lat: number, lon: number): string {
  const inUS = lat > 24 && lat < 50 && lon < -66 && lon > -125;
  return inUS
    ? `https://forecast.weather.gov/MapClick.php?lat=${String(lat)}&lon=${String(lon)}`
    : `https://www.yr.no/en/forecast/daily-table/${String(lat)},${String(lon)}`;
}
