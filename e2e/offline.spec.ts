import { readFileSync } from 'node:fs';
import { expect, test as base, type BrowserContext, type Page } from '@playwright/test';
import { CONSENT_BANNER_PATH } from '../src/lib/consent-head';
import { SIGN_IN_ATTRIBUTE, SIGN_IN_PARAM, TILE_ORIGIN } from '../src/lib/offline';
import { t } from '../src/lib/i18n';
import { hasPracticalInfo, tripPhase } from '../src/lib/trip-helpers';
import { atlasDocument } from './atlas';
import { LOGIN_TEXT, OPEN_NETWORK, TREK_TITLE, type NetworkState } from './offline-network';

// The worker registers only in an installed app, so the tests run as one unless they say otherwise.
const test = base.extend<{ installed: boolean }>({
  installed: [true, { option: true }],
  context: async ({ context, installed }, provide) => {
    if (installed) await context.addInitScript(() => { Object.defineProperty(navigator, 'standalone', { value: true }); });
    await provide(context);
  },
});

// One server plays the network for every test here, so they take turns.
test.describe.configure({ mode: 'serial' });

const HOME_HEADING = 'retk';
// Kava with its route map, cold: the worker answers every navigation with the shell.
const TRIP = '/norra-2025/paevad?lang=et';
const TRIP_HEADING = 'Norra fjordid';
/** A day of it, and a step of that day. */
const DAY = '/norra-2025/paev/d3-to-geiranger?lang=et';
const DAY_HEADING = 'Üle mägede Geirangerisse';
const DAY_STEP = 'Dalsnibba vaateplatvorm';
const PLANET = '20261115_080022_pt';
const tileUrl = (z: number | string, x: number | string, y: number | string, date = PLANET) =>
  `${TILE_ORIGIN}/planet/${date}/${String(z)}/${String(x)}/${String(y)}.pbf`;

const setNetwork = async (page: Page, state: Partial<NetworkState>) => {
  const response = await page.request.post('/__e2e', { data: state });
  expect(response.ok()).toBe(true);
};

/** The map host answers as the real one does, CORS header included; tiles weigh 1000 bytes. */
async function stubMapHost(context: BrowserContext): Promise<void> {
  await context.route(`${TILE_ORIGIN}/**`, async (route) => {
    const { pathname } = new URL(route.request().url());
    const headers = { 'access-control-allow-origin': '*' };
    if (pathname.startsWith('/styles/')) {
      await route.fulfill({
        headers,
        json: {
          version: 8,
          sources: { openmaptiles: { type: 'vector', url: `${TILE_ORIGIN}/planet` } },
          layers: [{ id: 'background', type: 'background', paint: { 'background-color': '#ffffff' } }],
        },
      });
    } else if (pathname === '/planet') {
      await route.fulfill({ headers, json: { tilejson: '3.0.0', tiles: [tileUrl('{z}', '{x}', '{y}')], minzoom: 0, maxzoom: 14 } });
    } else if (pathname.endsWith('.pbf')) {
      await route.fulfill({ headers, contentType: 'application/x-protobuf', body: Buffer.alloc(1000) });
    } else {
      await route.fulfill({ status: 404, headers });
    }
  });
}

/** The page under its worker, with every file of the build saved. */
async function openControlled(page: Page, path = '/?lang=et'): Promise<void> {
  await page.goto(path);
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  await expect(page.getByRole('heading', { level: 1, name: HOME_HEADING })).toBeVisible();
}

const cacheNames = (page: Page) => page.evaluate(() => caches.keys());
const shellCaches = async (page: Page) => (await cacheNames(page)).filter((name) => name.startsWith('trips-shell-'));
const savedTiles = (page: Page) =>
  page.evaluate(async () => {
    const cache = await caches.open('trips-tiles-v1');
    return (await cache.keys()).map((request) => new URL(request.url).pathname);
  });
