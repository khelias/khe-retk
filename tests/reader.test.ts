// @vitest-environment node
import { execFile, spawn } from 'node:child_process';
import { mkdtemp, readFile, rm, utimes, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { findHomeHits, type HomeTrim } from '../scripts/home-trim';
import { weatherAsk } from '../scripts/weather';
import { handler } from '../server/http';
import { createReader } from '../server/reader';
import { trekDocumentSchema } from '../src/data/trek/document';
import type { TrekRead } from '../src/data/trek/read';
import { overlayJson, trip1, trip2 } from './fixtures/trek';

/** Nowhere near any fixture. */
const HOME: HomeTrim = { coords: [10, 10], radiusKm: 2 };
const START = Date.parse('2026-12-20T12:00:00Z');
const PHOTO = '1b4e28ba-2fa1-11d2-883f-0016d3cca427';

const bodyOf = (init: RequestInit | undefined): string => (typeof init?.body === 'string' ? init.body : '');

interface Asked {
  url: URL;
  init: RequestInit;
}

/** TREK, Open-Meteo, OSRM and Immich as far as the reader asks them. */
function world() {
  const asked: Asked[] = [];
  const trips = new Map<number, unknown>([[1, structuredClone(trip1)], [2, structuredClone(trip2)]]);
  const journals = new Map<number, unknown[]>();
  /** Each trip's days' own descriptions by day id, and its Collab links. */
  const descriptions = new Map<number, Record<string, string>>();
  const links = new Map<number, unknown[]>();
  const state = { down: false, hang: false, sessions: new Set<string>(), tokens: new Set<string>(), opened: 0, granted: 0, detour: '', via: '', refused: '', noJournal: false, collab: true, noDays: false, scopes: [] as string[] };
  const json = (body: unknown, headers: Record<string, string> = {}) =>
    new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json', ...headers } });

  const get = (address: string, init: RequestInit = {}): Promise<Response> => {
    const url = new URL(address);
    asked.push({ url, init });
    const headers = new Headers(init.headers);
    if (url.hostname === 'api.open-meteo.com') return Promise.resolve(json({ elevation: [12] }));
    if (url.hostname === 'archive-api.open-meteo.com') {
      const from = url.searchParams.get('start_date') ?? '';
      const time = Array.from({ length: 366 }, (_, i) => new Date(Date.parse(from) + i * 86_400_000).toISOString().slice(0, 10));
      const all = (value: number) => time.map(() => value);
      return Promise.resolve(json({ daily: { time, temperature_2m_max: all(17), temperature_2m_min: all(9), precipitation_sum: all(2) } }));
    }
    if (url.hostname === 'router.project-osrm.org') {
      const points = (url.pathname.split('/').at(-1) ?? '').split(';').map((pair) => pair.split(',').map(Number));
      if (state.via !== '') points.splice(1, 0, state.via.split(',').map(Number));
      const far = state.detour !== '' && url.pathname.includes(state.detour);
      if (state.refused !== '' && url.pathname.includes(state.refused)) return Promise.resolve(new Response('', { status: 400 }));
      return Promise.resolve(json({ code: 'Ok', routes: [{ distance: far ? 9e7 : 1000, duration: 60, geometry: { coordinates: points } }] }));
    }
    if (url.hostname === 'immich.test') return Promise.resolve(new Response('photo', { headers: { 'content-type': 'image/jpeg' } }));
    if (state.down) return Promise.reject(new Error('connect refused'));
    if (state.hang) return new Promise<Response>(() => {});
    if (url.pathname === '/oauth/token') {
      const scope = new URLSearchParams(bodyOf(init)).get('scope') ?? '';
      state.scopes.push(scope);
      // As TREK answers a client that holds no collab scope: the whole request is turned away.
      if (scope.includes('collab:read') && !state.collab) return Promise.resolve(new Response('{"error":"invalid_scope"}', { status: 400 }));
      const token = `token-${String((state.granted += 1))}`;
      state.tokens.add(token);
      return Promise.resolve(json({ access_token: token, expires_in: 3600 }));
    }
    if (url.pathname.startsWith('/uploads/')) {
      return Promise.resolve(new Response('picture', { headers: { 'content-type': 'image/jpeg' } }));
    }
    const token = (headers.get('authorization') ?? '').replace('Bearer ', '');
    if (!state.tokens.has(token)) return Promise.resolve(new Response('', { status: 401 }));
    const message = JSON.parse(bodyOf(init)) as { id?: number; method: string; params?: { name?: string; uri?: string; arguments?: { tripId?: number; journeyId?: number } } };
    if (message.method === 'initialize') {
      const session = `session-${String((state.opened += 1))}`;
      state.sessions.add(session);
      return Promise.resolve(json({ id: message.id, result: {} }, { 'mcp-session-id': session }));
    }
    if (!state.sessions.has(headers.get('mcp-session-id') ?? '')) return Promise.resolve(new Response('', { status: 404 }));
    if (message.id === undefined) return Promise.resolve(new Response(null, { status: 202 }));
    const stream = (result: unknown) =>
      Promise.resolve(new Response(`event: message\ndata: ${JSON.stringify({ jsonrpc: '2.0', id: message.id, result })}\n\n`));
    if (message.method === 'resources/read') {
      const trip = Number(/^trek:\/\/trips\/(\d+)\/days$/.exec(message.params?.uri ?? '')?.[1] ?? 0);
      const summary = trips.get(trip) as { days?: { id: number }[] } | undefined;
      if (state.noDays || !summary) return Promise.resolve(new Response('', { status: 500 }));
      const own = descriptions.get(trip) ?? {};
      const days = (summary.days ?? []).map((day) => ({ id: day.id, notes: own[String(day.id)] ?? null, notes_items: [] }));
      return stream({ contents: [{ uri: message.params?.uri, text: JSON.stringify(days) }] });
    }
    const { name, arguments: args } = message.params ?? {};
    const journalled = journals.has(args?.tripId ?? 0);
    const answers: Record<string, () => unknown> = {
      get_trip_summary: () => trips.get(args?.tripId ?? 0),
      // The journal's id is its trip's, plus a hundred.
      get_trip_journal: () => (state.noJournal ? undefined : { link: journalled ? { journey_id: (args?.tripId ?? 0) + 100 } : null }),
      list_journey_entries: () => ({ entries: journals.get((args?.journeyId ?? 0) - 100) }),
      list_collab_links: () => ({ links: links.get(args?.tripId ?? 0) ?? [] }),
    };
    const answer = answers[name ?? '']?.();
    const result = answer
      ? { content: [{ type: 'text', text: JSON.stringify(answer) }] }
      : { isError: true, content: [{ type: 'text', text: 'Trip not found' }] };
    // As an event stream, as TREK's transport answers.
    return Promise.resolve(new Response(`event: message\ndata: ${JSON.stringify({ jsonrpc: '2.0', id: message.id, result })}\n\n`));
  };

  const calls = () => asked.filter(({ init }) => bodyOf(init).includes('"tools/call"')).length;
  return { asked, trips, journals, descriptions, links, state, get, calls };
}

let dir: string;
/** Waited for before the cache goes, since weather and roads are written in the background. */
const started: { idle: () => Promise<void> }[] = [];
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'reader-'));
  await setOverlay(overlayJson);
});
afterEach(async () => {
  await Promise.all(started.splice(0).map((reader) => reader.idle()));
  await rm(dir, { recursive: true, force: true });
});

