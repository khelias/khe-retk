import { describe, expect, it } from 'vitest';
import { paperWords, withoutPapers } from '../src/data/papers';
import { planPage } from '../src/data/trek/share';
import { storedTripSchema } from '../src/data/schema';
import type { StoredTrip } from '../src/data/types';
import tripsDocument from './fixtures/atlas';

const base = tripsDocument.trips[0] as unknown as StoredTrip;
const date = base.itinerary?.find((day) => day.date && day.events.length > 0)?.date ?? '';
const words = (et: string) => ({ et, en: et });

/** A trip whose flagged note and link are pointed at from everywhere that may point at one. */
const flagged: StoredTrip = {
  ...base,
  summary: words('Passi number X0000000'),
  budgetNote: words('Kindlustuspoliis X0000000'),
  notes: [
    { id: 'papers', title: words('Viisa'), body: words('X0000000'), days: [date] },
    { id: 'bags', title: words('Kotid'), body: words('Üks kott inimese kohta.'), days: [date] },
  ],
  resources: [
    { id: 'esta', kind: 'official', label: words('Leht'), url: 'https://esta.cbp.dhs.gov/' },
    { id: 'cafe', kind: 'navigate', label: words('Kohvik'), mapQuery: 'Kohvik' },
  ],
  meals: [
    { id: 'gone', slot: 'lunch', resourceId: 'esta', days: [date] },
    { id: 'kept', slot: 'dinner', resourceId: 'cafe', alternatives: ['esta'], days: [date] },
  ],
  budget: undefined,
  money: [{ id: 'fee', label: words('Tasu'), amount: words('10 €'), status: 'paid', resourceId: 'esta' }],
  stays: base.stays?.map((stay) => ({ ...stay, url: 'https://esta.cbp.dhs.gov/apply' })),
  itinerary: base.itinerary?.map((day) => ({
    ...day,
    events: day.events.map((event, index) => ({
      ...event,
      noteIds: day.date === date && index === 0 ? ['papers', 'bags'] : undefined,
      resourceIds: day.date === date && index === 0 ? ['esta', 'cafe'] : undefined,
    })),
  })),
};

