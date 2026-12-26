/*
 * The road of each day's drive, shared by `npm run route`, which writes it beside trips.json,
 * and the reader (ADR-019), which keeps it beside its trips. See `road-route.ts`.
 */
import type { Coords, Trip } from '../src/data/types';
import { distanceKm } from '../src/lib/geo';
import { dayStops } from '../src/lib/trip-map';
import type { Get } from './weather';

const OSRM = 'https://router.project-osrm.org/route/v1/driving';
/** About 25 m: invisible at any zoom the day map uses, a third of the vertices. */
const TOLERANCE = 0.00025;
/** How far apart two days' drives may end and start and still be one road. */
const JOIN_KM = 1;
/** The pause between two asks of the free router. */
export const ROAD_PAUSE_MS = 1200;

/** Great-circle km along the stops in order. */
export function straightKm(stops: readonly Coords[]): number {
  let km = 0;
  for (let i = 1; i < stops.length; i += 1) {
    const a = stops[i - 1];
    const b = stops[i];
    if (!a || !b) continue;
    const rad = Math.PI / 180;
    const dLat = (b[0] - a[0]) * rad;
    const dLng = (b[1] - a[1]) * rad;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(dLng / 2) ** 2;
    km += 2 * 6371 * Math.asin(Math.sqrt(h));
  }
  return km;
}

export function isDetour(roadKm: number, straight: number): boolean {
  return roadKm - straight > Math.max(150, 2 * straight);
}

/** Douglas-Peucker on lat/lng, which is plenty at road-trip scale. */
function simplify(points: readonly Coords[], tolerance: number): Coords[] {
  if (points.length < 3) return [...points];
  const keep = new Array<boolean>(points.length).fill(false);
  keep[0] = true;
  keep[points.length - 1] = true;
  const stack: [number, number][] = [[0, points.length - 1]];
  while (stack.length > 0) {
    const [first, last] = stack.pop() ?? [0, 0];
    const a = points[first];
    const b = points[last];
    if (!a || !b) continue;
    let worst = -1;
    let worstDistance = 0;
    for (let i = first + 1; i < last; i += 1) {
      const p = points[i];
      if (!p) continue;
      const dx = b[1] - a[1];
      const dy = b[0] - a[0];
      const length = Math.hypot(dx, dy);
      // A day that ends at the bed it started from is a closed loop: measure
      // from the bed itself, or every vertex reads as on the line and the whole
      // drive collapses to its two ends.
      const distance =
        length < 1e-9
          ? Math.hypot(p[0] - a[0], p[1] - a[1])
          : Math.abs(dy * (p[1] - a[1]) - dx * (p[0] - a[0])) / length;
      if (distance > worstDistance) {
        worstDistance = distance;
        worst = i;
      }
    }
    if (worst > 0 && worstDistance > tolerance) {
      keep[worst] = true;
      stack.push([first, worst], [worst, last]);
    }
  }
  return points.filter((_, i) => keep[i]);
}

interface OsrmResponse {
  code: string;
  routes?: { distance: number; duration: number; geometry: { coordinates: [number, number][] } }[];
}

/** The stops' road. `continue_straight=false`: a car turns round where it stopped; without it the router drives on past a
 *  viewpoint to the next junction and back. */
export async function routeLeg(stops: readonly Coords[], get: Get): Promise<{ line: Coords[]; km: number; hours: number }> {
  const path = stops.map((c) => `${String(c[1])},${String(c[0])}`).join(';');
  const response = await get(`${OSRM}/${path}?overview=full&geometries=geojson&continue_straight=false`, {
    headers: { 'User-Agent': 'khe-trips road-route (personal trip planner)' },
  });
  if (!response.ok) throw new Error(`OSRM ${String(response.status)}`, { cause: path });
  const body = (await response.json()) as OsrmResponse;
  const best = body.routes?.[0];
  if (body.code !== 'Ok' || !best) throw new Error(`OSRM ${body.code}`, { cause: path });
  const line = best.geometry.coordinates.map(([lng, lat]): Coords => [
    Math.round(lat * 1e5) / 1e5,
    Math.round(lng * 1e5) / 1e5,
  ]);
  return { line: simplify(line, TOLERANCE), km: best.distance / 1000, hours: best.duration / 3600 };
}

export interface DayDrive {
  date: string;
  coords: Coords[];
}

/** The days that have a drive, in order, each with the places it goes through. */
export function dayDrives(trip: Trip): DayDrive[] {
  return (trip.itinerary ?? []).flatMap((day, index) => {
    const stops = dayStops(trip, day, index);
    if (!stops || !day.date) return [];
    return [{ date: day.date, coords: [stops.origin.coords, ...stops.waypoints.map((stop) => stop.coords), stops.destination.coords] }];
  });
}

export interface Road {
  line: Coords[];
  spans: Record<string, [number, number]>;
}

/** The days' roads as one line, with where each day sits in it. */
export function joinDrives(drives: readonly { date: string; line: readonly Coords[] }[]): Road {
  const line: Coords[] = [];
  const spans: Record<string, [number, number]> = {};
  for (const drive of drives) {
    // Days meet at a bed: drop the shared vertex so the line does not stutter.
    // A day that starts elsewhere keeps it, so its stretch holds no flight.
    const end = line.at(-1);
    const first = drive.line[0];
    const meets = end !== undefined && first !== undefined && distanceKm(end, first) <= JOIN_KM;
    const start = meets ? line.length - 1 : line.length;
    line.push(...(meets ? drive.line.slice(1) : drive.line));
    spans[drive.date] = [start, line.length - 1];
  }
  return { line, spans };
}
