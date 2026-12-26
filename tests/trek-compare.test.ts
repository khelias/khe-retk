import { describe, expect, it } from 'vitest';
import { compareAll, compareTrip, format, mapReads } from '../scripts/trek-compare';
import { overlaySchema } from '../src/data/trek/overlay';
import type { StoredTrip } from '../src/data/types';
import { overlayJson, trip1, trip2 } from './fixtures/trek';

const overlay = overlaySchema.parse(overlayJson);
const [now, other] = mapReads([trip1, trip2], overlay, '2026-12-16') as [StoredTrip, StoredTrip];
const archived: StoredTrip = { ...now, notes: [{ id: 'packing', title: 'Pakkimisnimekiri', body: 'Words' }], budgetNote: 'A footnote' };

describe('trek-compare', () => {
  it('lists nothing for a trip against itself, and nothing for English alone', () => {
    expect(compareTrip(now, now)).toEqual([]);
    const english = JSON.parse(JSON.stringify(now).replaceAll('"en":', '"en":"x","was-en":')) as StoredTrip;
    expect(compareTrip(now, english)).toEqual([]);
  });

  it('says what a trip lost, field by field, with what is gone', () => {
    const poorer: StoredTrip = {
      ...now,
      itinerary: now.itinerary?.map((day, index) => (index === 3 ? { ...day, subtitle: undefined, events: day.events.slice(1) } : day)),
      notes: undefined,
      money: now.money?.slice(1),
      budgetNote: undefined,
    };
    const rich: StoredTrip = {
      ...now,
      notes: [{ id: 'n', title: { et: 'Pakkimine', en: 'Packing' }, body: 'Words' }],
      budgetNote: 'A footnote',
      itinerary: now.itinerary?.map((day, index) => (index === 3 ? { ...day, subtitle: 'Hand-written' } : day)),
    };
    const found = compareTrip(rich, poorer);
    const by = (field: string) => found.find((one) => one.field === field);
    expect(by('notes')).toMatchObject({ was: '1', now: '0', lost: ['Pakkimine'] });
    expect(by('budget note')).toMatchObject({ was: 'yes', now: 'no' });
    expect(by('subtitles')?.lost?.[0]).toMatch(/Hand-written$/);
    expect(by('events')?.lost).toHaveLength(1);
    expect(by('money rows')).toMatchObject({ was: String(now.money?.length), now: String((now.money?.length ?? 0) - 1) });
    expect(found.every((one) => one.trip === now.id)).toBe(true);
  });

  it('runs on the fixtures: the saved reads against the archive, and a trip with no archive entry says so', () => {
    const found = compareAll([archived], [now, other]);
    expect(found.find((one) => one.trip === other.id)).toEqual({ trip: other.id, field: 'archive', was: 'none', now: 'a trip' });
    const own = found.filter((one) => one.trip === now.id);
    expect(own.length).toBeGreaterThan(0);
    // The archived trip held its luggage card and footnote, which TREK's read of the fixture does not.
    expect(own.find((one) => one.field === 'notes')).toMatchObject({ was: '1', now: '0' });
    const text = format(found, [now.id, other.id]);
    expect(text).toContain(`${now.id}: ${String(own.length)} differences`);
    expect(text).toContain('  notes: 1 -> 0');
    expect(text).toContain('    - Pakkimisnimekiri');
  });

  it('leaves out of the mapped trips one the overlay does not name', () => {
    expect(mapReads([trip1], { trips: [] }, '2026-12-16')).toEqual([]);
  });
});
