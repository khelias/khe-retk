// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TRIPS_PATH } from '../src/data/trek/paths';

const SCHEMA = 2;
const ORIGIN = 'https://atlas.example';
const READ = 'trips-read-v1';

/** A same-origin answer, which only a fetch can make: a made `Response` is of type `default`. */
const answer = (body: string, type: string, status = 200): Response => {
  const response = new Response(body, { status, headers: { 'content-type': type } });
  Object.defineProperty(response, 'type', { value: 'basic' });
  return response;
};
const trips = (schemaVersion: number) => answer(JSON.stringify({ schemaVersion }), 'application/json');

/** The worker's install, on caches and a network made here. */
async function install({ saved, precache = 200, stalled = false }: { saved?: number; precache?: number; stalled?: boolean }) {
  const stores = new Map<string, Map<string, Response>>();
  const store = (name: string) => {
    const found = stores.get(name) ?? new Map<string, Response>();
    stores.set(name, found);
    return found;
  };
  if (saved !== undefined) store(READ).set(TRIPS_PATH, trips(saved));
  let listener: ((event: { waitUntil: (work: Promise<unknown>) => void }) => void) | undefined;
  vi.stubGlobal('self', {
    location: { origin: ORIGIN },
    skipWaiting: () => Promise.resolve(),
    addEventListener: (type: string, added: typeof listener) => { if (type === 'install') listener = added; },
  });
  vi.stubGlobal('caches', {
    has: (name: string) => Promise.resolve(stores.has(name)),
    delete: (name: string) => Promise.resolve(stores.delete(name)),
    open: (name: string) => Promise.resolve({
      put: (key: string, response: Response) => { store(name).set(key, response); return Promise.resolve(); },
    }),
    match: (key: string, { cacheName }: { cacheName: string }) => Promise.resolve(stores.get(cacheName)?.get(key)?.clone()),
  });
  const asked: string[] = [];
  vi.stubGlobal('fetch', (path: string, init?: RequestInit) => {
    asked.push(path);
    // A reader that took the connection and says nothing: only the request's own signal ends it.
    if (path === TRIPS_PATH && stalled) {
      return new Promise<Response>((_, reject) => {
        const give = () => { reject(new Error('aborted')); };
        if (init?.signal?.aborted) give();
        else init?.signal?.addEventListener('abort', give);
      });
    }
    return Promise.resolve(path === TRIPS_PATH ? trips(SCHEMA) : answer('', 'text/html', precache));
  });
  vi.stubGlobal('__SW_VERSION__', 'aaaaaaaaaaaa');
  vi.stubGlobal('__SW_PRECACHE__', ['/index.html']);
  vi.stubGlobal('__SW_TILE_CAP__', 1);
  vi.stubGlobal('__SW_PHOTO_CAP__', 1);
  vi.stubGlobal('__SW_SCHEMA__', SCHEMA);
  await import('../install/sw');
  let work: Promise<unknown> = Promise.resolve();
  listener?.({ waitUntil: (added) => { work = added; } });
  const failed = await work.then(() => false, () => true);
  const kept = (await stores.get(READ)?.get(TRIPS_PATH)?.clone().json()) as { schemaVersion: number } | undefined;
  return { failed, asked: asked.filter((path) => path === TRIPS_PATH).length, kept: kept?.schemaVersion };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("the worker's install", () => {
  it('reads the trips for an app that has none', async () => {
    expect(await install({})).toEqual({ failed: false, asked: 1, kept: SCHEMA });
  });

  it('reads them again over a copy of an older shape, which this build cannot open', async () => {
    expect(await install({ saved: SCHEMA - 1 })).toEqual({ failed: false, asked: 1, kept: SCHEMA });
  });

  it('leaves a copy of its own shape alone', async () => {
    expect(await install({ saved: SCHEMA })).toEqual({ failed: false, asked: 0, kept: SCHEMA });
  });

  it('goes on without the trips when the reader does not answer', async () => {
    vi.spyOn(AbortSignal, 'timeout').mockReturnValue(AbortSignal.abort());
    expect(await install({ saved: SCHEMA - 1, stalled: true })).toEqual({ failed: false, asked: 1, kept: SCHEMA - 1 });
  });

  it('keeps the older copy when the update itself fails, for the worker that stays', async () => {
    expect(await install({ saved: SCHEMA - 1, precache: 500 })).toMatchObject({ failed: true, kept: SCHEMA - 1 });
  });
});