const setOverlay = (overlay: unknown) => writeFile(join(dir, 'overlay.json'), JSON.stringify(overlay));

function start(outside: ReturnType<typeof world>, waitMs?: number) {
  const clock = { now: START };
  const log: string[] = [];
  const reader = createReader(
    {
      overlayFile: join(dir, 'overlay.json'),
      cacheDir: join(dir, 'cache'),
      home: HOME,
      trek: { url: 'http://trek:3000', resource: 'https://trek.example/mcp', clientId: 'id', clientSecret: 'secret' },
      immich: { url: 'http://immich.test', key: 'immich-key' },
      waitMs,
    },
    { get: outside.get, sleep: () => Promise.resolve(), now: () => clock.now, log: (line) => { log.push(line); } },
  );
  started.push(reader);
  const later = (ms = 61_000) => { clock.now += ms; };
  return { reader, log, later };
}

const served = async (reader: ReturnType<typeof start>['reader']) => {
  const document = await reader.document();
  if (!document) throw new Error('nothing served');
  return trekDocumentSchema.parse(document);
};

describe('reading TREK', () => {
  it('asks for a token that names the public address and can only read, and says https', async () => {
    const outside = world();
    await served(start(outside).reader);
    const trek = outside.asked.filter(({ url }) => url.host === 'trek:3000');
    const body = new URLSearchParams(bodyOf(trek[0]?.init));
    expect(body.get('resource')).toBe('https://trek.example/mcp');
    expect(body.get('scope')?.split(' ').every((scope) => scope.endsWith(':read'))).toBe(true);
    for (const { init } of trek) {
      expect(new Headers(init.headers).get('x-forwarded-proto')).toBe('https');
      expect(init.redirect).toBe('error');
    }
  });

  it('reads the overlay trips only, at most once a minute, on one session', async () => {
    const outside = world();
    const { reader, later } = start(outside);
    await Promise.all([served(reader), served(reader)]);
    expect([outside.state.granted, outside.state.opened, outside.calls()]).toEqual([1, 1, 6]);
    later(30_000);
    await served(reader);
    expect(outside.calls()).toBe(6);
    later(31_000);
    await served(reader);
    expect([outside.state.granted, outside.state.opened, outside.calls()]).toEqual([1, 1, 12]);
  });

  it('renews an ending token on the same session, and opens another when TREK drops it', async () => {
    const outside = world();
    const { reader, later } = start(outside);
    await served(reader);
    later(3_600_000);
    await served(reader);
    expect([outside.state.granted, outside.state.opened]).toEqual([2, 1]);
    outside.state.sessions.clear();
    later();
    const document = await served(reader);
    expect(outside.state.opened).toBe(2);
    expect(document.readAt).toBe(new Date(START + 3_661_000).toISOString());
  });

  it('asks for a new token once when TREK refuses the one it has', async () => {
    const outside = world();
    const { reader, later } = start(outside);
    await served(reader);
    outside.state.tokens.clear();
    later();
    expect((await served(reader)).readAt).toBe(new Date(START + 61_000).toISOString());
    expect(outside.state.granted).toBe(2);
  });
});