const fetchTile = (page: Page, url: string) =>
  page.evaluate(async (address) => {
    const response = await fetch(address);
    return { status: response.status, bytes: (await response.arrayBuffer()).byteLength };
  }, url);

/** The view's map, not the print plan's hidden one (ARCHITECTURE.md, Print). */
const screenMap = (page: Page) => page.getByRole('main').locator('.retk-tripmap');

/** Pixels on the map's canvas in the colour of a day's road, the look's ink. */
const routePixels = (page: Page) =>
  screenMap(page).locator('canvas').evaluate((canvas: HTMLCanvasElement) => {
    const hex = getComputedStyle(canvas).getPropertyValue('--retk-ink').trim();
    const ink = [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16));
    const copy = document.createElement('canvas');
    copy.width = canvas.width;
    copy.height = canvas.height;
    const context = copy.getContext('2d');
    if (!context) return 0;
    context.drawImage(canvas, 0, 0);
    const { data } = context.getImageData(0, 0, copy.width, copy.height);
    let found = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (ink.every((value, channel) => Math.abs((data[i + channel] ?? 0) - value) < 24)) found += 1;
    }
    return found;
  });

test.beforeEach(async ({ page, context }) => {
  await stubMapHost(context);
  await setNetwork(page, OPEN_NETWORK);
  // `routePixels` reads the map's canvas back, which WebGL allows only with
  // the drawing buffer kept. Set here, so the app does not pay for it.
  await page.addInitScript(() => {
    const canvas = HTMLCanvasElement.prototype as unknown as {
      getContext: (this: HTMLCanvasElement, type: string, options?: object) => RenderingContext | null;
    };
    const original = canvas.getContext;
    canvas.getContext = function (type, options) {
      return original.call(this, type, type.startsWith('webgl') ? { ...options, preserveDrawingBuffer: true } : options);
    };
  });
});

test('the atlas loads no consent banner', () => {
  expect(readFileSync('output/e2e/atlas/index.html', 'utf8')).not.toContain(CONSENT_BANNER_PATH);
});

test('the atlas and a trip open with no network, the route on the fallback map', async ({ page, context }) => {
  await context.route(`${TILE_ORIGIN}/**`, (route) => route.abort());
  await openControlled(page);
  await setNetwork(page, { access: 'down' });
  await context.setOffline(true);

  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: HOME_HEADING })).toBeVisible();

  await page.goto(TRIP);
  await expect(page.getByRole('heading', { level: 1, name: TRIP_HEADING })).toBeVisible();
  const stage = screenMap(page);
  await stage.scrollIntoViewIfNeeded();
  await expect(stage.locator('.maplibregl-marker').first()).toBeAttached();
  await expect.poll(() => routePixels(page), { timeout: 15_000 }).toBeGreaterThan(50);

  // A day's view opens cold too.
  await page.goto(DAY);
  await expect(page.getByRole('heading', { name: DAY_HEADING })).toBeVisible();
  await expect(page.getByText(DAY_STEP).first()).toBeVisible();
});

// A picked photo (ADR-010 point 2): from the network while there is one, kept as viewed for the
// road, and the drawing in its place when the deploy has none. The worker's fetches are routed
// through the context, which sees them; the page's route would not.
test('a picked photo is kept as viewed, and the drawing stands in for a missing one', async ({ page, context }) => {
  const jpeg = readFileSync('e2e/fixtures/photo.jpg');
  await context.route('**/photos/*.jpg', (route) => route.fulfill({ body: jpeg, contentType: 'image/jpeg' }));
  await page.clock.setFixedTime(new Date('2026-12-09T12:00:00'));
  await openControlled(page);
  const hero = page.locator('.retk-memory__hero img');
  const loaded = () => hero.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0);
  await page.goto('/norra-2025?lang=et');
  await expect(hero).toHaveAttribute('alt', TRIP_HEADING);
  await expect.poll(loaded).toBe(true);
  await expect(page.locator('.retk-memory__photo').first()).toBeVisible();

  await setNetwork(page, { access: 'down' });
  await context.setOffline(true);
  await page.reload();
  await expect.poll(loaded).toBe(true);
  expect((await cacheNames(page)).includes('trips-photos-v1')).toBe(true);

  await context.setOffline(false);
  await setNetwork(page, OPEN_NETWORK);
  await context.unrouteAll();
  await context.route('**/photos/*.jpg', (route) => route.fulfill({ status: 404, body: '' }));
  await stubMapHost(context);
  await page.reload();
  await expect(hero).toHaveCount(0);
  await expect(page.locator('.retk-memory__hero .retk-cover__art svg')).toBeVisible();
});

