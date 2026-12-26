import { cpSync, mkdtempSync, writeFileSync } from 'node:fs';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEMO_WEATHER, demoReadHomeHits, demoReadProblems, readDemoReads, withSavedWeather } from '../scripts/demo-reads';
import { mapReads } from '../scripts/trek-sources';
import { weatherAsk, weatherKey } from '../scripts/weather';
import { DEMO_READS, DEMO_ROADS, demoDocumentProblems, demoRouteFiles } from '../src/data/demo';
import { DEMO_TODAY } from '../src/data/demo-copy';
import { demoDocument as demo } from './fixtures/demo-trip';

const { overlay, reads } = await readDemoReads();

describe('the public demo document', () => {
  // `npm run demo:data` writes the saved reads as the reader maps them (ADR-018): no share filter, no locking.
  it('is the five saved reads, mapped, valid against the atlas schema, each stop with its saved weather', () => {
    expect(demo.trips.map((trip) => trip.id)).toEqual(overlay.trips.map((entry) => entry.id));
    expect(demo.trips).toHaveLength(5);
    expect(demo.trips.every((trip) => (trip.stops ?? []).every((stop) => stop.weather !== undefined))).toBe(true);
  });

  it('needs no network: a stop with no saved weather is a problem, never a request', () => {
    const mapped = mapReads(reads.map(({ raw }) => raw), overlay, DEMO_TODAY);
    expect(withSavedWeather(mapped, JSON.parse(readFileSync(DEMO_WEATHER, 'utf8'))).problems).toEqual([]);
    const lapland = withSavedWeather(mapped, {});
    expect(lapland.problems).toContain('lapland-2026: no saved weather for rovaniemi');
    expect(lapland.trips.every((trip) => (trip.stops ?? []).every((stop) => stop.weather === undefined))).toBe(true);
  });

  it('saves weather for the stops and nothing else, with no live forecast link', () => {
    const text = readFileSync(DEMO_WEATHER, 'utf8');
    expect(text).not.toContain('forecastUrl');
    const used = mapReads(reads.map(({ raw }) => raw), overlay, DEMO_TODAY).flatMap((trip) => (trip.stops ?? []).map((stop) => weatherKey(weatherAsk(stop, DEMO_TODAY))));
    expect(Object.keys(JSON.parse(text) as object).toSorted()).toEqual(used.toSorted());
  });

  it('names no photo and no live forecast', () => {
    expect(demoDocumentProblems(demo)).toEqual([]);
    const first = demo.trips[0];
    if (first?.stops?.[0] === undefined) throw new Error('no demo stop');
    const live = { ...demo, trips: [{ ...first, stops: [{ ...first.stops[0], weather: { high: 1, low: 0, wet: 0, basis: 'normal' as const, forecastUrl: 'https://example.org/' } }] }] };
    expect(demoDocumentProblems(live)).toEqual([`${first.id}: forecastUrl on ${first.stops[0].id}`]);
  });

  it('refuses a photo key', () => {
    const [first] = demo.trips;
    if (first === undefined) throw new Error('no demo trip');
    const keyed = { ...demo, trips: [{ ...first, heroImageKey: 'norra-geirangerfjord' }] };
    expect(demoDocumentProblems(keyed)).toEqual([`${first.id}: heroImageKey`]);
    const [day, ...days] = first.itinerary ?? [];
    if (day === undefined) throw new Error('no demo day');
    const dayKeyed = { ...demo, trips: [{ ...first, itinerary: [{ ...day, photoKey: 'norra-geirangerfjord' }, ...days] }] };
    expect(demoDocumentProblems(dayKeyed)).toEqual([`${first.id}: photoKey on ${day.id}`]);
  });

  it('lists the road files beside it that a trip with a routeKey loads', () => {
    expect(demoRouteFiles(demo)).toContain('road-route-lapland-2026.json');
    for (const file of demoRouteFiles(demo)) expect(() => readFileSync(`${DEMO_ROADS}/${file}`)).not.toThrow();
  });
});

describe('the saved reads hold nothing a public page must not', () => {
  const first = reads[0];
  if (first === undefined) throw new Error('no read');
  const read = first.raw as { reservations: Record<string, unknown>[]; days: { assignments: { place: Record<string, unknown> }[] }[]; accommodations: Record<string, unknown>[]; trip: Record<string, unknown> };

  it('have no booking code, member address, picture or reader link', () => {
    for (const { id, raw } of reads) expect(demoReadProblems(id, raw)).toEqual([]);
  });

  it('are refused when they do', () => {
    const reservation = read.reservations[0] ?? {};
    const coded = { ...read, reservations: [{ ...reservation, confirmation_number: 'DEMO7Q4KX' }] };
    expect(demoReadProblems('x', coded)).toEqual(['x: a booking code']);
    expect(demoReadProblems('x', { ...read, members: { owner: { email: 'a@b.lan' }, collaborators: [] } })).toEqual(['x: members', 'x: an e-mail address']);
    expect(demoReadProblems('x', { ...read, trip: { ...read.trip, cover_image: '/uploads/covers/a.jpg' } })).toEqual(['x: a picture']);
    expect(demoReadProblems('x', { ...read, trip: { ...read.trip, description: 'see /api/trek/immich/1' } })).toEqual(['x: a reader or Immich address']);
  });
});

describe('the saved reads and their home check', () => {
  // Against a made-up home: the real one is not in the repo.
  it('finds a place, a stay and an overlay point within the radius, and none elsewhere', () => {
    const home = { coords: [10, 10] as const, radiusKm: 1 };
    expect(demoReadHomeHits({ days: [{ assignments: [{ place: { lat: 10.001, lng: 10.001 } }] }] }, home)).toHaveLength(1);
    expect(demoReadHomeHits({ accommodations: [{ place_lat: 10, place_lng: 10 }] }, home)).toHaveLength(1);
    expect(demoReadHomeHits({ trips: [{ bases: [{ coords: [10, 10] }] }] }, home)).toHaveLength(1);
    expect(demoReadHomeHits({ days: [{ assignments: [{ place: { lat: 66.5, lng: 25.8 } }] }] }, home)).toEqual([]);
    expect(demoReadHomeHits(overlay, home)).toEqual([]);
    for (const { raw } of reads) expect(demoReadHomeHits(raw, home)).toEqual([]);
  });
});

describe('a stray read', () => {
  it('is refused: git would publish it and no check would read it', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'demo-reads-'));
    cpSync(DEMO_READS, dir, { recursive: true });
    writeFileSync(join(dir, 'trip-9.json'), '{}');
    await expect(readDemoReads(dir)).rejects.toThrow('trip-9.json not named by the overlay');
  });
});
