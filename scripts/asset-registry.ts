import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import type { Plugin } from 'vite';
import type { StoredTripsDocument } from '../src/data/types.ts';
import { DEMO_ROADS } from '../src/data/demo.ts';
import { DEMO_PHOTO_DIR } from '../src/data/demo-photos.ts';
import { photoKeyOf, photoKeys } from '../src/data/photo-keys.ts';
import { isTrekPicture, sharePicture } from '../src/data/trek/paths.ts';

/** What `@/data/assets` is aliased to where a registry is generated. */
export const ASSET_REGISTRY = 'virtual:khe-asset-registry';

interface Registry {
  photos?: Record<string, string>;
  roads?: Record<string, string>;
  days?: Record<string, string>;
  picks?: Record<string, string>;
}

const names = (dir: string): string[] => (existsSync(dir) ? readdirSync(dir).toSorted() : []);
const byKey = (dir: string, pattern: RegExp): Record<string, string> =>
  Object.fromEntries(names(dir).flatMap((name) => {
    const key = pattern.exec(name)?.[1];
    return key === undefined ? [] : [[key, resolve(dir, name)]];
  }));

/** Every file of the folders named: photos, road files and photo picks. */
function foldersRegistry(photos: string, roads: string, picks: string): Registry {
  return {
    photos: Object.fromEntries(names(photos).filter((name) => !name.startsWith('.')).map((name) => [photoKeyOf(name), resolve(photos, name)])),
    roads: byKey(resolve(roads), /^road-route-((?:(?!\.days\.json$).)+)\.json$/),
    days: byKey(resolve(roads), /^road-route-(.+)\.days\.json$/),
    picks: byKey(resolve(picks), /^(.+)\.json$/),
  };
}

export const familyRegistry = (dir: string): Registry => foldersRegistry(`${dir}/assets`, `${dir}/roads`, `${dir}/photo-picks`);
/** The tests' invented atlas (`tests/fixtures/atlas.ts`), with the demo's photos and roads. */
export const inventedRegistry = (): Registry => foldersRegistry(DEMO_PHOTO_DIR, DEMO_ROADS, 'tests/fixtures/photo-picks');

/**
 * Only what one document references: its photos out of `photosDir`, and the road files `npm run
 * route -- --file` wrote beside it for a trip that keeps a `routeKey` (a filtered document inlines
 * its own route). The module never mentions another file, so neither the files nor the trip ids
 * of the rest reach the bundle.
 */
export function documentRegistry(dataPath: string, photosDir: string | undefined): Registry {
  const document = JSON.parse(readFileSync(dataPath, 'utf8')) as StoredTripsDocument;
  const files = photosDir === undefined ? [] : names(photosDir);
  // The reader's addresses are not files: TREK's pictures and a plan share's own.
  const keys = [...photoKeys(document)].filter((key) => !isTrekPicture(key) && !sharePicture(key));
  const photos = keys.map((key): [string, string] => {
    const file = files.find((name) => photoKeyOf(name) === key);
    if (photosDir === undefined || file === undefined) throw new Error(`asset registry: no photo file for ${key}`);
    return [key, resolve(photosDir, file)];
  });
  const roads = document.trips.flatMap((trip): [string, string][] => {
    if (trip.routeKey === undefined) return [];
    const base = resolve(dirname(dataPath), `road-route-${trip.routeKey}`);
    for (const file of [`${base}.json`, `${base}.days.json`]) {
      if (!existsSync(file)) throw new Error(`asset registry: no ${file}; run npm run route -- --file ${dataPath}`);
    }
    return [[trip.routeKey, base]];
  });
  return {
    photos: Object.fromEntries(photos),
    roads: Object.fromEntries(roads.map(([key, base]) => [key, `${base}.json`])),
    days: Object.fromEntries(roads.map(([key, base]) => [key, `${base}.days.json`])),
  };
}

/** Stands in for `src/data/assets.ts`: the same exports, each file imported so Vite hashes it. */
export function assetRegistryPlugin(read: () => Registry): Plugin {
  return {
    name: 'khe-asset-registry',
    enforce: 'pre',
    resolveId: (id) => (id === ASSET_REGISTRY ? `\0${ASSET_REGISTRY}` : undefined),
    load(id) {
      if (id !== `\0${ASSET_REGISTRY}`) return undefined;
      const { photos = {}, roads = {}, days = {}, picks = {} } = read();
      const imports: string[] = [];
      const table = (name: string, files: Record<string, string>) => {
        const rows = Object.entries(files).map(([key, path], index) => {
          imports.push(`import ${name}${String(index)} from ${JSON.stringify(path)};`);
          return `${JSON.stringify(key)}: ${name}${String(index)}`;
        });
        return `export const ${name} = { ${rows.join(', ')} };`;
      };
      const tables = [table('photoUrls', photos), table('routePolylines', roads), table('routeDays', days), table('photoPicks', picks)];
      return [...imports, ...tables].join('\n');
    },
  };
}