// Every screen of the installed app, opened cold with no network and Access down. A phone's width,
// since that is the device the fallback is for and where each view is a page of its own.
const SAVED = atlasDocument();
/** No trip is under way: two are ahead, the rest are over. */
const NO_TRIP_DAY = '2026-11-20';
/** The days read cold in full, and the first and last of every other trip's. */
const FULL_TRIPS = new Set(['norra-2025', 'baltikum-2026', 'praha-2024']);

test.describe('every screen with no network', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('opens cold: the atlas, every trip\'s views and days, a step and Täna', async ({ page, context }) => {
    test.setTimeout(600_000);
    await context.route(`${TILE_ORIGIN}/**`, (route) => route.abort());
    const errors: string[] = [];
    const watch = (tab: Page) => tab.on('pageerror', (error) => { errors.push(error.message); });
    watch(page);
    await page.clock.setFixedTime(new Date(`${NO_TRIP_DAY}T12:00:00`));
    await openControlled(page);
    await setNetwork(page, { access: 'down' });
    await context.setOffline(true);

    let opened = 0;
    const open = async (tab: Page, path: string, heading: string | RegExp, level = 1) => {
      await tab.goto(path);
      await expect(tab.getByRole('heading', { level, name: heading, exact: typeof heading === 'string' }), path).toBeVisible();
      opened += 1;
    };

    const readTrip = async (tab: Page, trip: (typeof SAVED.trips)[number]) => {
      const title = t(trip.title, 'et');
      const days = trip.itinerary ?? [];
      // A trip that holds no days, stays, hub or route has only its words, in place of a heading.
      const empty = !trip.itinerary && !trip.stays && !hasPracticalInfo(trip) && !trip.routeCoordinates?.length && !trip.routeKey;
      const tripPath = `/${trip.id}`;
      const view = async (path: string, heading: string, withDays: boolean) => {
        if (empty) {
          await tab.goto(`${tripPath}${path}?lang=et`);
          await expect(tab.locator('.retk-empty'), path).toBeVisible();
          opened += 1;
        } else {
          await open(tab, `${tripPath}${path}?lang=et`, withDays ? title : heading);
        }
      };
      // A trip that is over opens on Mälestus, its look-back, whatever it holds.
      const over = tripPhase(trip, NO_TRIP_DAY) === 'past';
      if (over) {
        await open(tab, `${tripPath}?lang=et`, title);
        await expect(tab.getByRole('link', { name: 'Mälestus', exact: true })).toHaveAttribute('aria-current', 'page');
      } else await view('', 'Info', days.length > 0);
      if (days.length === 0 && !over) {
        // Without days the start opens on Info, and there is no Päevad to go to.
        await expect(tab.getByRole('link', { name: 'Info', exact: true })).toHaveAttribute('aria-current', 'page');
        await expect(tab.getByRole('link', { name: 'Päevad', exact: true })).toHaveCount(0);
      }
      await view('/paevad', 'Info', days.length > 0);
      await view('/kaart', title, true);
      await view('/info', 'Info', false);
      await open(tab, `${tripPath}/tagasivaade?lang=et`, title);
      const read = FULL_TRIPS.has(trip.id) ? days : [days[0], days.at(-1)];
      for (const day of new Set(read)) {
        if (day) await open(tab, `${tripPath}/paev/${day.id}?lang=et`, t(day.title, 'et'));
      }
    };

    await open(page, '/?lang=et', HOME_HEADING);
    // This file runs serially, one server holding the network, so the trips are read on four tabs
    // of the same installed app at once: one at a time this test took minutes.
    const tabs = [page, ...await Promise.all([1, 2, 3].map(() => context.newPage()))];
    tabs.slice(1).forEach(watch);
    const queue = [...SAVED.trips];
    await Promise.all(tabs.map(async (tab) => {
      for (let trip = queue.shift(); trip; trip = queue.shift()) await readTrip(tab, trip);
    }));

    // A step opens in its sheet, over its day.
    await open(page, DAY, DAY_HEADING);
    await page.getByRole('button', { name: new RegExp(DAY_STEP) }).first().click();
    await expect(page.getByRole('dialog').getByRole('heading', { level: 2, name: new RegExp(DAY_STEP) })).toBeVisible();

    // Täna shows only on a trip day, so the clock is set to one of lapland-2026's.
    const day = SAVED.trips.find((trip) => trip.id === 'lapland-2026')?.itinerary?.[3];
    expect(day?.date).toBeTruthy();
    await page.clock.setFixedTime(new Date(`${day?.date ?? ''}T10:00:00`));
    await page.goto('/lapland-2026?lang=et');
    await expect(page.locator('.retk-today__word')).toHaveText('Täna');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    opened += 1;

    console.log(`opened ${String(opened)} addresses offline`);
    expect(opened).toBeGreaterThanOrEqual(SAVED.trips.length * 5);
    expect(errors).toEqual([]);
  });
});

