import { describe, expect, it } from 'vitest';
import { keepableTrips } from '../install/photo-cache';
import { fetchShared, fetchTrek } from '../src/data/reader';
import { SCHEMA_VERSION } from '../src/data/schema';
import { fromTrek } from '../src/data/trek/map';
import { overlaySchema } from '../src/data/trek/overlay';
import { trekReadSchema } from '../src/data/trek/read';
import { loadTrips, withShared, withTrek } from '../src/data/trips';
import { overlayJson, trip1 } from './fixtures/trek';

const READ_AT = '2026-12-16T12:00:00.000Z';
const overlay = overlaySchema.parse(overlayJson);
/** A trip of the atlas the tests bundle (`tests/fixtures/atlas.ts`), which TREK's replaces. */
const TWIN = 'rooma-2027';
const trek = {
  ...fromTrek(trekReadSchema.parse(trip1), overlay.trips[0]!, '2026-12-16'),
  id: TWIN,
  title: 'Rooma TREKist',
};
const document = { schemaVersion: SCHEMA_VERSION, readAt: READ_AT, trips: [trek] };
const answer = (body: string, type: string, status = 200) => () =>
  Promise.resolve(new Response(body, { status, headers: { 'content-type': type } }));

describe('the reader on the page', () => {
  it("reads the reader's document, and nothing else", async () => {
    const read = await fetchTrek(answer(JSON.stringify(document), 'application/json'));
    expect([read?.document.trips[0]?.id, read?.saved]).toEqual([TWIN, false]);
    // Where there is no reader, the page itself answers.
    expect(await fetchTrek(answer('<!doctype html>', 'text/html'))).toBeUndefined();
    expect(await fetchTrek(answer('{}', 'application/json', 503))).toBeUndefined();
    expect(await fetchTrek(answer('{"trips":[]}', 'application/json'))).toBeUndefined();
    expect(await fetchTrek(() => Promise.reject(new Error('offline')))).toBeUndefined();
  });

  it("puts TREK's trip in its twin's place, its pictures as addresses", async () => {
    const bundled = await loadTrips();
    const merged = withTrek(bundled, { document, saved: true });
    expect(merged.trips.map((trip) => trip.id)).toEqual(bundled.trips.map((trip) => trip.id));
    const moved = merged.trips.find((trip) => trip.id === TWIN);
    expect(moved?.title).toBe('Rooma TREKist');
    expect(moved?.heroImage).toMatch(/^\/api\/trek\/uploads\//);
    expect(moved?.shareSlug).toBe('fixtureslug000000001');
    expect(merged.trek).toEqual({ at: READ_AT, saved: true });
  });

  it('bundles no trips: the document the atlas ships is empty', async () => {
    // The unit tests alias the loader to an invented atlas; this is the file a plain build reads.
    const { default: shipped } = await import('../src/data/trips-document');
    expect(shipped.trips).toEqual([]);
  });

  it('adds a trip the bundle does not have, and keeps the twin of one it cannot resolve', async () => {
    const bundled = await loadTrips();
    const trips = [{ ...trek, id: 'new-trip' }, { ...trek, heroImageKey: '/api/trek/uploads/files/x.pdf' }];
    const merged = withTrek(bundled, { document: { ...document, trips }, saved: false });
    expect(merged.trips.at(-1)?.id).toBe('new-trip');
    expect(merged.trips.find((trip) => trip.id === TWIN)?.title).not.toBe('Rooma TREKist');
    expect(withTrek(bundled, undefined)).toBe(bundled);
  });

  it("reads a plan share's own trip beside its page, and shows the built one without it", async () => {
    let asked = '';
    const get = (path: RequestInfo | URL) => {
      asked = typeof path === 'string' ? path : path instanceof URL ? path.href : path.url;
      return answer(JSON.stringify(document), 'application/json')();
    };
    const live = await fetchShared('/r/fixtureslug000000001/', get);
    expect(asked).toBe('/r/fixtureslug000000001/trip.json');
    const bundled = await loadTrips();
    const merged = withShared(bundled, live);
    expect(merged.trips.map((trip) => trip.id)).toEqual(bundled.trips.map((trip) => trip.id));
    expect(merged.trips.find((trip) => trip.id === TWIN)?.title).toBe('Rooma TREKist');
    expect(merged.trek).toBeUndefined();
    expect(withShared(bundled, undefined)).toBe(bundled);
    expect(withShared(bundled, { document: { ...document, trips: [{ ...trek, id: 'another-trip' }] }, saved: false })).toBe(bundled);
    expect(await fetchShared('/r/x/', answer('<!doctype html>', 'text/html'))).toBeUndefined();
  });

  it("keeps only the reader's own answer for the road", () => {
    const basic = (init: ResponseInit) => {
      const response = new Response('{}', init);
      Object.defineProperty(response, 'type', { value: 'basic' });
      return response;
    };
    expect(keepableTrips(basic({ headers: { 'content-type': 'application/json; charset=utf-8' } }))).toBe(true);
    expect(keepableTrips(basic({ headers: { 'content-type': 'text/html' } }))).toBe(false);
    expect(keepableTrips(basic({ status: 503, headers: { 'content-type': 'application/json' } }))).toBe(false);
  });
});