describe("what the summary leaves out: a day's own description and Collab", () => {
  const day = trip1.days[2]!;
  const collabNote = { id: 5, title: 'Pakkimisnimekiri', content: 'Üks kott inimese kohta.' };
  const seedExtras = (outside: ReturnType<typeof world>) => {
    outside.descriptions.set(1, { [String(day.id)]: 'Sadam ja õhtusöök\nvanalinnas' });
    outside.links.set(1, [{ id: 9, title: 'Fääri sõiduplaan', url: 'https://ferry.example/timetable' }]);
    (outside.trips.get(1) as { collab_notes?: unknown[] }).collab_notes = [collabNote];
  };
  const subtitle = (document: Awaited<ReturnType<typeof served>>) =>
    document.trips[0]?.itinerary?.find((one) => one.date === day.date)?.subtitle;

  it('puts the description on the day, and Collab\'s note and link on the trip, asking for the scope', async () => {
    const outside = world();
    seedExtras(outside);
    const document = await served(start(outside).reader);
    const [trip] = document.trips;
    expect(subtitle(document)).toBe('Sadam ja õhtusöök vanalinnas');
    expect(trip?.notes?.find((note) => note.id === 'collab-note-5')).toMatchObject({ title: 'Pakkimisnimekiri', body: 'Üks kott inimese kohta.' });
    expect(trip?.resources?.find((resource) => resource.id === 'collab-link-9')).toMatchObject({ url: 'https://ferry.example/timetable' });
    expect(outside.state.scopes[0]?.split(' ')).toContain('collab:read');
  });

  it('reads on when the client holds no Collab scope: the grant is asked again without it, once', async () => {
    const outside = world();
    outside.state.collab = false;
    seedExtras(outside);
    const { reader, log, later } = start(outside);
    const document = await served(reader);
    expect(subtitle(document)).toBe('Sadam ja õhtusöök vanalinnas');
    expect(outside.state.scopes.map((scope) => scope.includes('collab:read'))).toEqual([true, false]);
    expect(outside.asked.some(({ init }) => bodyOf(init).includes('list_collab_links'))).toBe(false);
    later(3_700_000);
    await served(reader);
    expect(outside.state.scopes.map((scope) => scope.includes('collab:read'))).toEqual([true, false, false]);
    expect(log.filter((line) => line.startsWith('collab'))).toEqual(['collab: the client holds no collab:read']);
  });

  it('does not give up the Collab scope for a refusal that is not about it', async () => {
    const outside = world();
    seedExtras(outside);
    const real = outside.get;
    let refuse = true;
    outside.get = (address, init) =>
      refuse && address.endsWith('/oauth/token') ? Promise.resolve(new Response('{"error":"invalid_target"}', { status: 400 })) : real(address, init);
    const { reader, later } = start(outside);
    expect(await reader.document()).toBeUndefined();
    refuse = false;
    later(61_000);
    await served(reader);
    expect(outside.state.scopes.at(-1)?.split(' ')).toContain('collab:read');
  });

  it('keeps the descriptions it had while TREK will not give them, logging only the refusal', async () => {
    const outside = world();
    seedExtras(outside);
    const { reader, log, later } = start(outside);
    await served(reader);
    outside.state.noDays = true;
    later();
    expect(subtitle(await served(reader))).toBe('Sadam ja õhtusöök vanalinnas');
    expect(log).toHaveLength(2);
    expect(log.every((line) => /^days (island|mull)-/.test(line))).toBe(true);
  });

  describe('on a plan share', () => {
    const SLUG = 'fixtureslug000000001';
    const entry = overlayJson.trips[0]!;
    const shared = async (collab: boolean | undefined) => {
      const outside = world();
      seedExtras(outside);
      await setOverlay({ trips: [{ ...entry, share: { ...entry.share, collab } }, overlayJson.trips[1]] });
      const [trip] = (await start(outside).reader.share(SLUG))?.trips ?? [];
      return trip;
    };

    it("is without Collab's words unless the link says so", async () => {
      const without = await shared(undefined);
      expect(without?.notes?.some((note) => note.id.startsWith('collab-'))).toBeFalsy();
      expect(without?.resources?.some((resource) => resource.id.startsWith('collab-'))).toBe(false);
      expect(JSON.stringify(without)).not.toMatch(/Pakkimisnimekiri|Üks kott|ferry\.example/);
    });

    it('carries them with share.collab', async () => {
      const trip = await shared(true);
      expect(trip?.notes?.map((note) => note.id)).toContain('collab-note-5');
      expect(trip?.resources?.map((resource) => resource.id)).toContain('collab-link-9');
    });
  });
});

