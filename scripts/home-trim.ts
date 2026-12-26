/**
 * Where home is, so that route points on top of it can be found and removed.
 *
 * The coordinate is never committed. It reaches this module from
 * `home-trim.local.json` (gitignored) or from `HOME_TRIM` as
 * `lat,lng,radiusKm`, and both the trimming script and the guard test read it
 * from here. That indirection is the point: this file is
 * public, and a guard that hard-codes the address it guards would publish it.
 *
 * With neither source present the callers decide what to do - the script
 * refuses to run, the test skips - because a build server that cannot know the
 * coordinate must not therefore claim the data is clean.
 *
 * What is checked is every coordinate the atlas can ship, not just the
 * imported traces: any number pair or coordinate in text in `trips.json`, and every
 * `road-route-*.json` polyline, which a share build inlines into its document.
 * Hits are reported by where they are, never by value.
 */

import { distanceKm } from '../src/lib/geo';

export interface HomeTrim {
  coords: readonly [number, number];
  radiusKm: number;
}

/** Resolved from the working directory, not from `import.meta.url`: under
 *  vitest this module is served rather than read off disk, and `import.meta.url`
 *  is then not a `file:` URL at all - which silently turned the guard below
 *  into a test that skipped itself. Both `npm run` and vitest run from the
 *  repository root. */
const LOCAL_FILE = 'home-trim.local.json';

/** A usable home, or why not: the guard must fail on a config it cannot use,
 *  never treat it as absent and skip. */
function validHome(lat: unknown, lng: unknown, radiusKm: unknown, source: string): HomeTrim {
  const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
  if (!finite(lat) || !finite(lng) || !finite(radiusKm) || radiusKm <= 0 || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    throw new Error(`${source} is not a usable home: expected numbers lat, lng and a positive radiusKm`);
  }
  return { coords: [lat, lng], radiusKm };
}

/** The local file in this checkout, else in the main checkout when this is a
 *  git worktree of it, which never has the gitignored file itself. */
async function readLocalFile(): Promise<string | null> {
  const { readFile } = await import('node:fs/promises');
  try {
    return await readFile(LOCAL_FILE, 'utf8');
  } catch {
    // Not here; a worktree looks in the checkout its git directory belongs to.
  }
  try {
    const { execFileSync } = await import('node:child_process');
    const path = await import('node:path');
    const common = execFileSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    return await readFile(path.join(path.dirname(common), LOCAL_FILE), 'utf8');
  } catch {
    return null;
  }
}

/** The configured home, or `null` when neither source is present. A source
 *  that is present but malformed throws. */
export async function homeTrimConfig(): Promise<HomeTrim | null> {
  const fromEnv = process.env.HOME_TRIM;
  if (fromEnv !== undefined && fromEnv !== '') {
    const parts = fromEnv.split(',').map((part) => (part.trim() === '' ? NaN : Number(part)));
    if (parts.length !== 3) throw new Error('HOME_TRIM is not a usable home: expected lat,lng,radiusKm');
    return validHome(parts[0], parts[1], parts[2], 'HOME_TRIM');
  }

  const text = await readLocalFile();
  if (text === null) return null;
  const parsed = JSON.parse(text) as { coords?: unknown; radiusKm?: unknown };
  const coords: unknown[] = Array.isArray(parsed.coords) && parsed.coords.length === 2 ? parsed.coords : [];
  return validHome(coords[0], coords[1], parsed.radiusKm, LOCAL_FILE);
}

export function isNearHome(point: readonly [number, number], home: HomeTrim): boolean {
  return distanceKm(point, home.coords) <= home.radiusKm;
}

type Pair = readonly [number, number];

function isPair(value: unknown): value is Pair {
  return (
    Array.isArray(value) &&
    value.length === 2 &&
    value.every((part) => typeof part === 'number' && Number.isFinite(part))
  );
}

/** A decimal `lat,lng` inside text, as in `mapQuery` or a maps URL, or a
 *  `lat=..&lon=..` query as in a weather.gov forecast link. */
const TEXT_PAIRS = [
  /(?<![\d.])(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)/g,
  /\blat(?:itude)?=(-?\d+(?:\.\d+)?)&lo?ng?(?:itude)?=(-?\d+(?:\.\d+)?)/g,
];

/**
 * Every place in a trips document that sits on top of home, as
 * `<trip id> <path>`. Walks the raw JSON rather than the parsed schema, which
 * would strip a field it does not know yet, and treats any number pair as a
 * coordinate: something that is not one would have to land within the radius
 * of home to trip it.
 */
export function findHomeHits(document: unknown, home: HomeTrim): string[] {
  const trips = (document as { trips?: unknown } | null)?.trips;
  if (!Array.isArray(trips)) return [];
  const hits: string[] = [];

  trips.forEach((trip: unknown, index) => {
    const id = (trip as { id?: unknown } | null)?.id;
    const name = typeof id === 'string' ? id : `trips[${String(index)}]`;

    const visit = (value: unknown, path: string): void => {
      if (isPair(value)) {
        if (isNearHome(value, home)) hits.push(`${name} ${path}`);
      } else if (typeof value === 'string') {
        const near = TEXT_PAIRS.some((pattern) =>
          [...value.matchAll(pattern)].some((match) =>
            isNearHome([Number(match[1]), Number(match[2])], home),
          ),
        );
        if (near) hits.push(`${name} ${path}`);
      } else if (Array.isArray(value)) {
        value.forEach((item: unknown, i) => { visit(item, `${path}[${String(i)}]`); });
      } else if (value !== null && typeof value === 'object') {
        for (const [key, item] of Object.entries(value)) {
          if (path === '' && key === 'routeCoordinates' && Array.isArray(item)) {
            // A trace can hold hundreds of points; one line per trip reads better.
            const near = item.filter((point) => isPair(point) && isNearHome(point, home)).length;
            if (near > 0) {
              hits.push(`${name} routeCoordinates: ${String(near)} of ${String(item.length)} points`);
            }
            continue;
          }
          visit(item, path === '' ? key : `${path}.${key}`);
        }
      }
    };
    visit(trip, '');
  });
  return hits;
}

/** A polyline written by `npm run route`, not its `.days.json` spans. */
export function isRoadRouteFile(name: string): boolean {
  return /^road-route-.+\.json$/.test(name) && !name.endsWith('.days.json');
}

/** Every road polyline in `dir`, checked to be a list of number pairs so a
 *  file that is not one cannot pass as clean. */
export async function readRoadRoutes(dir: string): Promise<{ file: string; line: Pair[] }[]> {
  const { readdir, readFile } = await import('node:fs/promises');
  const files = (await readdir(dir)).filter(isRoadRouteFile).sort();
  return Promise.all(
    files.map(async (file) => {
      const line: unknown = JSON.parse(await readFile(`${dir}/${file}`, 'utf8'));
      if (!Array.isArray(line) || !line.every(isPair)) {
        throw new Error(`${file} is not a list of [lat, lng] pairs`);
      }
      return { file, line };
    }),
  );
}

/** One `<file>: N of M points` line when the polyline touches home. Trimming
 *  it is not an option: `.days.json` indexes into it by vertex. */
export function findRouteHits(file: string, line: readonly Pair[], home: HomeTrim): string[] {
  const near = line.filter((point) => isNearHome(point, home)).length;
  return near === 0 ? [] : [`${file}: ${String(near)} of ${String(line.length)} points`];
}
