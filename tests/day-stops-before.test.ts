/**
 * A flight splits a day's drive, and nothing else may move: a trip gives the
 * drives and the whole-trip link it gave before flights existed (schema v29).
 * The fixture holds a hash of them and one of the days and stays they were
 * read from; a trip edited since has no "before" to be held to and is passed
 * over.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { demoDocument } from './fixtures/demo-trip';
import atlasDocument from './fixtures/atlas';
import type { Trip } from '../src/data/types';
import { dayStops, tripRouteUrl } from '../src/lib/trip-map';

// The stored shape is what both functions read, as in `scripts/road-route.ts`.
const documents = {
  atlas: atlasDocument.trips as unknown as readonly Trip[],
  demo: demoDocument.trips as unknown as readonly Trip[],
};

type Before = Record<string, Record<string, { input: string; drives: string }>>;
const before = JSON.parse(readFileSync('tests/fixtures/day-stops-before.json', 'utf8')) as Before;

const hash = (value: unknown) => createHash('sha1').update(JSON.stringify(value)).digest('hex');

const inputOf = (trip: Trip) => hash([trip.itinerary ?? [], trip.stays ?? []]);

function drivesOf(trip: Trip): string {
  const days = (trip.itinerary ?? []).map((day, index): [string, unknown] => [day.id, dayStops(trip, day, index) ?? null]);
  return hash({ url: tripRouteUrl(trip) ?? null, days: Object.fromEntries(days) });
}

describe('a trip as it was before flights', () => {
  it.each(Object.entries(documents))('drives as it did, in the %s document', (name, trips) => {
    const held = trips.filter((trip) => before[name]?.[trip.id]?.input === inputOf(trip));
    // None held is a check of nothing: write the fixture anew.
    expect(held.length).toBeGreaterThan(0);
    expect(held.map((trip) => [trip.id, drivesOf(trip)])).toEqual(held.map((trip) => [trip.id, before[name]?.[trip.id]?.drives]));
  });
});
