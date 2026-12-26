import type { StoredTripsDocument } from './types';

/**
 * The public demo at khe.ee/trips/ is built from its own invented trips (ADR-018), held as saved
 * TREK answers in `content/demo/trek/` and mapped by the reader's own `fromTrek`, written as they
 * are: no share filter, since nothing in them is the family's. `npm run demo:data`
 * writes the mapped trips, with the road files they read, into `output/demo/`.
 */
export const DEMO_READS = 'content/demo/trek';
/** Where the road files `npm run route -- --file` wrote sit, which a trip keeping its `routeKey` loads. */
export const DEMO_ROADS = 'content/demo';

/** The road files of the trips that keep a `routeKey`, which the build copies beside the document. */
export function demoRouteFiles(document: StoredTripsDocument): string[] {
  return document.trips.flatMap((trip) =>
    trip.routeKey === undefined ? [] : [`road-route-${trip.routeKey}.json`, `road-route-${trip.routeKey}.days.json`]);
}

/** What keeps a document from being the demo's: a photo key names a file of
 *  a family's `assets/` (the demo's come only from
 *  `content/demo/photos.json`); a forecast link would show a real day's weather
 *  beside the frozen one; and a share link would lead to no site. */
export function demoDocumentProblems(document: StoredTripsDocument): string[] {
  return document.trips.flatMap((trip) => [
    ...(trip.heroImageKey === undefined ? [] : [`${trip.id}: heroImageKey`]),
    ...[...(trip.stays ?? []), ...(trip.stops ?? []), ...(trip.itinerary ?? [])]
      .filter((item) => item.photoKey !== undefined)
      .map((item) => `${trip.id}: photoKey on ${item.id}`),
    ...(trip.stops ?? [])
      .filter((stop) => stop.weather?.forecastUrl !== undefined)
      .map((stop) => `${trip.id}: forecastUrl on ${stop.id}`),
    // No share sites are built from the demo, so a share link would answer 404.
    ...(trip.share ? [`${trip.id}: share`] : []),
  ]);
}
