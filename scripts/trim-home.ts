/*
 * Removes route points that sit on top of home.
 *
 * A past trip rebuilt from a location history has a trace that begins
 * the moment the car leaves the drive and ends when it returns. Those first and
 * last points are the home address at about ten metres, which is worth more to
 * a stranger than the whole rest of the trip: combined with the dates, it says
 * which house was empty and when.
 *
 * This runs against `trips.json` itself rather than against a shared build. A
 * coordinate that has no business leaving the house has no business sitting in
 * a repository either, where someone may one day read the history.
 *
 * Only those imported traces are trimmed. Everything else that sits on home -
 * a stop, a bed, a step's `place`, a `lat,lng` in text, a road polyline from
 * `npm run route` - is reported and the run exits non-zero. Authored data is a
 * mistake to look at, not something to quietly delete, and a road polyline
 * cannot be trimmed without shifting the day spans in its `.days.json`, which
 * index into it by vertex. A polyline hit means one of its inputs is at home:
 * move that bed or step and rerun `npm run route`.
 *
 * The coordinate lives in `home-trim.local.json`, which is gitignored, or in
 * `HOME_TRIM` as `lat,lng,radiusKm`. It is deliberately in no repo.
 *
 *   npm run trim:home
 *   npm run trim:home -- --dry
 */
import { readFile, writeFile } from 'node:fs/promises';
import { familyPath } from './family';
import { findHomeHits, findRouteHits, homeTrimConfig, isNearHome, readRoadRoutes } from './home-trim';

const FILE = familyPath('archive/trips.json');
const dryRun = process.argv.slice(2).includes('--dry');

const config = await homeTrimConfig();
if (config === null) {
  console.error(
    'no home coordinate: write home-trim.local.json ({ "coords": [lat, lng], "radiusKm": 2 })\n' +
      'or set HOME_TRIM="lat,lng,radiusKm". Neither is committed.',
  );
  process.exit(1);
}

interface Doc {
  trips: {
    id: string;
    routeCoordinates?: [number, number][];
  }[];
}

const doc = JSON.parse(await readFile(FILE, 'utf8')) as Doc;
let removed = 0;

for (const trip of doc.trips) {
  const route = trip.routeCoordinates;
  if (route) {
    const kept = route.filter((point) => !isNearHome(point, config));
    if (kept.length !== route.length) {
      console.log(
        `${trip.id.padEnd(22)} ${String(route.length - kept.length)} of ${String(route.length)} route points dropped`,
      );
      removed += route.length - kept.length;
      trip.routeCoordinates = kept;
    }
  }
}

if (removed === 0) {
  console.log('no route point within the radius; trips.json untouched');
} else if (dryRun) {
  console.log(`\ndry run, ${String(removed)} point(s) left in place`);
} else {
  await writeFile(FILE, `${JSON.stringify(doc, null, 2)}\n`);
  console.log(`\nremoved ${String(removed)} point(s), wrote the archive's trips.json`);
}

// Checked on the trimmed document, so what is left is only what this script
// will not fix.
const authored = findHomeHits(doc, config);
const roads = (await readRoadRoutes(familyPath('roads'))).flatMap(({ file, line }) => findRouteHits(file, line, config));
if (authored.length > 0 || roads.length > 0) {
  for (const hit of authored) console.error(`at home: ${hit}`);
  if (authored.length > 0) console.error('  edit these in archive/trips.json by hand');
  for (const hit of roads) console.error(`at home: ${hit}`);
  if (roads.length > 0) {
    console.error('  move the bed or step it was routed from and rerun npm run route;');
    console.error('  do not trim it, its .days.json indexes into it');
  }
  process.exit(1);
}