/** Counts what the page asks of `navigator.storage.persist()`, and says no, as a refusing browser does. */
const countPersistAsks = (context: BrowserContext) =>
  context.addInitScript(() => {
    const target = window as unknown as { persistAsks: number };
    target.persistAsks = 0;
    StorageManager.prototype.persist = () => {
      target.persistAsks += 1;
      return Promise.resolve(false);
    };
  });
const persistAsks = (page: Page) => page.evaluate(() => (window as unknown as { persistAsks: number }).persistAsks);

test('the installed app asks the phone to keep its copy, once its worker is ready', async ({ page, context }) => {
  await countPersistAsks(context);
  await openControlled(page);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect.poll(() => persistAsks(page)).toBe(1);
});

const OFFLINE_LINE = /^Ühenduseta · reisid seisuga \d{1,2}\. [a-zä]+ \d\d:\d\d$/;
const OFFLINE_LINE_EN = /^Offline · trips as of \d{1,2} [A-Z][a-z]{2} \d\d:\d\d$/;

test('the atlas home and Info say the trips are the saved copy, offline and not online', async ({ page, context }) => {
  await openControlled(page);
  await expect(page.locator('.offline-line')).toHaveCount(0);
  await page.goto('/norra-2025/info?lang=et');
  await expect(page.getByRole('heading', { level: 1, name: TRIP_HEADING })).toBeVisible();
  await expect(page.locator('.offline-line')).toHaveCount(0);

  // The road is down but the phone thinks it has a network: the worker's answer says it is the copy.
  await setNetwork(page, { access: 'down' });
  await page.goto('/?lang=et');
  await expect(page.locator('.offline-line')).toHaveText(OFFLINE_LINE);

  await context.setOffline(true);
  await page.goto('/norra-2025/info?lang=et');
  await expect(page.locator('.offline-line')).toHaveText(OFFLINE_LINE);
  await page.goto('/?lang=en');
  await expect(page.locator('.offline-line')).toHaveText(OFFLINE_LINE_EN);

  // Back online, a page the network answers carries no line.
  await setNetwork(page, { access: 'open' });
  await context.setOffline(false);
  await page.goto('/?lang=et');
  await expect(page.getByRole('heading', { level: 1, name: HOME_HEADING })).toBeVisible();
  await expect(page.locator('.offline-line')).toHaveCount(0);
});

