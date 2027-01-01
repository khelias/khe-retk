/// <reference lib="webworker" />
// The installed atlas's service worker (estate ADR-041, ADR-014): every trip readable without a network
// and without an Access sign-in, and the map areas already viewed. install/plugin.ts compiles
// this file once per atlas build with the constants below filled in.
import { isTrekPicture, SAVED_HEADER, TRIPS_PATH } from '../src/data/trek/paths';
import { CACHE_PREFIX, SAVED_ATTRIBUTE, SIGN_IN_ATTRIBUTE, SIGN_IN_PARAM, TILE_ORIGIN } from '../src/lib/offline';
import { isPhotoPath, keepable, keepablePhoto, keepableTrips } from './photo-cache';
import { isBasemapFile, overCap, readSizedUrl, sizedUrl, tileKey } from './tile-cache';

declare const self: ServiceWorkerGlobalScope;
declare const __SW_VERSION__: string;
declare const __SW_PRECACHE__: readonly string[];
declare const __SW_TILE_CAP__: number;
declare const __SW_PHOTO_CAP__: number;
declare const __SW_SCHEMA__: number;

const SHELL_PREFIX = `${CACHE_PREFIX}shell-`;
const SHELL = `${SHELL_PREFIX}${__SW_VERSION__}`;
const BASEMAP = `${CACHE_PREFIX}basemap-v1`;
const TILES = `${CACHE_PREFIX}tiles-v1`;
const PHOTOS = `${CACHE_PREFIX}photos-v1`;
const READ = `${CACHE_PREFIX}read-v1`;
const PRECACHE = new Set(__SW_PRECACHE__);
const NETWORK_WAIT_MS = 3000;
/** How long an install waits for the trips before it goes on without them. */
const WARM_WAIT_MS = 20_000;

/** The network's answer, or null once it has kept a slow road waiting too long. */
async function withinWait(network: Promise<Response>): Promise<Response | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<null>((resolve) => {
    timer = setTimeout(() => { resolve(null); }, NETWORK_WAIT_MS);
  });
  try {
    return await Promise.race([network, late]);
  } finally {
    clearTimeout(timer);
  }
}

// All or nothing: a deploy deletes the old hashed files, so a file that cannot be fetched fails
// the install and the previous worker stays with its whole copy. A cache of this version that is
// already there may be the one the running worker answers from, so a failure leaves it in place.
async function precache(): Promise<void> {
  const inUse = await caches.has(SHELL);
  const cache = await caches.open(SHELL);
  try {
    await Promise.all(
      __SW_PRECACHE__.map(async (path) => {
        const mode: RequestCache = path.startsWith('/assets/') ? 'default' : 'reload';
        const response = await fetch(path, { cache: mode, credentials: 'include', redirect: 'manual' });
        if (!keepable(response)) throw new Error(`precache: ${path} answered ${String(response.status)} ${response.type}`);
        await cache.put(path, response);
      }),
    );
  } catch (error) {
    if (!inUse) await caches.delete(SHELL);
    throw error;
  }
}

// The build before this one stays: a page still open on it loads its lazy chunks from there,
// since the deploy has deleted them from the server.
async function prune(): Promise<void> {
  const others = (await caches.keys()).filter((name) => name.startsWith(SHELL_PREFIX) && name !== SHELL);
  await Promise.all(others.slice(0, -1).map((name) => caches.delete(name)));
}

// Kept only in the shape this build reads, so a newer reader cannot replace a copy this app
// opens offline with one it cannot.
async function keepTrips(response: Response): Promise<void> {
  if (!keepableTrips(response)) return;
  const { schemaVersion } = (await response.clone().json()) as { schemaVersion?: unknown };
  if (schemaVersion === __SW_SCHEMA__) await (await caches.open(READ)).put(TRIPS_PATH, response);
}

const savedTrips = () => caches.match(TRIPS_PATH, { cacheName: READ });

// A request of its own: the page giving up on a slow answer must not stop it being kept.
const askTrips = (signal?: AbortSignal) => fetch(TRIPS_PATH, { credentials: 'include', signal });

