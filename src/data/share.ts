import { isCollabId } from './collab';
import { eateryIds, isTripOver, localIsoDate, recapEvents } from '../lib/trip-helpers';
import type { DayEvent, JournalEntry, RouteCoordinates, StoredDayCard, StoredStayCard, StoredStop, StoredTrip, TripResource } from './types';

/**
 * The share filter: what a trip's share link carries.
 *
 * Without `share.plan` that is the trip with its planning layer removed
 * (`toSharedTrip`), which the rest of this comment is about. With it, the link
 * is the whole plan (`toPlanTrip`, ADR-017).
 *
 * A shared page is the memory look-back (Mälestus, ADR-015), and the look-back
 * reads only what this filter keeps: `tripMemory` in `src/retk/memory.ts`, which
 * `tests/memory.test.ts` holds to the same answer from a shared trip as from the
 * whole trip without its money. The filter removes rather than hides: a shared
 * build must not contain the planning layer at all, because the people holding
 * the link can open devtools like anyone else. When the look-back starts to
 * read a field, that test fails until the field is let through here or the
 * look-back leaves it to the atlas.
 *
 * Every function here is an allowlist - it names the fields that survive rather
 * than the fields that go. A field added to the types then has to be let
 * through deliberately; the failure mode is something missing from a shared
 * page, which is visible, rather than something private shipped by default,
 * which is not. Keys left `undefined` disappear when the document is
 * serialised, so the output stays clean JSON.
 */

/* -------------------------------------------------------------------------- */
/*  Key classification                                                         */
/* -------------------------------------------------------------------------- */

/** Carried into a shared trip verbatim. */
const sharedKeys = [
  'id', 'status', 'coords', 'title', 'shortTitle', 'color', 'subtitle', 'region', 'season',
  'startDate', 'nights', 'travelers', 'heroImageKey',
  'heroArt', 'summary', 'transportChip', 'route', 'mapPlaces',
  'routeKey', 'routeCoordinates', 'routeDaySpans', 'stats',
] as const;

/** Dropped outright: the planning layer, plus the publishing metadata itself.
 *  `meals` is where we were thinking of eating, which is a plan and not a
 *  record - and an alternative nobody took is the definition of planning.
 *  `money` is what the trip cost and what is still owed: never a record to
 *  publish. */
type PlanningKey = 'budget' | 'budgetNote' | 'notes' | 'checklist' | 'meals' | 'money' | 'party' | 'share';

/** Carried, but rewritten field by field below. */
type RewrittenKey = 'itinerary' | 'stays' | 'stops' | 'resources' | 'journal';

type AssertExtends<T extends U, U> = T;

/** Every stored field is classified. Adding one to `StoredTrip` fails the build
 *  until someone decides whether a shared trip carries it - which is the whole
 *  guard: a field nobody classified must never reach a shared build by default. */
export type _EveryStoredFieldIsClassified = AssertExtends<
  keyof StoredTrip,
  (typeof sharedKeys)[number] | PlanningKey | RewrittenKey
>;

/* -------------------------------------------------------------------------- */
/*  The filter                                                                 */
/* -------------------------------------------------------------------------- */

/** Kinds that survive on a step: an official page is where the thing *is*, a
 *  record. A ticket URL and a maps query are pure planning and go stale. */
const recordKinds: ReadonlySet<TripResource['kind']> = new Set(['official', 'info']);

/** The key list is the implementation, not a comment beside one. The cast is
 *  what the classification guards pay for: every key written here came from
 *  `sharedKeys` or `planKeys`, and both are checked against `StoredTrip`. */
function pick(trip: StoredTrip, keys: readonly (keyof StoredTrip)[]): StoredTrip {
  const out: Partial<Record<keyof StoredTrip, unknown>> = {};
  for (const key of keys) {
    if (trip[key] !== undefined) out[key] = trip[key];
  }
  return out as StoredTrip;
}

/** A step keeps its id, its time (and end), its label and its links. `sub` is the planning detail
 *  behind it ("allow 2.5-3.5 hours, more if you leave later"). */