// TREK's trips through the reader (ADR-019): read on a load, kept, and as of that read offline.
test("a trip read from TREK opens with no network, as of its read", async ({ page, context }) => {
  await context.route(`${TILE_ORIGIN}/**`, (route) => route.abort());
  await setNetwork(page, { reader: 'on' });
  await openControlled(page);
  const card = page.getByRole('link', { name: new RegExp(TREK_TITLE) });
  await expect(card).toBeVisible();
  await page.reload();
  await expect.poll(() => page.evaluate(async () => Boolean(await caches.match('/api/trips', { cacheName: 'trips-read-v1' })))).toBe(true);

  await setNetwork(page, { access: 'down' });
  await context.setOffline(true);
  await page.goto('/island-2031/paevad?lang=et');
  await expect(page.getByRole('heading', { level: 1, name: TREK_TITLE })).toBeVisible();
  await page.goto('/?lang=et');
  await expect(card).toBeVisible();
  await expect(page.locator('.offline-line')).toHaveText(/^Ühenduseta · reisid seisuga 16\. dets /);
});

test('a reader that fails on an online phone shows the saved read, and says so', async ({ page, context }) => {
  await context.route(`${TILE_ORIGIN}/**`, (route) => route.abort());
  await setNetwork(page, { reader: 'on' });
  await openControlled(page);
  await page.reload();
  await expect(page.locator('.offline-line')).toHaveCount(0);
  await expect.poll(() => page.evaluate(async () => Boolean(await caches.match('/api/trips', { cacheName: 'trips-read-v1' })))).toBe(true);

  await setNetwork(page, { reader: 'down' });
  await page.reload();
  await expect(page.getByRole('link', { name: new RegExp(TREK_TITLE) })).toBeVisible();
  await expect(page.locator('.offline-line')).toHaveText(/^Ühenduseta · reisid seisuga 16\. dets /);
});

test('an Access redirect of the trips call shows an empty shelf and stores nothing', async ({ page }) => {
  await setNetwork(page, { reader: 'redirect' });
  await openControlled(page);
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: HOME_HEADING })).toBeVisible();
  await expect(page.getByRole('link', { name: new RegExp(TREK_TITLE) })).toHaveCount(0);
  expect(await page.evaluate(async () => (await (await caches.open('trips-read-v1')).keys()).length)).toBe(0);
});

test('an Access redirect shows the sign-in line, not the offline line', async ({ page }) => {
  await openControlled(page);
  await setNetwork(page, { access: 'redirect' });
  await page.goto('/?lang=et');
  await expect(page.getByRole('link', { name: 'Logi sisse' })).toBeVisible();
  await expect(page.locator('.offline-line')).toHaveCount(0);
});

test('an Access redirect opens the saved trips, and the sign-in link reaches the network', async ({ page }) => {
  await openControlled(page);
  await setNetwork(page, { access: 'redirect' });

  await page.goto('/?lang=et');
  await expect(page.getByRole('heading', { level: 1, name: HOME_HEADING })).toBeVisible();
  const signIn = page.getByRole('link', { name: 'Logi sisse' });
  await expect(signIn).toBeVisible();

  await signIn.click();
  await expect(page.getByRole('heading', { name: LOGIN_TEXT })).toBeVisible();
});

test('on an address that names another host the sign-in link stays on this site', async ({ page }) => {
  await openControlled(page);
  const { origin } = new URL(page.url());
  await setNetwork(page, { access: 'redirect' });

  await page.goto(`${origin}//evil.example/?lang=et`);
  const signIn = page.getByRole('link', { name: 'Logi sisse' });
  await expect(signIn).toBeVisible();
  expect(new URL(await signIn.evaluate((link: HTMLAnchorElement) => link.href)).origin).toBe(origin);

  await setNetwork(page, { access: 'block' });
  await page.goto(`${origin}//evil.example/?${SIGN_IN_PARAM}=1&lang=et`);
  await expect(page.getByRole('link', { name: 'Logi sisse' })).toBeVisible();
});

