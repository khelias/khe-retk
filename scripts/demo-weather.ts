/*
 * Makes the weather the demo's saved reads need, once, with the network (ADR-018): for each stop of the
 * mapped trips it asks Open-Meteo what the reader's generator would, at the demo's date, and saves the
 * answers to `content/demo/trek/weather.json` in the generator's own cache format, without the live
 * forecast link, which the public demo does not carry. Run again only when a stop in the reads changes.
 * Roads are not asked for: the three trips that have a road file keep it, and the other two stay without one.
 *
 *   npm run demo:weather
 */
import { writeFile } from 'node:fs/promises';
import { DEMO_TODAY } from '../src/data/demo-copy';
import type { StopWeather } from '../src/data/types';
import { DEMO_WEATHER, readDemoReads } from './demo-reads';
import { mapReads } from './trek-sources';
import { baseWeather, weatherAsk, weatherKey, weatherPauseMs } from './weather';

const sleep = (ms: number): Promise<unknown> => new Promise((resolve) => setTimeout(resolve, ms));
const { overlay, reads } = await readDemoReads();
const saved: Record<string, StopWeather> = {};
for (const trip of mapReads(reads.map(({ raw }) => raw), overlay, DEMO_TODAY)) {
  for (const stop of trip.stops ?? []) {
    const ask = weatherAsk(stop, DEMO_TODAY);
    saved[weatherKey(ask)] = await baseWeather(ask, fetch, sleep, false);
    console.log(`${trip.id} ${stop.id}`);
    await sleep(weatherPauseMs(ask.past));
  }
}
await writeFile(DEMO_WEATHER, `${JSON.stringify(saved, null, 2)}\n`);
console.log(`saved ${String(Object.keys(saved).length)} stops to ${DEMO_WEATHER}`);
