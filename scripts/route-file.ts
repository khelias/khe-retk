import { readFileSync } from 'node:fs';
import type { RouteCoordinates } from '../src/data/types';
import { familyPath } from './family';

/** A trip's road polyline, as `npm run route` wrote it. */
export function readRouteFile(key: string): RouteCoordinates {
  const file = familyPath(`roads/road-route-${key}.json`);
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as RouteCoordinates;
  } catch {
    throw new Error(`routeKey "${key}" has no polyline at ${file}`);
  }
}