describe('the last good copy', () => {
  it('serves it when TREK fails, also after a restart, and nothing before there is one', async () => {
    const outside = world();
    outside.state.down = true;
    expect(await start(outside).reader.document()).toBeUndefined();
    outside.state.down = false;
    const { reader, later } = start(outside);
    const good = await served(reader);
    outside.state.down = true;
    later();
    expect((await served(reader)).trips.map((trip) => trip.id)).toEqual(good.trips.map((trip) => trip.id));
    const restarted = await served(start(outside).reader);
    expect(restarted.readAt).toBe(good.readAt);
    expect(restarted.trips).toHaveLength(2);
  });

  it('serves the copy it has while TREK does not answer', async () => {
    const outside = world();
    const { reader, later } = start(outside, 20);
    const good = await served(reader);
    outside.state.hang = true;
    later();
    expect((await served(reader)).readAt).toBe(good.readAt);
  });

  it('keeps one trip as it was while the other refreshes', async () => {
    const outside = world();
    const { reader, later, log } = start(outside);
    const first = await served(reader);
    outside.trips.set(2, { broken: true });
    later();
    const next = await served(reader);
    expect(next.trips).toHaveLength(2);
    expect(next.readAt).toBe(first.readAt);
    expect(log.some((line) => line.startsWith('trip '))).toBe(true);
  });

  it('drops a trip or a share the overlay no longer has, also while TREK is down', async () => {
    const outside = world();
    const { reader, later } = start(outside);
    const [shared, other] = (await served(reader)).trips;
    expect(shared?.share).toBeDefined();
    outside.state.down = true;
    const [first] = overlayJson.trips;
    await setOverlay({ trips: [{ ...first, share: undefined }] });
    later();
    const next = await served(reader);
    expect(next.trips.map((trip) => trip.id)).toEqual([shared?.id]);
    expect(next.trips[0]?.share).toBeUndefined();
    expect(await readFile(join(dir, 'cache', 'trips.json'), 'utf8')).not.toContain(`"id":"${other?.id ?? ''}"`);
  });
});