function sharedEvent(event: DayEvent, kept: ReadonlySet<string>): DayEvent {
  // A step may name a link that did not survive the filter, and the schema
  // rejects a resourceId with no resource behind it. Prune rather than dangle.
  const ids = event.resourceIds?.filter((id) => kept.has(id));
  return {
    // Random, not planning data: the page keys the step by it.
    id: event.id,
    time: event.time,
    end: event.end,
    night: event.night,
    label: event.label,
    strong: event.strong,
    kind: event.kind,
    highlight: event.highlight,
    resourceIds: ids && ids.length > 0 ? ids : undefined,
    // Where a step happened, and how it was reached, is the record of the
    // trip, the same as its label.
    place: event.place,
  };
}

/** A day without its photo, like a base: the look-back ships no stock photo. */
function sharedDay(day: StoredDayCard, kept: ReadonlySet<string>): StoredDayCard {
  const events = recapEvents(day);
  return {
    id: day.id,
    date: day.date,
    dow: day.dow,
    dnum: day.dnum,
    mon: day.mon,
    ferry: day.ferry,
    emblem: day.emblem,
    title: day.title,
    subtitle: day.subtitle,
    events: events.map((event) => sharedEvent(event, kept)),
    stopId: day.stopId,
    load: day.load,
    weatherStopId: day.weatherStopId,
  };
}

/** A base without its photo: the look-back ships no stock photo of a base or a
 *  stay (`heroImageKey` stays, for the page's `og:image` alone). */
function withoutPhoto(stop: StoredStop): Omit<StoredStop, 'photoKey'> {
  const { photoKey, ...rest } = stop;
  void photoKey;
  return rest;
}

/** The register keeps the stay, its dates and its check-in times. The price,
 *  the cancellation deadline, the one alert and the detail rows are what you
 *  needed while booking. */
function sharedStay(stay: StoredStayCard): StoredStayCard {
  return {
    id: stay.id,
    name: stay.name,
    url: stay.url,
    meta: stay.meta,
    nights: stay.nights,
    checkIn: stay.checkIn,
    checkOut: stay.checkOut,
    kv: [],
    mapQuery: stay.mapQuery,
    coords: stay.coords,
    emblem: stay.emblem,
    days: stay.days,
  };
}

/** A surviving step link renders as its verb, plus the price at the gate.
 *  Deadlines, cost bands, the kids flag and the day binding are all planning. */
function sharedResource(resource: TripResource): TripResource {
  return {
    id: resource.id,
    kind: resource.kind,
    label: resource.label,
    url: resource.url,
    mapQuery: resource.mapQuery,
    price: resource.price,
  };
}

function withoutPhotos(entry: JournalEntry): JournalEntry {
  const { photos, ...rest } = entry;
  void photos;
  return rest;
}

/** The journal is the family's own words: on a link only where `share.journal`
 *  opts the trip in, plan or look-back, and never its photos, whose addresses name Immich
 *  assets behind the atlas's reader. */
function withJournal(shared: StoredTrip, trip: StoredTrip): StoredTrip {
  if (trip.share?.journal && trip.journal) {
    shared.journal = trip.journal.map(withoutPhotos).filter((entry) => entry.title || entry.story);
  }
  return shared;
}

/** One trip, with everything a shared build must not carry removed. */
export function toSharedTrip(trip: StoredTrip): StoredTrip {
  const shared = pick(trip, sharedKeys);

  // Which steps survive decides which links survive, so the days are walked
  // once to collect the references and once to write the pruned result.
  // A step that stops for a meal names the eatery, and where we meant to eat is
  // the meal register's, which a shared trip drops whole.
  const eateries = eateryIds(trip.meals);
  const surviving = new Set<string>();
  trip.itinerary?.forEach((day) => {
    recapEvents(day).forEach((event) => {
      event.resourceIds?.forEach((id) => {
        if (!eateries.has(id)) surviving.add(id);
      });
    });
  });

  // Only what a surviving step still points at: the trip-wide hub is gone, and
  // so is the day-wide `TripResource.days` binding that recap also drops.
  const resources = (trip.resources ?? [])
    .filter((resource) => recordKinds.has(resource.kind) && surviving.has(resource.id))
    .map(sharedResource);
  const kept = new Set(resources.map((resource) => resource.id));

  if (trip.itinerary) shared.itinerary = trip.itinerary.map((day) => sharedDay(day, kept));
  if (trip.stays) shared.stays = trip.stays.map(sharedStay);
  if (trip.stops) shared.stops = trip.stops.map(withoutPhoto);
  if (resources.length > 0) shared.resources = resources;
  return withJournal(shared, trip);
}

