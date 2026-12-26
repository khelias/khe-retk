// Relative, not `@/`: `scripts/share-build.ts` imports this module, and the
// scripts do not resolve the app's alias.
import { dayAnchor } from '../lib/trip-resources';
import type { DayCard } from '@/data/types';

/** The retk trip page's addresses (ADR-015), in the atlas, the demo (ADR-018)
 *  and a plan share (ADR-017). A look-back share is one page and never links a
 *  view. `path` is what `routeSlug` returns: the whole path below the
 *  base. */

export type TripRouteView = 'start' | 'days' | 'day' | 'map' | 'info' | 'recap';

export interface TripRoute {
  slug: string;
  view: TripRouteView;
  /** The day of a `day` view, by `DayCard.id`. */
  dayId?: string;
}

/** A view's path segment; `start` is the trip's own path, `day` is `paev/<id>`. */
const viewSegment: Partial<Record<TripRouteView, string>> = { days: 'paevad', map: 'kaart', info: 'info', recap: 'tagasivaade' };
const segmentView = new Map(Object.entries(viewSegment).map(([view, segment]) => [segment, view as TripRouteView]));

/** The trip and the view a path names, or null for the atlas home. An
 *  unknown sub-path opens the trip's start. */
export function parseTripRoute(path: string): TripRoute | null {
  const [slug = '', view, dayId] = path.split('/');
  if (slug === '') return null;
  if (view === 'paev' && dayId) return { slug, view: 'day', dayId };
  const named = view === undefined ? undefined : segmentView.get(view);
  if (named) return { slug, view: named };
  return { slug, view: 'start' };
}

/** The path below the base for a trip's view, the inverse of `parseTripRoute`. */
export function tripPath(slug: string, view: TripRouteView = 'start', dayId?: string): string {
  if (view === 'day' && dayId) return `${slug}/paev/${dayId}`;
  const segment = viewSegment[view];
  return segment ? `${slug}/${segment}` : slug;
}

/** A plan share's own path for the trip's start: its base is the shelf. */
const PLAN_START = 'reis';

/** A plan share is one trip, so its path below the base is the view alone
 *  (`kaart`, `paev/<id>`), without the trip id; the base itself is the shelf
 *  with its one cover (null), as the atlas home is, and the trip starts at
 *  `reis`. */
export function planRoute(tripId: string, path: string): TripRoute | null {
  if (path === '') return null;
  if (path.replace(/\/$/, '') === PLAN_START) return { slug: tripId, view: 'start' };
  return parseTripRoute(`${tripId}/${path}`) ?? { slug: tripId, view: 'start' };
}

/** A `tripPath` as a plan share writes it, the inverse of `planRoute`. */
export function planPath(path: string): string {
  if (path === '') return '';
  const slash = path.indexOf('/');
  return slash === -1 ? PLAN_START : path.slice(slash + 1);
}

type RoutedTrip = { id: string; itinerary?: readonly { id: string }[] };

/** Every address of a trip's page below the base: its own, each view's and
 *  each day's. The demo writes a page at each (ADR-018), so a reload or a
 *  forwarded link on a static host is not a 404. */
export function tripViewPaths(trip: RoutedTrip): string[] {
  return [
    trip.id,
    ...Object.keys(viewSegment).map((view) => tripPath(trip.id, view as TripRouteView)),
    ...(trip.itinerary ?? []).map((day) => tripPath(trip.id, 'day', day.id)),
  ];
}

/** Every view of a plan share below its base, as `tripViewPaths` without the
 *  trip id: `share:build` writes a page at each. */
export function planViewPaths(trip: RoutedTrip): string[] {
  return tripViewPaths(trip).map(planPath);
}

/** An old `/<trip>#day-<key>` link names a day by its anchor; it lands on
 *  that day's view. */
export function dayIdFromHash(hash: string, days: readonly Pick<DayCard, 'id' | 'date'>[]): string | undefined {
  return days.find((day) => `#${dayAnchor(day as DayCard)}` === hash)?.id;
}