describe('what never leaves', () => {
  it('leaves a place, a bed and an airport at home out, with their names and addresses', async () => {
    const outside = world();
    const trip = structuredClone(trip1) as unknown as TrekRead;
    const [day] = trip.days;
    const [assignment] = trip.days.flatMap((one) => one.assignments);
    if (!day || !assignment) throw new Error('fixture');
    day.assignments.push({
      ...assignment,
      id: 999_001,
      order_index: 0,
      accommodation_id: null,
      place: { ...assignment.place, id: 999_002, name: 'Koduuks', address: 'Kodutee 1, Linn', lat: 10.001, lng: 10.001 },
    });
    outside.trips.set(1, trip);
    const document = await served(start(outside).reader);
    expect(document.trips).toHaveLength(2);
    const text = JSON.stringify(document);
    expect(text).not.toMatch(/Koduuks|Kodutee/);
    expect(findHomeHits(document, HOME)).toEqual([]);
  });

  it('serves no booking code, and logs nothing TREK answered', async () => {
    const outside = world();
    const { reader, log } = start(outside);
    const text = JSON.stringify(await served(reader));
    expect(text).not.toMatch(/INV\d{3}X|member-[ab]@example/);
    expect(log).toEqual([]);
  });

  it("adds the trip's journal, serves its photos, and keeps it while TREK will not give it", async () => {
    const outside = world();
    const photo = { provider: 'immich', asset_id: PHOTO };
    outside.journals.set(1, [{ id: 7, entry_date: '2031-06-03', title: 'Ferry', story: 'Code INV001X.', photos: [photo] }]);
    const { reader, later, log } = start(outside);
    const journal = async () => (await served(reader)).trips.find((trip) => trip.id === 'island-2031')?.journal;
    const first = await journal();
    expect(first).toEqual([{ id: 'j7', date: '2031-06-03', title: 'Ferry', story: expect.not.stringContaining('INV001X') as string, photos: [`/api/trek/immich/${PHOTO}`] }]);
    expect((await reader.image(`/api/trek/immich/${PHOTO}`))?.type).toBe('image/jpeg');
    outside.state.noJournal = true;
    later();
    expect(await journal()).toEqual(first);
    expect(log).toContain('journal island-2031: get_trip_journal: refused');
  });

  it('serves only the pictures a trip shows, without the token', async () => {
    const outside = world();
    const [first, second] = overlayJson.trips;
    await setOverlay({ trips: [{ ...first, heroImageKey: `/api/trek/immich/${PHOTO}` }, { ...second, heroImageKey: '/api/trek/uploads/covers/one.jpg' }] });
    const { reader } = start(outside);
    await served(reader);
    await reader.idle();
    const cover = await reader.image('/api/trek/uploads/covers/one.jpg');
    expect(cover?.type).toBe('image/jpeg');
    const upload = outside.asked.at(-1);
    expect(upload?.url.pathname).toBe('/uploads/covers/one.jpg');
    expect(new Headers(upload?.init.headers).has('authorization')).toBe(false);
    expect((await reader.image(`/api/trek/immich/${PHOTO}`))?.type).toBe('image/jpeg');
    expect(outside.asked.at(-1)?.url.href).toBe(`http://immich.test/api/assets/${PHOTO}/thumbnail?size=preview`);
    const before = outside.asked.length;
    for (const path of [
      '/api/trek/uploads/covers/other.jpg',
      '/api/trek/uploads/covers/one.jpg?w=1',
      '/api/trek/uploads/covers/../files/one.jpg',
      '/api/trek/uploads/covers/%2e%2e',
      '/api/trek/uploads/files/one.jpg',
      '/api/trek/immich/00000000-0000-0000-0000-000000000000',
      '/api/trek/oauth/token',
    ]) {
      expect(await reader.image(path), path).toBeUndefined();
    }
    expect(outside.asked).toHaveLength(before);
  });

  it('answers only its own addresses', async () => {
    const { reader, log } = start(world());
    const server = createServer(handler(reader, (line) => { log.push(line); }));
    await new Promise<void>((done) => { server.listen(0, '127.0.0.1', done); });
    const base = `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`;
    try {
      const trips = await fetch(`${base}/api/trips`);
      expect([trips.status, trips.headers.get('cache-control')]).toEqual([200, 'no-store']);
      expect((await fetch(`${base}/api/trips`, { method: 'POST' })).status).toBe(405);
      expect((await fetch(`${base}/healthz`)).status).toBe(200);
      for (const path of ['/', '/api/trips/', '/overlay.json', '/cache/trips.json']) {
        expect((await fetch(`${base}${path}`)).status, path).toBe(404);
      }
    } finally {
      server.close();
    }
  });
});

