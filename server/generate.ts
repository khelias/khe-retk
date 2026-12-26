/*
 * What TREK does not hold: a base's weather and each day's road (ADR-019), made as `npm run
 * weather` and `npm run route` make them, cached on disk and never waited for. A trip is
 * served with what is ready; the rest is queued, one request at a time to each service at
 * its own pace.
 */
import { join } from 'node:path';
import { z } from 'zod';
import { isNearHome, type HomeTrim } from '../scripts/home-trim';
import { dayDrives, isDetour, joinDrives, ROAD_PAUSE_MS, routeLeg, straightKm } from '../scripts/road';
import { baseWeather, weatherAsk, weatherCache, weatherKey, weatherPauseMs } from '../scripts/weather';
import { coords } from '../src/data/schema';
import type { Coords, StopWeather, StoredTrip } from '../src/data/types';
import type { ReaderDeps } from './reader';
import { readJson, writeJson } from './store';

/** How long a failed ask rests before it is tried again. */
const RETRY_MS = 60 * 60 * 1000;

/** `line: null` is a day left undrawn: its road came out far longer than the straight line. */
const roadCache = z.record(z.string(), z.object({ line: z.array(coords).nullable() }));

const roadKey = (stops: readonly Coords[]): string => stops.map((stop) => stop.join(',')).join(';');

type Options = ReaderDeps & { cacheDir: string; home: HomeTrim };

export function generator({ cacheDir, home, get, sleep, now, log }: Options) {
  const weatherFile = join(cacheDir, 'weather.json');
  const roadFile = join(cacheDir, 'roads.json');
  const weather = new Map<string, StopWeather>();
  const roads = new Map<string, { line: Coords[] | null }>();
  const resting = new Map<string, number>();

  /** The asks of one service, one at a time. */
  function lane() {
    const queue = new Map<string, () => Promise<void>>();
    let working: Promise<void> | undefined;
    async function work(): Promise<void> {
      for (const [key, job] of queue) {
        try {
          await job();
        } catch (error) {
          resting.set(key, now() + RETRY_MS);
          // The message names no place: that is the error's `cause`, not logged.
          log(`generate: ${error instanceof Error ? error.message : 'failed'}`);
        }
        queue.delete(key);
      }
      // Here and not in a callback, so nothing queued is ever left without a worker.
      working = undefined;
    }
    return {
      failed: (key: string): boolean => (resting.get(key) ?? 0) > 0,
      ask(key: string, job: () => Promise<void>): void {
        if (!queue.has(key) && (resting.get(key) ?? 0) <= now()) queue.set(key, job);
      },
      start(): void {
        if (queue.size > 0) working ??= work();
      },
      idle: (): Promise<void> | undefined => working,
    };
  }
  const meteo = lane();
  const router = lane();

  const loaded = (async () => {
    const savedWeather = weatherCache.safeParse(await readJson(weatherFile));
    const savedRoads = roadCache.safeParse(await readJson(roadFile));
    for (const [key, value] of Object.entries(savedWeather.data ?? {})) weather.set(key, value);
    for (const [key, value] of Object.entries(savedRoads.data ?? {})) roads.set(key, value);
  })();

  function baseOf(stop: NonNullable<StoredTrip['stops']>[number], today: string): StopWeather | undefined {
    const wanted = weatherAsk(stop, today);
    const key = weatherKey(wanted);
    const known = weather.get(key);
    if (known) return known;
    meteo.ask(key, async () => {
      weather.set(key, await baseWeather(wanted, get, sleep, true));
      await writeJson(weatherFile, Object.fromEntries(weather));
      await sleep(weatherPauseMs(wanted.past));
    });
    return undefined;
  }

  /** The trip's road, once every day of it has been answered or refused. */
  function roadOf(trip: StoredTrip) {
    // The stored shape has what `dayStops` reads, as in `scripts/road-route.ts`.
    const drives = dayDrives(trip);
    let waiting = false;
    for (const drive of drives) {
      const key = roadKey(drive.coords);
      if (roads.has(key)) continue;
      // A drive the router has refused is left out, and asked again after its rest.
      if (!router.failed(key)) waiting = true;
      router.ask(key, async () => {
        const leg = await routeLeg(drive.coords, get);
        roads.set(key, { line: isDetour(leg.km, straightKm(drive.coords)) ? null : leg.line });
        await writeJson(roadFile, Object.fromEntries(roads));
        await sleep(ROAD_PAUSE_MS);
      });
    }
    if (waiting) return undefined;
    const legs = drives.flatMap((drive) => {
      // Without the points near home; a day driven wholly there has no stretch.
      const line = roads.get(roadKey(drive.coords))?.line?.filter((point) => !isNearHome(point, home));
      return line && line.length > 1 ? [{ date: drive.date, line }] : [];
    });
    const road = joinDrives(legs);
    return road.line.length > 1 ? road : undefined;
  }

  return {
    loaded,
    /** The trip with the weather and road that are ready. */
    decorate(trip: StoredTrip, today: string): StoredTrip {
      const stops = trip.stops?.map((stop) => {
        const known = baseOf(stop, today);
        return known ? { ...stop, weather: known } : stop;
      });
      // A restored trip's road is a bundled trace, named by its `routeKey`.
      const road = trip.routeKey === undefined ? roadOf(trip) : undefined;
      meteo.start();
      router.start();
      return {
        ...trip,
        stops,
        ...(road ? { routeCoordinates: road.line, routeDaySpans: road.spans } : {}),
      };
    },
    /** Resolves when both queues are empty. */
    async idle(): Promise<void> {
      await Promise.all([meteo.idle(), router.idle()]);
    },
  };
}
