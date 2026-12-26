import type { RouteCoordinates, Trip } from './types';

/**
 * Asset registry: the single place that knows about bundled files. A trip references photos and
 * road polylines by key, and Vite resolves each to a hashed URL at build time.
 *
 * `scripts/asset-registry.ts` generates a module with these exports in this one's place: from a
 * folder of trips (the family's, or the tests' invented ones) or from one document. A build with
 * neither gets this empty one.
 */
export const photoUrls: Readonly<Record<string, string>> = {};
export const routePolylines: Readonly<Record<string, RouteCoordinates>> = {};
export const routeDays: Readonly<Record<string, NonNullable<Trip['routeDaySpans']>>> = {};
/** The photo picks by trip id, unread (`photo-picks.ts` has their shape). */
export const photoPicks: Readonly<Record<string, unknown>> = {};