describe("a plan share's address", () => {
  const SLUG = 'fixtureslug000000001';
  const entry = overlayJson.trips[0]!;
  const withJournal = (outside: ReturnType<typeof world>) =>
    outside.journals.set(1, [{ id: 7, entry_date: '2031-06-03', title: 'Private words', story: 'Mine.' }]);

  it('is the whole plan without the journal, its pictures on its own address', async () => {
    const outside = world();
    withJournal(outside);
    await setOverlay({ trips: [{ ...entry, share: { ...entry.share, journal: true } }, overlayJson.trips[1]] });
    const { reader } = start(outside);
    const shared = await reader.share(SLUG);
    const [trip] = shared?.trips ?? [];
    expect(trip?.id).toBe('island-2031');
    expect(trip?.money?.length).toBeGreaterThan(0);
    expect(trip?.journal).toBeUndefined();
    expect(JSON.stringify(shared)).not.toMatch(/Private words|INV\d{3}X|\/api\/trek/);
    expect(trip?.heroImageKey).toBeUndefined();
    const keys = (trip?.itinerary ?? []).flatMap((day) => day.photoKey ?? []);
    expect(keys.length).toBeGreaterThan(0);
    expect(keys.every((key) => /^\/r\/fixtureslug000000001\/t\/p-[A-Za-z0-9._-]+$/.test(key))).toBe(true);
  });

  it('answers only for a plan share the overlay still has, and only with its own pictures', async () => {
    const outside = world();
    const { reader, later } = start(outside);
    expect(await reader.share('0'.repeat(20))).toBeUndefined();
    // A trip with no share, and the name of a place picture another trip shows.
    expect(await reader.shareImage('0'.repeat(20), 'p-perlan.jpg')).toBeUndefined();
    expect((await reader.shareImage(SLUG, 'p-perlan.jpg'))?.type).toBe('image/jpeg');
    expect(await reader.shareImage(SLUG, 'p-not-shown.jpg')).toBeUndefined();
    // The cover is not in the share's document, so it is not served on it.
    expect(await reader.shareImage(SLUG, 'c-island-kaas.jpg')).toBeUndefined();
    expect(await reader.shareImage(SLUG, '../p-x.jpg')).toBeUndefined();
    await setOverlay({ trips: [{ ...entry, share: undefined }, overlayJson.trips[1]] });
    later();
    expect(await reader.share(SLUG)).toBeUndefined();
  });

  it('leaves out a note and a link about papers written after the page was built, and logs that without their words', async () => {
    const outside = world();
    await setOverlay({ trips: [{ ...entry, share: { ...entry.share, collab: true } }, overlayJson.trips[1]] });
    const { reader, log, later } = start(outside);
    await reader.share(SLUG);
    // Written in TREK since: the site's own build never saw these.
    (outside.trips.get(1) as { collab_notes?: unknown[] }).collab_notes = [
      { id: 5, title: 'Pakkimisnimekiri', content: 'Üks kott inimese kohta.' },
      { id: 6, title: 'Dokumendid', content: 'Passi number X0000000.' },
    ];
    outside.links.set(1, [
      { id: 9, title: 'Fääri sõiduplaan', url: 'https://ferry.example/timetable' },
      { id: 10, title: 'Viisa taotlus', url: 'https://papers.example/apply' },
    ]);
    // A plain day note is a step, its words the step's own.
    (outside.trips.get(1) as { days: { notes: unknown[] }[] }).days[1]?.notes.push(
      { id: 900, text: 'Dokumendid', time: 'Passi number X1111111.', icon: null, sort_order: 5 },
    );
    later();
    const shared = await reader.share(SLUG);
    const [trip] = shared?.trips ?? [];
    expect(JSON.stringify(shared)).not.toContain('X1111111');
    expect(trip?.notes?.map((note) => note.id)).toContain('collab-note-5');
    expect(trip?.resources?.map((resource) => resource.id)).toContain('collab-link-9');
    expect(JSON.stringify(shared)).not.toMatch(/X0000000|papers\.example|collab-note-6|collab-link-10/);
    later();
    await reader.share(SLUG);
    const said = log.filter((line) => line.includes('papers'));
    expect(said).toEqual(['share island-2031: left out 1 note and 1 link and 1 field for their words about papers']);
    expect(log.join('\n')).not.toMatch(/X0000000|Passi|Viisa|Dokumendid/);
  });

  it('is limited, public and exact on the wire', async () => {
    const { reader, log } = start(world());
    let now = 1_000_000;
    const server = createServer(handler(reader, (line) => { log.push(line); }, () => now));
    await new Promise<void>((done) => { server.listen(0, '127.0.0.1', done); });
    const base = `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`;
    try {
      const page = await fetch(`${base}/share/${SLUG}.json`);
      expect([page.status, page.headers.get('cache-control')]).toEqual([200, 'public, max-age=60']);
      expect((await page.json() as { trips: unknown[] }).trips).toHaveLength(1);
      const picture = await fetch(`${base}/share/${SLUG}/t/p-perlan.jpg`);
      expect([picture.status, picture.headers.get('content-type')]).toEqual([200, 'image/jpeg']);
      for (const path of [`/share/${'0'.repeat(20)}.json`, `/share/${SLUG}.json?x=1`, `/share/${SLUG}/`, `/share/${SLUG}/t/p-..%2fx`, `/share/${SLUG}.JSON`]) {
        expect((await fetch(`${base}${path}`)).status, path).toBe(404);
      }
      let last = 200;
      for (let i = 0; i < 1300 && last !== 429; i += 1) last = (await fetch(`${base}/share/${SLUG}.json`)).status;
      expect(last).toBe(429);
      now += 61_000;
      expect((await fetch(`${base}/share/${SLUG}.json`)).status).toBe(200);
    } finally {
      server.close();
    }
  });
});

