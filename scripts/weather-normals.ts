/*
 * Fills every stop's `weather` block in trips.json with measured numbers.
 *
 * A trip page cannot show a forecast: a trip is planned a year out and
 * no forecast reaches past ~14 days. What it can show is what the weather has
 * actually done at that point, on those calendar days, which is what a traveller
 * planning in advance actually wants.
 *
 *   - Upcoming trip  -> `basis: 'normal'`, the mean of the same window across
 *                       the last 20 years.
 *   - Finished trip  -> `basis: 'observed'`, what actually fell on those dates.
 *
 * Source is the Open-Meteo archive (ERA5 reanalysis): keyless, free, no account.
 * Its grid is ~25 km, which is useless in the mountains on its own - a cell centred on
 * a valley reports a viewpoint far too warm - so every stop is first resolved against a 90 m elevation model and
 * the archive is asked to downscale to that height. Results are baked into
 * trips.json here at authoring time, so these numbers need no network call and
 * show offline in the car. Only the forecast near a day is asked live
 * (`src/lib/forecast.ts`).
 *
 *   npm run weather            # refresh every stop
 *   npm run weather -- --trip <id> --dry
 *   npm run weather -- --file <another document>
 *
 * The demo's weather is made by `npm run demo:weather` (ADR-018), not here.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { familyPath } from './family';
import { baseWeather, weatherAsk, weatherPauseMs } from './weather';

const args = process.argv.slice(2);
const dryRun = args.includes('--dry');
const tripFlag = args.indexOf('--trip');
const onlyTrip = tripFlag === -1 ? undefined : args[tripFlag + 1];
const fileFlag = args.indexOf('--file');
const fileArg = fileFlag === -1 ? undefined : args[fileFlag + 1];
if (fileFlag !== -1 && (fileArg === undefined || fileArg.startsWith('--'))) {
  console.error('usage: npm run weather -- --file <trips.json>');
  process.exit(1);
}
const FILE = fileArg ? resolve(fileArg) : familyPath('archive/trips.json');
const today = new Date().toISOString().slice(0, 10);

interface Stop {
  id: string;
  from: string;
  nights: number;
  coords: [number, number];
  weather?: unknown;
  weatherNote?: unknown;
}
interface Trip {
  id: string;
  stops?: Stop[];
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const doc = JSON.parse(await readFile(FILE, 'utf8')) as { schemaVersion: number; trips: Trip[] };
for (const trip of doc.trips) {
  if (!trip.stops) continue;
  if (onlyTrip && trip.id !== onlyTrip) continue;

  for (const stop of trip.stops) {
    const ask = weatherAsk(stop, today);
    const weather = await baseWeather(ask, fetch, sleep, true);

    stop.weather = weather;
    delete stop.weatherNote;
    console.log(
      `${trip.id.padEnd(20)} ${stop.id.padEnd(16)} ${ask.from}..${ask.to} ` +
        `${String(weather.elevation).padStart(4)} m ` +
        `${String(weather.high).padStart(3)}° / ${String(weather.low).padStart(3)}° ` +
        `wet ${weather.wet.toFixed(2)} ${weather.basis}`,
    );
    await sleep(weatherPauseMs(ask.past));
  }
}
if (dryRun) {
  console.log(`\ndry run, ${FILE} untouched`);
} else {
  await writeFile(FILE, `${JSON.stringify(doc, null, 2)}\n`);
  console.log(`\nwrote ${FILE}`);
}