test('an Access block opens the saved trips, and neither answer is ever stored', async ({ page }) => {
  await openControlled(page);
  await setNetwork(page, { access: 'block' });
  await page.goto(TRIP);
  await expect(page.getByRole('heading', { level: 1, name: TRIP_HEADING })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Logi sisse' })).toBeVisible();

  await setNetwork(page, { access: 'open' });
  await page.goto('/?lang=et');
  await expect(page.getByRole('link', { name: 'Logi sisse' })).toHaveCount(0);
  const shell = await page.evaluate(async () => (await caches.match('/'))?.text());
  expect(shell).toContain('id="root"');
  expect(shell).not.toContain(SIGN_IN_ATTRIBUTE);
  expect(shell).not.toContain('Forbidden');
});

test('coming back from the sign-in tidies the address', async ({ page }) => {
  await openControlled(page);
  await page.goto(`/?${SIGN_IN_PARAM}=1&lang=et`);
  await expect(page).toHaveURL(/\/\?lang=et$/);
  await expect(page.getByRole('link', { name: 'Logi sisse' })).toHaveCount(0);
});

test('a sign-in that is blocked or has no network opens the saved trips again', async ({ page }) => {
  await openControlled(page);
  for (const access of ['block', 'down'] as const) {
    await setNetwork(page, { access });
    await page.goto(`/?${SIGN_IN_PARAM}=1&lang=et`);
    await expect(page.getByRole('heading', { level: 1, name: HOME_HEADING })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Logi sisse' })).toBeVisible();
    await expect(page).toHaveURL(/\/\?lang=et$/);
  }
});

test('a map drawn without its basemap asks for it again when the network returns', async ({ page, context }) => {
  let hostUp = false;
  let stylesAsked = 0;
  await context.route(`${TILE_ORIGIN}/**`, async (route) => {
    if (!hostUp) return route.abort();
    if (new URL(route.request().url()).pathname.startsWith('/styles/')) stylesAsked += 1;
    return route.fallback();
  });
  await openControlled(page);
  await setNetwork(page, { access: 'down' });
  await context.setOffline(true);
  await page.goto(TRIP);
  await screenMap(page).scrollIntoViewIfNeeded();
  await expect.poll(() => routePixels(page), { timeout: 15_000 }).toBeGreaterThan(50);

  hostUp = true;
  await setNetwork(page, { access: 'open' });
  await context.setOffline(false);
  await expect.poll(() => stylesAsked, { timeout: 15_000 }).toBeGreaterThan(0);
});

test.describe('with no worker in between', () => {
  test.use({ serviceWorkers: 'block' });

  test('a lazy file that is gone reloads the page once', async ({ page }) => {
    let asked = 0;
    await page.setViewportSize({ width: 390, height: 844 });
    await page.route(/\/assets\/RetkMap-[^/]+\.js$/, async (route) => {
      asked += 1;
      await (asked === 1 ? route.fulfill({ status: 404 }) : route.continue());
    });
    await page.goto('/norra-2025/kaart?lang=et');
    await expect.poll(() => asked, { timeout: 15_000 }).toBe(2);
    await expect(page.getByRole('heading', { level: 1, name: TRIP_HEADING })).toBeVisible();
  });
});

test('a viewed tile answers offline, also under a newer planet date', async ({ page, context }) => {
  await openControlled(page);
  expect(await fetchTile(page, tileUrl(9, 1, 1))).toEqual({ status: 200, bytes: 1000 });
  await expect.poll(() => savedTiles(page)).toContain('/planet/9/1/1.pbf');

  await setNetwork(page, { access: 'down' });
  await context.setOffline(true);
  expect(await fetchTile(page, tileUrl(9, 1, 1, '20261130_080022_pt'))).toEqual({ status: 200, bytes: 1000 });
});

test('the tile cache keeps to its cap, the oldest going first', async ({ page }) => {
  await openControlled(page);
  for (const x of [1, 2, 3, 4, 5]) await fetchTile(page, tileUrl(10, x, 1));
  await expect.poll(async () => (await savedTiles(page)).filter((path) => path.startsWith('/planet/10/')))
    .toEqual(['/planet/10/3/1.pbf', '/planet/10/4/1.pbf', '/planet/10/5/1.pbf']);
});

test('an update replaces the worker and keeps one build back', async ({ page }) => {
  await openControlled(page);
  const [first] = await shellCaches(page);
  const version = first?.replace('trips-shell-', '') ?? '';
  expect(version).not.toBe('');
  const built = await (await page.request.get('/sw.js')).text();

  for (const next of ['aaaaaaaaaaaa', 'bbbbbbbbbbbb']) {
    await setNetwork(page, { worker: built.replaceAll(version, next) });
    await page.evaluate(async () => { await (await navigator.serviceWorker.ready).update(); });
    await expect.poll(() => shellCaches(page), { timeout: 15_000 }).toContain(`trips-shell-${next}`);
    // An update asked for while another is running is merged into it, so each waits its turn.
    await expect.poll(() => page.evaluate(async () => {
      const registration = await navigator.serviceWorker.getRegistration();
      return registration?.active?.state === 'activated' && !registration.installing && !registration.waiting;
    }), { timeout: 15_000 }).toBe(true);
  }
  expect((await shellCaches(page)).sort()).toEqual(['trips-shell-aaaaaaaaaaaa', 'trips-shell-bbbbbbbbbbbb']);
});

test('a build with the kill-switch on removes the worker and every cache', async ({ page }) => {
  await openControlled(page);
  await fetchTile(page, tileUrl(11, 1, 1));
  await expect.poll(() => savedTiles(page)).toContain('/planet/11/1/1.pbf');
  await setNetwork(page, { worker: readFileSync('output/e2e/killed/sw.js', 'utf8') });
  await page.evaluate(async () => { await (await navigator.serviceWorker.ready).update(); });

  await expect.poll(async () => {
    try {
      return await page.evaluate(async () => ({
        caches: (await caches.keys()).filter((name) => name.startsWith('trips-')),
        workers: (await navigator.serviceWorker.getRegistrations()).length,
      }));
    } catch {
      return null; // The worker reloads the page as it leaves.
    }
  }, { timeout: 15_000 }).toEqual({ caches: [], workers: 0 });
  await expect(page.getByRole('heading', { level: 1, name: HOME_HEADING })).toBeVisible();
});

test('Chromium finds nothing wrong with the manifest', async ({ page, context }) => {
  await openControlled(page);
  const session = await context.newCDPSession(page);
  const { errors } = await session.send('Page.getAppManifest');
  expect(errors).toEqual([]);
  const { installabilityErrors } = await session.send('Page.getInstallabilityErrors');
  expect(installabilityErrors.filter(({ errorId }) => errorId !== 'in-incognito')).toEqual([]);

  const manifest = (await (await page.request.get('/manifest.webmanifest')).json()) as {
    id: string;
    name: string;
    icons: { sizes: string; purpose: string }[];
  };
  expect(manifest.id).toBe('/');
  expect(manifest.name).toBe('retk');
  expect(manifest.icons.map(({ sizes, purpose }) => `${sizes} ${purpose}`)).toEqual(['192x192 any', '512x512 any', '512x512 maskable']);
});

test('installed, the atlas shows its own header', async ({ page }) => {
  await openControlled(page);
  // The shelf draws its own header (ADR-016), not the family one.
  await expect(page.locator('.site-header')).toHaveCount(0);
});

test.describe('in a browser', () => {
  test.use({ installed: false });

  test('the atlas leaves no copy of the trips', async ({ page, context }) => {
    await countPersistAsks(context);
    await page.goto('/?lang=et', { waitUntil: 'load' });
    await expect(page.getByRole('heading', { level: 1, name: HOME_HEADING })).toBeVisible();
    expect(await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length)).toBe(0);
    expect(await cacheNames(page)).toEqual([]);
    expect(await persistAsks(page)).toBe(0);
  });
});