describe('weather and roads', () => {
  it('are made in the background, joined on the next read and kept on disk', async () => {
    const outside = world();
    const { reader } = start(outside);
    const first = await served(reader);
    expect(first.trips[0]?.stops?.[0]?.weather).toBeUndefined();
    await reader.idle();
    const [trip] = (await served(reader)).trips;
    expect(trip?.stops?.every((stop) => stop.weather?.high === 17)).toBe(true);
    expect(Object.keys(trip?.routeDaySpans ?? {}).length).toBeGreaterThan(0);
    expect(findHomeHits({ trips: [trip] }, HOME)).toEqual([]);

    outside.asked.length = 0;
    const restarted = start(outside).reader;
    const again = await served(restarted);
    await restarted.idle();
    expect(again.trips[0]?.routeCoordinates).toEqual(trip?.routeCoordinates);
    expect(outside.asked.some(({ url }) => url.hostname.includes('open-meteo') || url.hostname.includes('osrm'))).toBe(false);
  });

  it('leaves a day whose road is far longer than it is undrawn', async () => {
    const all = world();
    const reference = start(all).reader;
    await served(reference);
    await reference.idle();
    const spans = (await served(reference)).trips[0]?.routeDaySpans ?? {};
    const drive = all.asked.find(({ url }) => url.hostname.includes('osrm'))?.url.pathname.split('/').at(-1) ?? '';

    await reference.idle();
    await rm(join(dir, 'cache'), { recursive: true });
    const outside = world();
    outside.state.detour = drive;
    const { reader } = start(outside);
    await served(reader);
    await reader.idle();
    const [trip] = (await served(reader)).trips;
    expect(Object.keys(trip?.routeDaySpans ?? {}).length).toBe(Object.keys(spans).length - 1);
  });

  it('draws the other days when the router refuses one', async () => {
    const all = world();
    const reference = start(all).reader;
    await served(reference);
    await reference.idle();
    const spans = (await served(reference)).trips[0]?.routeDaySpans ?? {};
    const drive = all.asked.find(({ url }) => url.hostname.includes('osrm'))?.url.pathname.split('/').at(-1) ?? '';

    await reference.idle();
    await rm(join(dir, 'cache'), { recursive: true });
    const outside = world();
    outside.state.refused = drive;
    const { reader, log } = start(outside);
    await served(reader);
    await reader.idle();
    const [trip] = (await served(reader)).trips;
    expect(Object.keys(trip?.routeDaySpans ?? {}).length).toBe(Object.keys(spans).length - 1);
    expect(log).toContain('generate: OSRM 400');
  });

  it('asks a normal for a base until the archive has its days', () => {
    const stop = { from: '2026-12-10', nights: 3, coords: [1, 2] as const };
    expect(weatherAsk(stop, '2026-12-16').past).toBe(false);
    expect(weatherAsk(stop, '2026-12-20')).toMatchObject({ past: true, start: '2026-12-10', end: '2026-12-12' });
  });

  it('cuts the road near home, each day still on its own stretch', async () => {
    const outside = world();
    // The router takes every drive past home.
    outside.state.via = '10.001,10.001';
    const { reader } = start(outside);
    await served(reader);
    await reader.idle();
    const [trip] = (await served(reader)).trips;
    expect(findHomeHits({ trips: [trip] }, HOME)).toEqual([]);
    const spans = Object.values(trip?.routeDaySpans ?? {});
    expect(spans.length).toBeGreaterThan(0);
    for (const [from, to] of spans) expect(to).toBeGreaterThan(from);
  });
});

