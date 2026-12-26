import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { compareAll, type Difference } from '../scripts/trek-compare';
import { DEMO_ARCHIVE, readDemoReads } from '../scripts/demo-reads';
import { mapReads } from '../scripts/trek-sources';
import { DEMO_TODAY } from '../src/data/demo-copy';
import { COLLAB_LINK_PREFIX, COLLAB_NOTE_PREFIX } from '../src/data/collab';
import { storedTripSchema } from '../src/data/schema';
import type { StoredTrip } from '../src/data/types';

const { overlay, reads } = await readDemoReads();
const mapped = mapReads(reads.map(({ raw }) => raw), overlay, DEMO_TODAY);
const archive = (JSON.parse(readFileSync(DEMO_ARCHIVE, 'utf8')) as { trips: unknown[] }).trips.map((trip) => storedTripSchema.parse(trip));
const tripOf = (trips: readonly StoredTrip[], id: string): StoredTrip => {
  const found = trips.find((trip) => trip.id === id);
  if (!found) throw new Error(`no trip ${id}`);
  return found;
};

/** What the mapper holds in another shape, named: the old document's stops of a night train, and the two
 *  optional steps' prices, which TREK keeps on the step and the mapper names after it. */
const REPRESENTATION: Record<string, string[]> = {
  stops: ['train-north', 'train-south'],
  'money rows': ['Water World teist korda', 'Peetri kiriku kuppel liftiga, 4 inimest'],
};
/** Fields where the mapper may add rows (a meal on each day, an estimate row, a link for each place, a Collab card) but not drop one. */
const MAY_GROW = new Set(['meals', 'meal slots', 'money rows', 'money statuses', 'resources', 'notes']);
const labelOf = (label: StoredTrip['title']): string => (typeof label === 'string' ? label : label.et);

describe('the demo reads against the old document (the archive)', () => {
  it('maps all five trips', () => {
    expect(mapped.map((trip) => trip.id).toSorted()).toEqual(archive.map((trip) => trip.id).toSorted());
    expect(mapped).toHaveLength(5);
  });

  it('keeps the budget rows in the old order', () => {
    for (const trip of mapped) {
      const rows = (trip.budget ?? []).map((row) => labelOf(row.label));
      const old = (tripOf(archive, trip.id).budget ?? []).map((row) => labelOf(row.label));
      expect(rows, trip.id).toEqual(old);
    }
  });

  it('loses no day, step, stay, note, money row, checklist item, budget row or link but those named', () => {
    const differences: Difference[] = compareAll(archive, mapped);
    for (const trip of mapped) {
      const old = tripOf(archive, trip.id);
      for (const difference of differences.filter((one) => one.trip === trip.id)) {
        const named = REPRESENTATION[difference.field] ?? [];
        let missing = (difference.lost ?? []).filter((one) => !named.includes(one));
        // A link counts as kept by its address; a map search only is made again for each place.
        if (difference.field === 'resources') {
          const urls = new Set([...(trip.resources ?? []).map((resource) => resource.url), ...(trip.stays ?? []).map((stay) => stay.url)].filter(Boolean));
          const queries = (trip.resources ?? []).flatMap((resource) => (resource.mapQuery ? [resource.mapQuery] : []));
          // A map search stays as the map search of the place the mapper makes for it.
          const kept = (old.resources ?? []).filter((resource) =>
            resource.url !== undefined ? urls.has(resource.url) : resource.mapQuery && queries.some((query) => query.includes(resource.mapQuery ?? '')));
          missing = missing.filter((label) => !kept.some((resource) => labelOf(resource.label) === label));
        }
        expect(missing, `${trip.id} ${difference.field}`).toEqual([]);
        expect(MAY_GROW.has(difference.field) || named.length > 0, `${trip.id} ${difference.field} may differ`).toBe(true);
      }
    }
  });
});

describe('what the invented trips gain from TREK', () => {
  it('norra-2025 has a journal of six written entries, each on one of its days, text only', () => {
    const trip = tripOf(mapped, 'norra-2025');
    const dates = new Set((trip.itinerary ?? []).map((day) => day.date));
    expect(trip.journal).toHaveLength(6);
    for (const entry of trip.journal ?? []) {
      expect(dates.has(entry.date)).toBe(true);
      expect(entry.title).toBeTruthy();
      expect(entry.story?.length).toBeGreaterThan(80);
      expect(entry.photos).toBeUndefined();
    }
    expect(tripOf(mapped, 'baltikum-2026').journal).toBeUndefined();
  });

  it('shows Collab notes on lapland-2026 and rooma-2027, with their icon', () => {
    const notes = (id: string) => (tripOf(mapped, id).notes ?? []).filter((note) => note.id.startsWith(COLLAB_NOTE_PREFIX));
    expect(notes('lapland-2026').map((note) => [note.title, note.icon])).toContainEqual(['Lapsed autos', 'car']);
    expect(notes('rooma-2027').map((note) => [note.title, note.icon])).toContainEqual(['Üks pilet kolmele kohale', 'map']);
  });

  it('shows Collab links on lapland-2026 and rooma-2027, each an https address', () => {
    const links = (id: string) => (tripOf(mapped, id).resources ?? []).filter((resource) => resource.id.startsWith(COLLAB_LINK_PREFIX));
    expect(links('lapland-2026').map((link) => link.label)).toEqual(expect.arrayContaining(['Rovaniemi turismiportaal', 'Levi külastajaportaal']));
    expect(links('rooma-2027').map((link) => link.label)).toContain('Rooma ametlik turismiportaal');
    for (const link of [...links('lapland-2026'), ...links('rooma-2027')]) expect(link.url).toMatch(/^https:\/\//);
  });

  it('keeps every trip text in Estonian: a bare string has no English half', () => {
    for (const trip of mapped) {
      expect(typeof trip.title).toBe('string');
      expect(JSON.stringify(trip.summary)).not.toContain('"en"');
    }
  });
});