describe('withoutPapers', () => {
  it('leaves the flagged rows and fields out, and nothing pointing at them', () => {
    const { trip, left } = withoutPapers(flagged);
    const parsed = storedTripSchema.safeParse(JSON.parse(JSON.stringify(trip)));
    expect(parsed.error?.issues).toBeUndefined();
    expect(paperWords(trip)).toEqual([]);
    expect(trip.notes?.map((note) => note.id)).toEqual(['bags']);
    expect(trip.resources?.map((resource) => resource.id)).toEqual(['cafe']);
    expect(trip.meals?.map((meal) => [meal.id, meal.alternatives])).toEqual([['kept', []]]);
    expect(JSON.stringify(trip)).not.toMatch(/X0000000|esta\.cbp/);
    expect(left).toEqual({ note: 1, link: 1, field: 2, address: 1 });
  });

  it("reads a step's, a day's and a stay's own words too, which a note in TREK may become", () => {
    const { trip, left } = withoutPapers({
      ...base,
      itinerary: base.itinerary?.map((day) => ({
        ...day,
        subtitle: words('Passi number X0000000'),
        events: day.events.map((event) => ({ ...event, label: words('Viisa X0000000'), sub: words('Passiandmed: X0000000') })),
      })),
      stays: base.stays?.map((stay) => ({
        ...stay,
        meta: words('Kindlustuspoliisinumber X0000000'),
        alert: words('Reisipass X0000000'),
        kv: [{ k: words('Pass'), v: words('passi nr X0000000') }, { k: words('Tuba'), v: words('neljane') }],
      })),
    });
    expect(storedTripSchema.safeParse(JSON.parse(JSON.stringify(trip))).error?.issues).toBeUndefined();
    expect(JSON.stringify(trip)).not.toContain('X0000000');
    expect(trip.itinerary?.length).toBe(base.itinerary?.length);
    expect(trip.stays?.[0]?.kv).toEqual([]);
    expect(Object.keys(left)).toEqual(['field']);
  });

  it("takes a step's and a stay's words together: one may name the paper and the other hold its number", () => {
    const { trip } = withoutPapers({
      ...base,
      itinerary: base.itinerary?.map((day) => ({
        ...day,
        events: day.events.map((event) => ({ ...event, label: words('Passi number'), sub: words('X0000000') })),
      })),
      stays: base.stays?.map((stay) => ({ ...stay, kv: [{ k: words('Passi number:'), v: words('') }, { k: words(''), v: words('X0000000') }] })),
    });
    expect(JSON.stringify(trip)).not.toContain('X0000000');
    expect(trip.itinerary?.find((day) => day.events.length > 0)?.events[0]?.label).toBe('…');
  });

  it('reads the notes on an expense, a meal and a thing to do, and not their names', () => {
    const number = words('Passi number X0000000');
    const { trip } = withoutPapers({
      ...flagged,
      money: [{ id: 'fee', label: words('Viisa'), amount: words('10 €'), status: 'paid', how: number }],
      meals: [{ id: 'kept', slot: 'dinner', resourceId: 'cafe', days: [date], note: number }],
      checklist: [{ id: 'form', text: words('Viisa'), note: number }],
    });
    expect(JSON.stringify(trip)).not.toContain('X0000000');
    expect([trip.money?.[0]?.label, trip.checklist?.[0]?.text]).toEqual([words('Viisa'), words('Viisa')]);
  });

  it("takes a to-do's description, and a note whose name alone says what its number is", () => {
    const number = words('K0000000');
    const { trip } = withoutPapers({
      ...base,
      checklist: [{ id: 'form', strong: words('Viisa'), text: words('Passi number K0000000') }],
      money: [{ id: 'fee', label: words('Viisa'), amount: words('10 €'), status: 'paid', how: number }],
    });
    expect(JSON.stringify(trip)).not.toContain('K0000000');
    expect([trip.checklist?.[0]?.strong, trip.money?.[0]?.label]).toEqual([words('Viisa'), words('Viisa')]);
  });

  it('takes a title that is the number, and the place name under a title it took', () => {
    const { trip } = withoutPapers({
      ...base,
      itinerary: base.itinerary?.map((day) => ({
        ...day,
        events: day.events.map((event, index) => (index === 0
          ? { ...event, label: words('K0000000'), sub: words('passi number') }
          : { ...event, label: words('Viisa taotlus'), place: { query: 'Viisa taotlus', coords: [1, 2] as const } })),
      })),
    });
    expect(storedTripSchema.safeParse(JSON.parse(JSON.stringify(trip))).error?.issues).toBeUndefined();
    expect(JSON.stringify(trip)).not.toMatch(/K0000000|Viisa taotlus/);
  });

  it("leaves no copy of a removed title in the day's subtitle or the step's links", () => {
    const { trip } = withoutPapers({
      ...base,
      resources: [{ id: 'there', kind: 'navigate', label: words('K0000000'), mapQuery: 'K0000000' }],
      meals: undefined,
      money: undefined,
      budget: undefined,
      itinerary: base.itinerary?.map((day) => ({
        ...day,
        subtitle: words('K0000000'),
        events: day.events.map((event) => ({ ...event, label: words('K0000000'), sub: words('passi number'), resourceIds: ['there'] })),
      })),
    });
    expect(storedTripSchema.safeParse(JSON.parse(JSON.stringify(trip))).error?.issues).toBeUndefined();
    expect(JSON.stringify(trip)).not.toContain('K0000000');
  });

  it('is what a plan share shows, built or read live', () => {
    const shared = planPage({ ...flagged, share: { slug: 'fixtureslug000000002', plan: true } }, 'fixtureslug000000002');
    expect(JSON.stringify(shared.trip)).not.toMatch(/X0000000|esta\.cbp/);
  });

  it('cuts an address out of a text and keeps the words around it', () => {
    const { trip } = withoutPapers({ ...base, checklist: [{ id: 'form', text: words('Täida ESTA https://esta.cbp.dhs.gov/ enne 1. maid') }] });
    expect(trip.checklist?.[0]?.text).toEqual(words('Täida ESTA enne 1. maid'));
  });

  it('drops a list that has nothing left, so the page prints no empty heading', () => {
    const { trip } = withoutPapers({ ...flagged, notes: flagged.notes?.slice(0, 1), resources: flagged.resources?.slice(0, 1), meals: flagged.meals?.slice(0, 1) });
    expect([trip.notes, trip.resources, trip.meals]).toEqual([undefined, undefined, undefined]);
  });

  it('gives back a trip with none of them as it is', () => {
    expect(withoutPapers(base)).toEqual({ trip: base, left: {} });
  });
});