/* -------------------------------------------------------------------------- */
/*  The whole plan                                                             */
/* -------------------------------------------------------------------------- */

/** Carried into a plan share: every stored field but the publishing metadata and
 *  the journal, which `withJournal` decides. */
const planKeys = [
  ...sharedKeys,
  'itinerary', 'stays', 'stops', 'resources',
  'budget', 'budgetNote', 'notes', 'checklist', 'meals', 'money', 'party',
] as const;

/** The plan share's own guard: a new field fails the build until it is listed
 *  above or withheld here by name. */
export type _EveryStoredFieldIsClassifiedForAPlan = AssertExtends<
  keyof StoredTrip,
  (typeof planKeys)[number] | 'share' | 'journal'
>;

/** One trip as its plan (ADR-017): money, notes, meals, every step and the
 *  stock photos. Picked photos are not trip fields: `scripts/share-photos.ts`. */
export function toPlanTrip(trip: StoredTrip): StoredTrip {
  const planned = pick(trip, planKeys);
  // Collab's words are the family's own: a link carries them only on the operator's word.
  if (!trip.share?.collab) {
    const own = <T extends { id: string }>(rows: readonly T[] | undefined) => {
      const kept = rows?.filter((row) => !isCollabId(row.id));
      return kept && kept.length > 0 ? kept : undefined;
    };
    planned.notes = own(planned.notes);
    planned.resources = own(planned.resources);
  }
  return withJournal(planned, trip);
}

/** What this trip's share link carries. */
export function toShareLinkTrip(trip: StoredTrip): StoredTrip {
  return trip.share?.plan ? toPlanTrip(trip) : toSharedTrip(trip);
}

/**
 * A shared document carries its route inline rather than by `routeKey`.
 *
 * The key points into the asset registry, which in the private atlas imports
 * every polyline. A build from a filtered document gets a generated registry
 * without them (`vite.config.ts`), so the trip brings its own line. `routeFor`
 * is `readRouteFile` from `scripts/route-file.ts`, passed in so this module
 * stays free of Node APIs.
 */
export function withInlineRoute(
  trip: StoredTrip,
  routeFor: (key: string) => RouteCoordinates,
): StoredTrip {
  if (trip.routeKey === undefined) return trip;
  const inlined: StoredTrip = { ...trip, routeCoordinates: routeFor(trip.routeKey) };
  delete inlined.routeKey;
  return inlined;
}

/* -------------------------------------------------------------------------- */
/*  Eligibility                                                                */
/* -------------------------------------------------------------------------- */

/**
 * Why this trip cannot be shared, or `null` when it can.
 *
 * A trip still ahead is the case worth being strict about: sharing it also
 * announces the dates the house is empty. That needs a second, deliberate
 * opt-in (`share.allowUpcoming`) rather than following from the slug.
 */
/** Where the deploy publishes a share site (`SHARE_BASE_URL` in `deploy.yml`). */
export const SHARE_SITE_BASE = 'https://khe.ee/r/';

export function shareBlockedReason(
  trip: StoredTrip,
  today = localIsoDate(),
): string | null {
  if (!trip.share) return 'no share config';
  if (!isTripOver(trip, today) && !trip.share.allowUpcoming) {
    return 'trip is not over yet, and share.allowUpcoming is not set';
  }
  return null;
}

/** Every trip cleared for sharing, as slug plus filtered trip. */
export function shareableTrips(
  trips: readonly StoredTrip[],
  today = localIsoDate(),
): { slug: string; trip: StoredTrip }[] {
  const shareable: { slug: string; trip: StoredTrip }[] = [];
  for (const trip of trips) {
    const slug = trip.share?.slug;
    if (slug === undefined || shareBlockedReason(trip, today) !== null) continue;
    shareable.push({ slug, trip: toShareLinkTrip(trip) });
  }
  return shareable;
}