describe('the built reader', () => {
  const env = () => ({
    PATH: process.env.PATH ?? '',
    HOME_TRIM: '10,10,2',
    OVERLAY_FILE: join(dir, 'overlay.json'),
    CACHE_DIR: join(dir, 'cache'),
    TREK_URL: 'http://127.0.0.1:1',
    TREK_RESOURCE: 'https://trek.example/mcp',
    TREK_CLIENT_ID: 'id',
    TREK_CLIENT_SECRET: 'secret',
    PORT: '0',
  });

  it('is one file that starts alone, stops without a home and when the file is replaced', async () => {
    const out = join(dir, 'build');
    await promisify(execFile)(process.execPath, ['node_modules/vite/bin/vite.js', 'build', '-c', 'vite.reader.config.ts', '--outDir', out]);
    const bundle = join(out, 'reader.mjs');

    await expect(
      promisify(execFile)(process.execPath, [bundle], { env: { ...env(), HOME_TRIM: '' } }),
    ).rejects.toMatchObject({ code: 1 });

    const child = spawn(process.execPath, [bundle], { env: env() });
    const stopped = new Promise<number | null>((done) => { child.on('exit', done); });
    try {
      const port = await new Promise<string>((done, fail) => {
        child.stdout.on('data', (data: Buffer) => {
          const listening = /listening on (\d+)/.exec(data.toString());
          if (listening?.[1]) done(listening[1]);
        });
        child.on('exit', () => { fail(new Error('the reader stopped')); });
      });
      expect((await fetch(`http://127.0.0.1:${port}/healthz`)).status).toBe(200);
      expect((await fetch(`http://127.0.0.1:${port}/api/trips`)).status).toBe(503);
      await utimes(bundle, new Date(), new Date(Date.now() + 60_000));
      expect(await stopped).toBe(0);
    } finally {
      child.kill();
    }
  }, 30_000);
});
