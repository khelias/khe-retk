/*
 * The public demo's trips as the demo build and its tests have them (ADR-018): the saved, invented
 * TREK answers of `content/demo/trek/`, mapped by the reader's own `fromTrek`, with the weather
 * saved beside them. Nothing here reaches a network or TREK: a stop with no saved weather is a
 * problem the build stops on, never a request.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { DEMO_READS } from '../src/data/demo';
import { DEMO_TODAY } from '../src/data/demo-copy';
import { SCHEMA_VERSION } from '../src/data/schema-version';
import { secretsOf } from '../src/data/trek/scrub';
import { trekReadSchema } from '../src/data/trek/read';
import type { StoredTrip, StoredTripsDocument } from '../src/data/types';
import { isNearHome, type HomeTrim } from './home-trim';
import { weatherAsk, weatherCache, weatherKey } from './weather';
import { mapReads, readOverlay } from './trek-sources';

export const DEMO_WEATHER = `${DEMO_READS}/weather.json`;
/** The old hand-written document: the check of the saved reads, no longer a source. */
export const DEMO_ARCHIVE = 'content/demo/archive/trips.json';

const json = (file: string): unknown => JSON.parse(readFileSync(file, 'utf8')) as unknown;

/** The overlay and each saved read, as the files hold them. */
export async function readDemoReads(dir = DEMO_READS): Promise<{ overlay: Awaited<ReturnType<typeof readOverlay>>; reads: { id: string; raw: unknown }[] }> {
  const overlay = await readOverlay(`${dir}/overlay.json`);
  // A read the overlay does not name would be published and checked by nothing.
  const named = new Set(overlay.trips.map((entry) => `trip-${String(entry.trek)}.json`));
  const stray = readdirSync(dir).filter((name) => /^trip-\d+\.json$/.test(name) && !named.has(name));
  if (stray.length > 0) throw new Error(`${dir}: ${stray.join(', ')} not named by the overlay`);
  return { overlay, reads: overlay.trips.map((entry) => ({ id: entry.id, raw: json(`${dir}/trip-${String(entry.trek)}.json`) })) };
}

/** The points of a saved read or of the overlay that lie within the radius of home: a place's, a stay's, an
 *  endpoint's or an entry's `lat` and `lng` (with their prefix), and a `[lat, lng]` pair. */
export function demoReadHomeHits(raw: unknown, home: HomeTrim): string[] {
  const hits: string[] = [];
  const visit = (value: unknown, path: string): void => {
    if (Array.isArray(value)) {
      const [lat, lng] = value as unknown[];
      if (value.length === 2 && typeof lat === 'number' && typeof lng === 'number') {
        if (isNearHome([lat, lng], home)) hits.push(path);
      } else value.forEach((item, i) => { visit(item, `${path}[${String(i)}]`); });
    } else if (value !== null && typeof value === 'object') {
      const object = value as Record<string, unknown>;
      for (const prefix of ['', 'place_', 'location_']) {
        const [lat, lng] = [object[`${prefix}lat`], object[`${prefix}lng`]];
        if (typeof lat === 'number' && typeof lng === 'number' && isNearHome([lat, lng], home)) hits.push(`${path}.${prefix}lat`);
      }
      for (const [key, item] of Object.entries(object)) visit(item, `${path}.${key}`);
    }
  };
  visit(raw, '');
  return hits;
}

/** The trips with the weather the saved file holds for each stop, and the stops it holds none for. */
export function withSavedWeather(trips: readonly StoredTrip[], saved: unknown): { trips: StoredTrip[]; problems: string[] } {
  const known = weatherCache.parse(saved);
  const problems: string[] = [];
  const decorated = trips.map((trip) => ({
    ...trip,
    stops: trip.stops?.map((stop) => {
      const weather = known[weatherKey(weatherAsk(stop, DEMO_TODAY))];
      if (!weather) problems.push(`${trip.id}: no saved weather for ${stop.id}`);
      return weather ? { ...stop, weather } : stop;
    }),
  }));
  return { trips: decorated, problems };
}

/** What a saved read must not hold, since the demo is public: a booking code or a member's address
 *  (what the reader scrubs from the family's trips), a picture of TREK's or Immich's, or a link to the reader. */
export function demoReadProblems(trip: string, raw: unknown): string[] {
  const read = trekReadSchema.parse(raw);
  const text = JSON.stringify(raw);
  const pictures = [
    read.trip.cover_image,
    ...read.accommodations.map((stay) => stay.place_image),
    ...read.days.flatMap((day) => day.assignments.map((assignment) => assignment.place.image_url)),
  ];
  return [
    ...(read.members ? [`${trip}: members`] : []),
    ...(secretsOf(read).some((secret) => !secret.includes('@')) ? [`${trip}: a booking code`] : []),
    ...(pictures.some(Boolean) ? [`${trip}: a picture`] : []),
    ...(/\/api\/(?:trek|trips)|immich/i.test(text) ? [`${trip}: a reader or Immich address`] : []),
    ...(/[\w.+-]+@[\w-]+\.[\w.-]+/.test(text) ? [`${trip}: an e-mail address`] : []),
  ];
}

/** The demo's document: the saved reads mapped, with their saved weather, and every problem found on the way. */
export async function loadDemoDocument(): Promise<{ document: StoredTripsDocument; problems: string[] }> {
  const { overlay, reads } = await readDemoReads();
  const mapped = mapReads(reads.map(({ raw }) => raw), overlay, DEMO_TODAY);
  const { trips, problems } = withSavedWeather(mapped, json(DEMO_WEATHER));
  return {
    document: { schemaVersion: SCHEMA_VERSION, trips },
    problems: [...problems, ...reads.flatMap(({ id, raw }) => demoReadProblems(id, raw))],
  };
}
