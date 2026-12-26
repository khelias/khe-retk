/*
 * `npm run photos`: each picked photo's Immich preview into `dist/photos/`, after the
 * atlas build (ADR-010 point 2). Not precached: the install plugin listed `dist/` when
 * the build ended. Reads `IMMICH_URL` and `IMMICH_API_KEY` (a read-only key); without
 * them it fails under `CI` and skips elsewhere. It fails when Immich does not answer,
 * refuses the key or sends no JPEG, and when no photo arrives; one missing photo
 * warns and is left out, so the drawing shows in its place.
 */
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { PHOTO_ID, photoPath, photoPicksSchema, pickIds } from '../src/data/photo-picks';
import { familyPath } from './family';
import { immichPreview } from './immich';

export class PhotoFetchError extends Error {}

type Fetch = (url: string, init: RequestInit) => Promise<Response>;

interface FetchOptions {
  ids: readonly string[];
  /** Immich's address, e.g. `https://photos.example`; no trailing path. */
  base: string;
  key: string;
  /** Where `photos/<id>.jpg` goes: the build's `dist/`. */
  outDir: URL;
  fetch?: Fetch;
  warn?: (message: string) => void;
  timeoutMs?: number;
}

/** Fetches every id; resolves to the ids saved, or throws `PhotoFetchError` with why. */
export async function fetchPhotos({ ids, base, key, outDir, fetch: get = fetch, warn = console.warn, timeoutMs = 30_000 }: FetchOptions): Promise<string[]> {
  await mkdir(new URL('photos/', outDir), { recursive: true });
  const saved: string[] = [];
  for (const id of ids) {
    if (!PHOTO_ID.test(id)) throw new PhotoFetchError(`not an asset id: ${id}`);
    let response: Response;
    try {
      response = await immichPreview(base, id, key, get, timeoutMs);
    } catch (error) {
      throw new PhotoFetchError(`Immich does not answer: ${error instanceof Error ? error.message : String(error)}`);
    }
    if (response.status === 401 || response.status === 403) {
      throw new PhotoFetchError(`Immich refuses the key (HTTP ${String(response.status)})`);
    }
    // Immich answers 400 for an asset that is gone or not readable with this key.
    if (response.status === 400 || response.status === 404) {
      warn(`photo ${id} is missing in Immich (HTTP ${String(response.status)}); its drawing shows instead`);
      continue;
    }
    if (!response.ok) throw new PhotoFetchError(`Immich answers HTTP ${String(response.status)} for ${id}`);
    const type = response.headers.get('content-type') ?? '';
    if (!type.startsWith('image/jpeg')) throw new PhotoFetchError(`Immich sends ${type || 'no type'} for ${id}, not a JPEG preview`);
    await writeFile(new URL(photoPath(id), outDir), new Uint8Array(await response.arrayBuffer()));
    saved.push(id);
  }
  if (ids.length > 0 && saved.length === 0) throw new PhotoFetchError('no photo arrived from Immich');
  return saved;
}

/** The repo's own folder: run from the root, as npm runs it, and as vitest serves this
 *  module rather than reading it off disk. */
const fromRoot = (path: string): URL => pathToFileURL(`${resolve(path)}/`);

/** Every asset id in the family's `photo-picks/`. */
export async function readPickIds(dir = fromRoot(familyPath('photo-picks'))): Promise<string[]> {
  const names = (await readdir(dir)).filter((name) => name.endsWith('.json')).sort();
  const picks = await Promise.all(
    names.map(async (name) => photoPicksSchema.parse(JSON.parse(await readFile(new URL(name, dir), 'utf8')) as unknown)),
  );
  return pickIds(picks);
}

async function main() {
  const base = process.env.IMMICH_URL;
  const key = process.env.IMMICH_API_KEY;
  if (!base || !key) {
    if (process.env.CI) {
      console.error('photos: IMMICH_URL and IMMICH_API_KEY are needed in CI');
      process.exit(1);
    }
    console.log('photos: no IMMICH_URL or IMMICH_API_KEY, so no photos; the drawings show');
    return;
  }
  const ids = await readPickIds();
  try {
    const saved = await fetchPhotos({ ids, base, key, outDir: fromRoot('dist') });
    console.log(`photos: ${String(saved.length)} of ${String(ids.length)} saved into dist/photos/`);
  } catch (error) {
    if (!(error instanceof PhotoFetchError)) throw error;
    console.error(`photos: ${error.message}`);
    process.exit(1);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
