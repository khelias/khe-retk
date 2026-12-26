import { z } from 'zod';
// Both imported by their aliased paths, not './trips-document' and './assets', so
// `vite.config.ts` can point them at a filtered document and a registry
// generated for it (see scripts/share-data.ts and scripts/demo-data.ts).
import tripsDocument from '@/data/trips-document';
import { photoUrls, routeDays, routePolylines } from '@/data/assets';
import { stayHref } from '@/lib/trip-resources';
import { fetchShared, fetchTrek, type TrekAnswer } from './reader';
import { noteTrekRead, type TrekRead } from './trek-read';
import { SCHEMA_VERSION, tripsDocumentSchema } from './schema';
import { shareBlockedReason } from './share';
import { isTrekPicture, sharePicture } from './trek/paths';
import type {
  DayCard,
  RouteCoordinates,
  StayCard,
  Stop,
  StoredDayCard,
  StoredStayCard,
  StoredStop,
  StoredTrip,
  Trip,
} from './types';

/** Resolve a photo key to its bundled URL; a picture of TREK's is already an
 *  address the reader serves. Throws on an unknown key so a bad
 *  reference fails loudly at load rather than rendering a broken image. */
function assetUrl(key: string): string {
  if (isTrekPicture(key) || sharePicture(key)) return key;
  const url = photoUrls[key];
  if (url === undefined) throw new Error(`Unknown photo key: ${key}`);
  return url;
}

/** Resolve a route key to its polyline. Throws on an unknown key. */
function routeCoords(key: string): RouteCoordinates {
  const coords = routePolylines[key];
  if (coords === undefined) throw new Error(`Unknown route key: ${key}`);
  return coords;
}

function resolveStay(stay: StoredStayCard, party: StoredTrip['party']): StayCard {
  const { photoKey, ...rest } = stay;
  const resolved: StayCard = photoKey ? { ...rest, photo: assetUrl(photoKey) } : rest;
  const href = stayHref(party, stay);
  if (href) resolved.href = href;
  return resolved;
}

function resolveStop(stop: StoredStop): Stop {
  const { photoKey, ...rest } = stop;
  return photoKey ? { ...rest, photo: assetUrl(photoKey) } : rest;
}

function resolveDay(day: StoredDayCard): DayCard {
  const { photoKey, ...rest } = day;
  return photoKey ? { ...rest, photo: assetUrl(photoKey) } : rest;
}

/** Resolve a stored trip's asset keys into render-ready URLs / polylines. */
export function resolveTrip(trip: StoredTrip): Trip {
  // `share` is publishing metadata: only its slug comes in, for the look-back's share button,
  // and only when the deploy builds that site, so the link never answers 404.
  const { heroImageKey, routeKey, itinerary, stays, stops, share, journal, ...rest } = trip;
  const resolved: Trip = { ...rest };
  if (journal) resolved.journal = journal.map((entry) => ({ ...entry, photos: entry.photos?.map(assetUrl) }));
  if (share && shareBlockedReason(trip) === null) resolved.shareSlug = share.slug;
  if (heroImageKey) resolved.heroImage = assetUrl(heroImageKey);
  if (routeKey) {
    resolved.routeCoordinates = routeCoords(routeKey);
    const spans = routeDays[routeKey];
    if (spans) resolved.routeDaySpans = spans;
  }
  if (itinerary) resolved.itinerary = itinerary.map(resolveDay);
  if (stays) resolved.stays = stays.map((stay) => resolveStay(stay, trip.party));
  if (stops) resolved.stops = stops.map(resolveStop);
  return resolved;
}

/** What the app renders. */
interface TripsData {
  trips: readonly Trip[];
  /** Set where trips on screen came from the reader. */
  trek?: TrekRead;
}


/** Validate the bundled document against the schema, then resolve asset keys.
 *  Runs once at module load; a bad edit fails loudly here instead of at render. */
function loadDocument(): TripsData {
  const result = tripsDocumentSchema.safeParse(tripsDocument);
  if (!result.success) {
    throw new Error(
      `Invalid trips document (expected schemaVersion ${SCHEMA_VERSION}):\n${z.prettifyError(result.error)}`,
    );
  }
  return { trips: result.data.trips.map(resolveTrip) };
}

const loaded: TripsData = loadDocument();

/** The bundled trips with TREK's in their places (ADR-019): a trip the reader
 *  sends replaces its twin in the bundled document (empty in the atlas, the share's own trip in a
 *  share), so ids never repeat. With no answer the page shows the bundled document: no trips in the
 *  atlas, whose shelf then says so with its offline line. A trip this build cannot resolve (an unknown
 *  photo or road key) is left out and warned of. */
export function withTrek(bundled: TripsData, answer: TrekAnswer | undefined): TripsData {
  if (!answer) return bundled;
  const fromTrek: [string, Trip][] = [];
  for (const stored of answer.document.trips) {
    try {
      fromTrek.push([stored.id, resolveTrip(stored)]);
    } catch (error) {
      console.warn(`trips: ${stored.id} from the reader is left out`, error);
    }
  }
  if (fromTrek.length === 0) return bundled;
  return {
    ...bundled,
    // A trip both have keeps its place, TREK's version in it.
    trips: [...new Map([...bundled.trips.map((trip): [string, Trip] => [trip.id, trip]), ...fromTrek]).values()],
    trek: { at: answer.document.readAt, saved: answer.saved },
  };
}

/** A plan share's trip as the reader has it now (ADR-017), in its built twin's place. One this
 *  build cannot resolve keeps the twin. */
export function withShared(bundled: TripsData, answer: TrekAnswer | undefined): TripsData {
  const live = answer?.document.trips.find((stored) => bundled.trips.some((trip) => trip.id === stored.id));
  if (!live) return bundled;
  try {
    // A share's build has no road files: the road is the one it was built with.
    const { routeKey, ...stored } = live;
    const twin = bundled.trips.find((one) => one.id === live.id);
    const trip = resolveTrip(stored);
    if (routeKey !== undefined && twin?.routeCoordinates) trip.routeCoordinates = twin.routeCoordinates;
    if (routeKey !== undefined && twin?.routeDaySpans) trip.routeDaySpans = twin.routeDaySpans;
    return { ...bundled, trips: bundled.trips.map((one) => (one.id === trip.id ? trip : one)) };
  } catch (error) {
    console.warn(`trips: ${live.id} from the reader is left out`, error);
    return bundled;
  }
}

let tripsPromise: Promise<TripsData> | null = null;

/**
 * Load all trips: the bundled document (`trips.json`, resolved through the
 * generated asset registry) and, in the atlas, TREK's from the reader. A plan share also asks
 * for its own trip, live, and a look-back share and the demo are only what they were built with; the flags are tested here, not
 * imported from `build-mode.ts`, so those builds fold the reader away.
 * Returns a stable cached promise, safe to pass to React's `use()`.
 */
export function loadTrips(): Promise<TripsData> {
  tripsPromise ??=
    import.meta.env.VITE_SHARE_BUILD === '1' && import.meta.env.VITE_SHARE_PLAN === '1'
      ? fetchShared(import.meta.env.BASE_URL).then((answer) => withShared(loaded, answer))
      : import.meta.env.VITE_SHARE_BUILD === '1' || import.meta.env.VITE_DEMO_BUILD === '1'
        ? Promise.resolve(loaded)
        : fetchTrek().then((answer) => {
            const data = withTrek(loaded, answer);
            noteTrekRead(data.trek);
            return data;
          });
  return tripsPromise;
}
