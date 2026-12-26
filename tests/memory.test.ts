import { describe, expect, it } from 'vitest';
import tripsDocument from './fixtures/atlas';
import { tripsDocumentSchema } from '../src/data/schema';
import { toSharedTrip } from '../src/data/share';
import { resolveTrip } from '../src/data/trips';
import type { StoredTrip } from '../src/data/types';
import { drawnNameSides, tripMemory } from '../src/retk/memory';

const stored: readonly StoredTrip[] = tripsDocumentSchema.parse(tripsDocument).trips;

describe('the memory look-back', () => {
  // The look-back is what a share site and the demo show, so it may read only what
  // the share filter keeps; the money is the private atlas's only.
  it.each(stored.map((trip) => [trip.id, trip] as const))('reads nothing the share filter drops: %s', (_, trip) => {
    const withoutMoney: StoredTrip = { ...trip, money: undefined, budget: undefined, budgetNote: undefined };
    const shared = tripMemory(resolveTrip(toSharedTrip(trip)));
    expect(shared.total).toBeUndefined();
    expect(shared).toEqual({ ...tripMemory(resolveTrip(withoutMoney)), total: undefined });
  });

  it('gives a road trip its stats, a stamp per base, its days with km and the most of the trip', () => {
    const trip = stored.find((candidate) => candidate.id === 'norra-2025');
    if (!trip) throw new Error('norra-2025 is missing');
    const memory = tripMemory(resolveTrip(trip));
    expect(memory.stats.map((stat) => stat.value)).toEqual(['7', '5', '965', '1500']);
    expect(memory.stamps.length).toBeGreaterThan(1);
    expect(memory.stamps[0]?.to).toBe(memory.stamps[1]?.from);
    expect(memory.days[0]?.number).toBe(1);
    expect(memory.days.some((day) => (day.km ?? 0) > 0)).toBe(true);
    expect(memory.road).toBe(true);
    const longest = Math.max(...memory.days.map((day) => day.km ?? 0));
    expect(memory.longestDrive?.km).toBe(longest);
    expect(memory.longestStay?.nights).toBe(Math.max(...memory.stamps.map((stamp) => stamp.nights)));
    expect(memory.total?.total).toBe(true);
  });

  it('offers a share link only for a trip whose share site the deploy builds', () => {
    const baltics = stored.find((trip) => trip.id === 'baltikum-2026');
    if (!baltics?.share) throw new Error('baltikum-2026 is the shared trip');
    expect(resolveTrip(baltics).shareSlug).toBe(baltics.share.slug);
    const ahead: StoredTrip = { ...baltics, startDate: '2099-05-15', itinerary: undefined, share: { slug: baltics.share.slug } };
    expect(resolveTrip(ahead).shareSlug).toBeUndefined();
    expect(resolveTrip({ ...ahead, share: { slug: baltics.share.slug, allowUpcoming: true } }).shareSlug).toBe(baltics.share.slug);
  });

  it('leaves out what a trip does not have', () => {
    const bare = stored.find((trip) => !trip.itinerary && !trip.stops);
    if (!bare) throw new Error('every trip has days or bases');
    const memory = tripMemory(resolveTrip(bare));
    expect(memory.days).toEqual([]);
    expect(memory.stamps).toEqual([]);
    expect(memory.longestDrive).toBeUndefined();
    expect(memory.longestStay).toBeUndefined();
    expect(memory.pieces).toEqual([]);
  });
});

describe('the names in the route drawing', () => {
  it('run towards the middle', () => {
    expect(drawnNameSides([[60, 40], [300, 200]], [1, 1], 180)).toEqual(['right', 'left']);
  });

  it('run away from each other where two bases stand side by side across the middle', () => {
    expect(drawnNameSides([[200, 280], [140, 276]], [7, 11], 180)).toEqual(['right', 'left']);
  });

  it('name one spot once, by the longest stay, and a nameless mark moves no other', () => {
    expect(drawnNameSides([[186, 100], [174, 100], [300, 100]], [1, 3, 1], 180)).toEqual([undefined, 'right', 'left']);
  });
});