// TREK's trips as well, so an app just installed or updated has them for the road: a copy an
// older build saved may be in a shape this one cannot read. A reader that is not there, or one
// that does not answer, does not hold up the install for long.
async function warmTrips(): Promise<void> {
  const saved = await savedTrips();
  const copy = (await saved?.json().catch(() => undefined)) as { schemaVersion?: unknown } | undefined;
  if (copy?.schemaVersion !== __SW_SCHEMA__) await keepTrips(await askTrips(AbortSignal.timeout(WARM_WAIT_MS)));
}

self.addEventListener('install', (event) => {
  // The trips after the shell: a worker that fails to install must leave the copy of the one
  // that stays.
  event.waitUntil(
    precache().then(() => warmTrips().catch(() => undefined)).then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(prune().then(() => self.clients.claim()));
});

async function markedShell(saved: Response, attribute: string): Promise<Response> {
  const html = (await saved.text()).replace('<html', `<html ${attribute}`);
  return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}

const savedShell = () => caches.match('/', { cacheName: SHELL });
const signInShell = (saved: Response) => markedShell(saved, SIGN_IN_ATTRIBUTE);

/** The saved shell marked as the saved copy, so the page says so; undefined while none is saved. */
async function savedCopy(): Promise<Response | undefined> {
  const saved = await savedShell();
  return saved && (await markedShell(saved, SAVED_ATTRIBUTE));
}

// Network first, so a deploy shows at once. No answer to a navigation is ever stored: the shell
// comes from the precache alone, so a redirect or a block page cannot end up in it.
async function navigate(request: Request): Promise<Response> {
  const network = fetch(request);
  try {
    const response = await withinWait(network);
    if (response === null) return (await savedCopy()) ?? (await network);
    if (response.type === 'opaqueredirect' || response.status === 401 || response.status === 403) {
      const shell = await savedShell();
      return shell ? await signInShell(shell) : response;
    }
    return response.ok ? response : ((await savedCopy()) ?? response);
  } catch {
    return (await savedCopy()) ?? Response.error();
  }
}

// The sign-in link. Access's redirect goes through to its login page; a block or no network opens
// the saved trips again, since a window with no browser bar has no way back from an error page.
async function signIn(request: Request): Promise<Response> {
  const saved = await savedShell();
  if (!saved) return fetch(request);
  try {
    const response = await fetch(request);
    if (response.ok || response.type === 'opaqueredirect') return response;
  } catch {
    // No network: the saved trips answer below.
  }
  return signInShell(saved);
}

async function shellFile(request: Request, path: string): Promise<Response> {
  return (await caches.match(path, { cacheName: SHELL })) ?? (await caches.match(path)) ?? fetch(request);
}

// Network first with a short wait: a new style names new tiles, and a slow road still gets a map.
async function basemapFile(event: FetchEvent): Promise<Response> {
  const { request } = event;
  const cache = await caches.open(BASEMAP);
  const network = fetch(request);
  event.waitUntil(
    network
      .then((response) => (response.ok ? cache.put(request.url, response.clone()) : undefined))
      .catch(() => undefined),
  );
  try {
    const response = await withinWait(network);
    if (response?.ok) return response;
  } catch {
    // Offline: the saved copy answers below.
  }
  return (await cache.match(request.url)) ?? network;
}

/** A cache kept under `cap` bytes, oldest out, each entry stored with its size in its address
 *  so the sizes are read from `cache.keys()` without opening a response: the map's tiles and
 *  the photos viewed. */
function cappedCache(name: string, cap: number) {
  // Read once per worker, in the order saved.
  let sizes: Promise<Map<string, number>> | undefined;
  const savedSizes = (): Promise<Map<string, number>> => {
    sizes ??= caches.open(name).then(async (cache) => {
      const entries = (await cache.keys()).map((request) => readSizedUrl(request.url));
      return new Map(entries.map(({ key, bytes }) => [key, bytes]));
    }).catch((error: unknown) => {
      sizes = undefined;
      throw error;
    });
    return sizes;
  };
  // One write at a time, so the running total stays true while a view loads many together.
  let writes: Promise<void> = Promise.resolve();
  return {
    save(key: string, response: Response): Promise<void> {
      writes = writes
        .then(async () => {
          const known = await savedSizes();
          if (known.has(key)) return;
          const cache = await caches.open(name);
          const body = await response.arrayBuffer();
          const { status, statusText, headers } = response;
          await cache.put(sizedUrl(key, body.byteLength), new Response(body, { status, statusText, headers }));
          known.set(key, body.byteLength);
          for (const [oldest, bytes] of overCap(known, cap)) {
            await cache.delete(sizedUrl(oldest, bytes));
            known.delete(oldest);
          }
        })
        // A full disk costs this entry its place in the cache, not the page.
        .catch(() => undefined);
      return writes;
    },
    async saved(key: string): Promise<Response | undefined> {
      try {
        const bytes = (await savedSizes()).get(key);
        return bytes === undefined ? undefined : await caches.match(sizedUrl(key, bytes), { cacheName: name });
      } catch {
        return undefined; // Storage trouble costs the saved copy, not the page.
      }
    },
  };
}

const tiles = cappedCache(TILES, __SW_TILE_CAP__);
const photos = cappedCache(PHOTOS, __SW_PHOTO_CAP__);

async function tile(event: FetchEvent, key: string): Promise<Response> {
  const saved = await tiles.saved(key);
  if (saved) return saved;
  const response = await fetch(event.request);
  if (response.ok && response.type === 'cors') event.waitUntil(tiles.save(key, response.clone()));
  return response;
}

// A picked photo (ADR-010 point 2): network first, so a swapped pick shows at once, and kept as
// viewed, outside the precache, for the road. A 404 is the photo taken away; anything else that
// is no photo (no network, a slow road, Access's sign-in) gets the saved copy, else the drawing.
async function photo(event: FetchEvent, key: string): Promise<Response> {
  const network = fetch(event.request);
  try {
    const response = await withinWait(network);
    if (response === null) return (await photos.saved(key)) ?? (await network);
    if (keepablePhoto(response)) {
      event.waitUntil(photos.save(key, response.clone()));
      return response;
    }
    return response.status === 404 ? response : ((await photos.saved(key)) ?? response);
  } catch {
    return (await photos.saved(key)) ?? Response.error();
  }
}

// TREK's trips (ADR-019): network first, so an edit shows on the next load. No network, a
// slow road, a reader that fails and Access in the way get the saved copy, marked so the page
// says it is one; only the reader's own answer is ever stored.
async function trips(event: FetchEvent): Promise<Response> {
  const marked = async () => {
    const saved = await savedTrips();
    if (!saved) return undefined;
    const headers = new Headers(saved.headers);
    headers.set(SAVED_HEADER, '1');
    return new Response(saved.body, { headers });
  };
  const network = askTrips();
  event.waitUntil(network.then((response) => keepTrips(response.clone())).catch(() => undefined));
  try {
    const response = await withinWait(network);
    if (response === null) return (await marked()) ?? (await network);
    return keepableTrips(response) ? response : ((await marked()) ?? response);
  } catch {
    return (await marked()) ?? Response.error();
  }
}

// A picture of TREK's keeps its name for good (a random upload name, an asset id): the
// saved one answers, else it is fetched and kept.
async function trekPicture(event: FetchEvent, key: string): Promise<Response> {
  const saved = await photos.saved(key);
  if (saved) return saved;
  const response = await fetch(event.request);
  if (keepablePhoto(response)) event.waitUntil(photos.save(key, response.clone()));
  return response;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin === TILE_ORIGIN) {
    const key = tileKey(url);
    if (key !== null) event.respondWith(tile(event, key));
    else if (isBasemapFile(url)) event.respondWith(basemapFile(event));
    return;
  }
  if (url.origin !== self.location.origin) return;
  if (url.pathname === TRIPS_PATH) {
    event.respondWith(trips(event));
  } else if (isTrekPicture(url.pathname)) {
    event.respondWith(trekPicture(event, `${url.origin}${url.pathname}`));
  } else if (isPhotoPath(url.pathname)) {
    event.respondWith(photo(event, `${url.origin}${url.pathname}`));
  } else if (url.pathname.startsWith('/cdn-cgi/') || url.pathname.startsWith('/api/')) {
    return;
  } else if (request.mode === 'navigate') {
    event.respondWith(url.searchParams.has(SIGN_IN_PARAM) ? signIn(request) : navigate(request));
  } else if (PRECACHE.has(url.pathname) || url.pathname.startsWith('/assets/')) {
    event.respondWith(shellFile(request, url.pathname));
  }
});
