/**
 * Route every day's drive and write the trip's road line.
 *
 *   npm run route              all trips with a routeKey and places on their steps
 *   npm run route -- --trip <id>
 *   npm run route -- --dry     report distances without writing
 *   npm run route -- --file <document>   another document; its road files are
 *                              written beside it (the demo's reads take theirs from content/demo/)
 *
 * The drive comes from `dayStops` in `src/lib/trip-map.ts` - the same stops the
 * day's Google Maps link is built from - so the line on the map is the route
 * Google Maps will be asked for, not a separate trace to keep in step. Each
 * day is routed on its own through the public OSRM server and the pieces are
 * joined in day order; `road-route-<key>.days.json` records where each day
 * sits in the line, which is what lets the map light up one day's stretch.
 * A drive that starts away from where the last one ended (a flight between
 * them) keeps that gap: its stretch starts at its own first point.
 *
 * Re-run after moving a bed or a step. The OSRM demo server is a shared, free
 * service: the script asks once per day and waits between requests.
 *
 * A day whose road distance is far beyond its straight-line distance fails the
 * run and nothing is written: OSRM takes some car ferries, and where it has
 * none it drives round the sea without saying so. Such a crossing must be
 * authored without a car leg across the water.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import type { Coords, StoredTripsDocument, Trip } from '../src/data/types';
import { familyPath } from './family';
import { dayDrives, isDetour, joinDrives, ROAD_PAUSE_MS, routeLeg, straightKm } from './road';

const args = process.argv.slice(2);
const dry = args.includes('--dry');
const onlyTrip = args.includes('--trip') ? args[args.indexOf('--trip') + 1] : undefined;
const fileArg = args.includes('--file') ? args[args.indexOf('--file') + 1] : undefined;
if (args.includes('--file') && (fileArg === undefined || fileArg.startsWith('--'))) {
  console.error('usage: npm run route -- --file <trips.json>');
  process.exit(1);
}
const FILE = fileArg ? resolve(fileArg) : familyPath('archive/trips.json');
/** The road files the app imports are in the family's `roads/`; a `--file` document has its own beside it. */
const ROAD_DIR = fileArg ? dirname(FILE) : familyPath('roads');

function sleep(ms: number): Promise<void> {
  return new Promise((done) => { setTimeout(done, ms); });
}

const document = JSON.parse(await readFile(FILE, 'utf8')) as StoredTripsDocument;
const routed: { key: string; line: Coords[]; spans: Record<string, [number, number]> }[] = [];
const detours: string[] = [];
for (const stored of document.trips) {
  if (!stored.routeKey || (onlyTrip && stored.id !== onlyTrip)) continue;
  // The stored shape is what `dayStops` reads: stays with coords and days, and
  // steps with places. Photos and route keys are not involved.
  const trip = stored as unknown as Trip;
  const days = trip.itinerary ?? [];
  if (!days.some((day) => day.events.some((event) => event.place))) continue;

  const legs: { date: string; line: Coords[] }[] = [];
  let total = 0;
  for (const { date, coords } of dayDrives(trip)) {
    const leg = await routeLeg(coords, fetch);
    await sleep(ROAD_PAUSE_MS);
    legs.push({ date, line: leg.line });
    total += leg.km;
    console.log(`${date}  ${leg.km.toFixed(0).padStart(4)} km  ${leg.hours.toFixed(1)} h  ${String(leg.line.length)} pts`);
    const straight = straightKm(coords);
    if (isDetour(leg.km, straight)) {
      detours.push(`${stored.id} ${date}: ${leg.km.toFixed(0)} km by road, ${straight.toFixed(0)} km straight`);
    }
  }
  const { line, spans } = joinDrives(legs);
  console.log(`${stored.id}: ${total.toFixed(0)} km, ${String(line.length)} vertices`);
  routed.push({ key: stored.routeKey, line, spans });
}

if (detours.length > 0) {
  console.error('Road far longer than the straight line (a sea crossing driven round?), nothing written:');
  for (const detour of detours) console.error(`  ${detour}`);
  process.exit(1);
}
if (!dry) {
  for (const { key, line, spans } of routed) {
    const base = resolve(ROAD_DIR, `road-route-${key}`);
    await writeFile(`${base}.json`, `${JSON.stringify(line)}\n`);
    await writeFile(`${base}.days.json`, `${JSON.stringify(spans, null, 2)}\n`);
  }
}
