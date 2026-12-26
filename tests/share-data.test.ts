import { describe, expect, it } from 'vitest';
import { shareBlockedReason, shareableTrips, toPlanTrip, toSharedTrip } from '../src/data/share';
import { storedTripSchema, tripsDocumentSchema } from '../src/data/schema';
import { overlaySchema } from '../src/data/trek/overlay';
import type { StoredTrip } from '../src/data/types';
import tripsDocument from './fixtures/atlas';
import { planningFieldsLeft } from '../scripts/site-check';
import { sharedAsNamed } from '../scripts/trek-sources';
import { overlayJson } from './fixtures/trek';

/**
 * One fixture carrying every planning field, so a field that stops being
 * dropped shows up here rather than on a shared page. What the shared page
 * reads is `tests/memory.test.ts`'s; see the header of `src/data/share.ts`.
 */
const fixture: StoredTrip = {
  id: 'fixture',
  status: 'archived',
  coords: [0, 0],
  title: 'Fixture',
  shortTitle: 'Fixture',
  season: 'Test',
  startDate: '2025-01-01',
  nights: 2,
  summary: 'A trip carrying every planning field.',
  share: { slug: 'abcdefghijklmnop' },
  budget: [{ label: 'Flights', amount: '1000 EUR' }],
  budgetNote: 'Rough estimate',
  notes: [{ id: 'rule', title: 'Rule', body: 'The rule', days: ['2025-01-01'] }],
  checklist: [{ id: 'passport', text: 'Passport' }],
  money: [{ id: 'room', label: 'Room', amount: '222 EUR', status: 'paid', stayId: 'stay-1' }],
  meals: [
    { id: 'lunch', slot: 'lunch', resourceId: 'diner', alternatives: ['trail-alert'], days: ['2025-01-01'], time: '12:30' },
  ],
  stays: [
    {
      id: 'stay-1',
      name: 'Hotel',
      meta: 'Somewhere',
      nights: 1,
      price: '222 EUR',
      checkIn: '16:00',
      checkOut: '11:00',
      cancelBy: '2031-12-20T16:00',
      alert: 'Deposit held on arrival',
      kv: [{ k: 'Parking', v: 'Free' }],
      days: ['2025-01-01'],
    },
  ],
  itinerary: [
    {
      id: 'day-1',
      date: '2025-01-01',
      title: 'Focused day',
      transport: { title: 'Drive', rows: [{ k: 'Leg', v: '200 km' }] },
      events: [
        {
          id: 'step-1',
          time: '09:00',
          end: '12:00',
          label: 'The main thing',
          kind: 'primary',
          sub: 'Allow three hours, more if you leave late',
          // A focused day's lead row that also stops for lunch names the diner.
          resourceIds: ['park-page', 'park-tickets', 'diner'],
          noteIds: ['rule'],
        },
        { id: 'step-2', time: '12:00', label: 'Refuel', kind: 'logistics' },
        { id: 'step-3', time: '14:00', label: 'Or the other thing', kind: 'optional' },
        // A second thing the day is remembered for.
        {
          id: 'step-4',
          time: '16:00',
          place: { query: 'The viewpoint', coords: [1, 2], mode: 'walk' },
          label: 'The viewpoint on the way back',
          kind: 'logistics',
          highlight: true,
          sub: 'Ten minutes off the road',
        },
        // An alternative that was taken after all is a record like any other.
        { id: 'step-5', time: '17:00', label: 'The detour we took after all', kind: 'optional', highlight: true },
      ],
    },
    {
      id: 'day-2',
      dnum: '2',
      title: 'Legacy day',
      events: [
        { id: 'step-6', time: '10:00', label: 'Walked around' },
        { id: 'step-7', time: '15:00', label: 'And then this' },
        // No source gave this one a time.
        { id: 'step-8', label: 'Sat by the water' },
      ],
    },
  ],
  resources: [
    {
      id: 'park-page',
      kind: 'official',
      label: 'Park page',
      url: 'https://example.com/park',
      price: '20 USD',
      detail: 'Bring water',
      deadline: 'Before setting off',
      cost: 'low',
      kids: true,
      days: ['2025-01-01'],
    },
    { id: 'park-tickets', kind: 'ticket', label: 'Tickets', url: 'https://example.com/buy' },
    { id: 'diner', kind: 'info', label: 'The diner', url: 'https://example.com/diner' },
    {
      id: 'trail-alert',
      kind: 'info',
      label: 'Trail alert',
      url: 'https://example.com/alert',
      days: ['2025-01-01'],
    },
  ],
};

describe('toSharedTrip', () => {
  const shared = toSharedTrip(fixture);

  it('drops the trip-wide planning sections', () => {
    expect(shared.budget).toBeUndefined();
    expect(shared.budgetNote).toBeUndefined();
    expect(shared.notes).toBeUndefined();
    expect(shared.checklist).toBeUndefined();
    // Where we were thinking of eating is a plan, and an alternative nobody
    // took is the clearest case of one.
    expect(shared.meals).toBeUndefined();
    // What it cost and what is still owed is never a record to publish.
    expect(shared.money).toBeUndefined();
  });

  it('drops the publishing metadata itself', () => {
    expect(shared.share).toBeUndefined();
  });

  it('keeps the record fields', () => {
    expect(shared.id).toBe('fixture');
    expect(shared.title).toBe('Fixture');
    expect(shared.summary).toBe('A trip carrying every planning field.');
  });

  it('keeps a stay but not what it cost to book', () => {
    const stay = shared.stays?.[0];
    expect(stay?.name).toBe('Hotel');
    expect(stay?.checkIn).toBe('16:00');
    expect(stay?.checkOut).toBe('11:00');
    expect(stay?.price).toBeUndefined();
    expect(stay?.cancelBy).toBeUndefined();
    expect(stay?.alert).toBeUndefined();
    expect(stay?.kv).toEqual([]);
  });

  it('keeps a focused day\'s main thing and its highlights, and drops its schedule', () => {
    const day = shared.itinerary?.[0];
    expect(day?.transport).toBeUndefined();
    expect(day?.events.map((event) => event.label)).toEqual([
      'The main thing',
      'The viewpoint on the way back',
      'The detour we took after all',
    ]);
    expect(day?.events[1]?.highlight).toBe(true);
    for (const event of day?.events ?? []) expect(event.sub).toBeUndefined();
    // The rule a step binds is planning, and the notes it points at are gone.
    expect(day?.events[0]?.noteIds).toBeUndefined();
  });

  it('keeps the day and step ids, a step\'s end and the mode its place is reached by', () => {
    const day = shared.itinerary?.[0];
    expect(day?.id).toBe('day-1');
    expect(day?.events.map((event) => event.id)).toEqual(['step-1', 'step-4', 'step-5']);
    expect(day?.events[0]?.end).toBe('12:00');
    expect(day?.events[1]?.place?.mode).toBe('walk');
    expect(shared.stays?.[0]?.id).toBe('stay-1');
  });

  it('keeps the whole authored list on a day with no event roles', () => {
    expect(shared.itinerary?.[1]?.events).toHaveLength(3);
  });

  it('keeps a step without a time without one', () => {
    const step = shared.itinerary?.[1]?.events[2];
    expect(step?.label).toBe('Sat by the water');
    expect(step?.time).toBeUndefined();
    expect(storedTripSchema.safeParse(shared).success).toBe(true);
  });

  it('keeps the official page a surviving step names, and nothing else', () => {
    expect(shared.resources?.map((resource) => resource.id)).toEqual(['park-page']);
  });

  it('keeps the price at the gate but not the planning detail behind it', () => {
    const resource = shared.resources?.[0];
    expect(resource?.price).toBe('20 USD');
    expect(resource?.detail).toBeUndefined();
    expect(resource?.deadline).toBeUndefined();
    expect(resource?.cost).toBeUndefined();
    expect(resource?.kids).toBeUndefined();
    expect(resource?.days).toBeUndefined();
  });

  it('prunes a step link whose resource did not survive', () => {
    expect(shared.itinerary?.[0]?.events[0]?.resourceIds).toEqual(['park-page']);
  });

  it('drops an eatery a surviving step names, even of a record kind', () => {
    // Where we meant to eat belongs to the meal register, which is planning.
    expect(shared.resources?.some((resource) => resource.id === 'diner')).toBe(false);
  });

  it('produces a document that still validates', () => {
    expect(storedTripSchema.safeParse(JSON.parse(JSON.stringify(shared))).success).toBe(true);
  });
});

describe('a plan share', () => {
  const planned: StoredTrip = {
    ...fixture,
    share: { slug: 'abcdefghijklmnop', plan: true },
    itinerary: fixture.itinerary?.map((day) => ({ ...day, photoKey: 'a-day-photo' })),
    stays: fixture.stays?.map((stay) => ({ ...stay, photoKey: 'a-stay-photo' })),
    stops: [
      { id: 'base', shortName: 'Base', from: '2025-01-01', nights: 2, coords: [1, 2], weather: { high: 20, low: 10, wet: 0.1, basis: 'normal' }, photoKey: 'a-stop-photo' },
    ],
  };
  const plan = toPlanTrip(planned);

  it('keeps the money, the notes, the meals and the checklist', () => {
    expect(plan.budget).toEqual(fixture.budget);
    expect(plan.budgetNote).toBe(fixture.budgetNote);
    expect(plan.money).toEqual(fixture.money);
    expect(plan.notes).toEqual(fixture.notes);
    expect(plan.meals).toEqual(fixture.meals);
    expect(plan.checklist).toEqual(fixture.checklist);
  });

  it('keeps what a stay needed while booking', () => {
    const stay = plan.stays?.[0];
    expect(stay?.price).toBe('222 EUR');
    expect(stay?.cancelBy).toBe('2031-12-20T16:00');
    expect(stay?.alert).toBe('Deposit held on arrival');
    expect(stay?.kv).toEqual([{ k: 'Parking', v: 'Free' }]);
  });

  it('keeps every day in full, and every link', () => {
    expect(plan.itinerary).toEqual(planned.itinerary);
    expect(plan.itinerary?.[0]?.transport).toBeDefined();
    expect(plan.itinerary?.[0]?.events[0]?.sub).toBe('Allow three hours, more if you leave late');
    expect(plan.resources).toEqual(fixture.resources);
  });

  it('drops the publishing metadata and keeps the stock photos', () => {
    expect(plan.share).toBeUndefined();
    expect(plan.stays?.[0]?.photoKey).toBe('a-stay-photo');
    expect(plan.stops?.[0]?.photoKey).toBe('a-stop-photo');
    expect(plan.itinerary?.[0]?.photoKey).toBe('a-day-photo');
    expect(plan.stops?.[0]?.shortName).toBe('Base');
  });

  it('is what the link carries only when the trip asks for it', () => {
    expect(shareableTrips([planned], '2025-06-01')[0]?.trip).toEqual(plan);
    expect(shareableTrips([fixture], '2025-06-01')[0]?.trip).toEqual(toSharedTrip(fixture));
  });

  it('produces a document that still validates', () => {
    expect(storedTripSchema.safeParse(JSON.parse(JSON.stringify(plan))).success).toBe(true);
  });
});

describe('the places and ports a map draws, in a share', () => {
  const place = {
    query: 'Bergen Airport',
    coords: [60.29, 5.23],
    mode: 'plane',
    name: 'BGO',
    from: { query: 'Oslo Airport', coords: [60.19, 11.1], name: 'OSL' },
  } as const;
  const ports = [{ query: 'Copenhagen Airport', coords: [55.62, 12.66], mode: 'plane', name: 'CPH' }] as const;
  const flown: StoredTrip = {
    ...fixture,
    itinerary: [
      {
        id: 'fly-day',
        date: '2025-01-01',
        title: 'West',
        transport: { title: 'Tallinn to Oslo', rows: [], ports },
        events: [{ id: 'fly', label: 'The flight west', kind: 'primary', place }],
      },
    ],
  };

  it('keeps a place’s name and where its leg starts, in both shares', () => {
    expect(toSharedTrip(flown).itinerary?.[0]?.events[0]?.place).toEqual(place);
    expect(toPlanTrip(flown).itinerary?.[0]?.events[0]?.place).toEqual(place);
  });

  it('keeps the ports only in a plan share, with the rest of the transport box', () => {
    expect(toPlanTrip(flown).itinerary?.[0]?.transport?.ports).toEqual(ports);
    expect(toSharedTrip(flown).itinerary?.[0]?.transport).toBeUndefined();
    expect(JSON.stringify(toSharedTrip(flown))).not.toContain('Copenhagen Airport');
  });
});

describe('shareBlockedReason', () => {
  const upcoming: StoredTrip = { ...fixture, startDate: '2030-01-01' };

  it('blocks a trip with no share config', () => {
    const { share, ...rest } = fixture;
    expect(share).toBeDefined();
    expect(shareBlockedReason(rest, '2025-06-01')).toBe('no share config');
  });

  it('blocks a trip that has not happened yet', () => {
    expect(shareBlockedReason(upcoming, '2025-06-01')).toMatch(/not over yet/);
  });

  it('allows an upcoming trip that opted in', () => {
    const opted: StoredTrip = { ...upcoming, share: { slug: fixture.share!.slug, allowUpcoming: true } };
    expect(shareBlockedReason(opted, '2025-06-01')).toBeNull();
  });

  it('allows a trip whose last night has passed', () => {
    expect(shareBlockedReason(fixture, '2025-06-01')).toBeNull();
  });
});

describe('shareableTrips', () => {
  it('returns the slug with the filtered trip', () => {
    const shareable = shareableTrips([fixture], '2025-06-01');
    expect(shareable).toHaveLength(1);
    expect(shareable[0]?.slug).toBe('abcdefghijklmnop');
    expect(shareable[0]?.trip.budget).toBeUndefined();
  });

  it('shares exactly the trips that opted in, once they are over', () => {
    const document = tripsDocumentSchema.parse(tripsDocument);
    // Long after every trip in the atlas has ended, only opting in counts.
    const optedIn = document.trips.filter((trip) => trip.share !== undefined).map((trip) => trip.id);
    expect(optedIn.length).toBeGreaterThan(0);
    expect(shareableTrips(document.trips, '2100-01-01').map(({ trip }) => trip.id)).toEqual(optedIn);
  });
});

/** The filter has to hold for whole trips, not only for a fixture built to exercise it. */
describe('the atlas, filtered', () => {
  const document = tripsDocumentSchema.parse(tripsDocument);
  const shared = document.trips.map(toSharedTrip);

  it('leaves no planning field the share build checks for', () => {
    for (const trip of shared) expect(planningFieldsLeft(trip), trip.id).toEqual([]);
    expect(planningFieldsLeft(fixture)).toContain('price');
  });

  it('carries no planning section', () => {
    for (const trip of shared) {
      expect(trip.budget, trip.id).toBeUndefined();
      expect(trip.budgetNote, trip.id).toBeUndefined();
      expect(trip.notes, trip.id).toBeUndefined();
      expect(trip.checklist, trip.id).toBeUndefined();
      expect(trip.meals, trip.id).toBeUndefined();
      expect(trip.money, trip.id).toBeUndefined();
    }
  });

  it('carries no stay price, alert or detail row', () => {
    for (const trip of shared) {
      for (const stay of trip.stays ?? []) {
        expect(stay.price, `${trip.id}/${stay.name as string}`).toBeUndefined();
        expect(stay.cancelBy).toBeUndefined();
        expect(stay.alert).toBeUndefined();
        expect(stay.kv).toEqual([]);
      }
    }
  });

  it('carries no day schedule beyond the record', () => {
    for (const trip of shared) {
      for (const day of trip.itinerary ?? []) {
        expect(day.transport, trip.id).toBeUndefined();
        for (const event of day.events) expect(event.sub, trip.id).toBeUndefined();
      }
    }
  });

  it('carries only links that are a record', () => {
    for (const trip of shared) {
      for (const resource of trip.resources ?? []) {
        expect(['official', 'info'], `${trip.id}/${resource.id}`).toContain(resource.kind);
      }
    }
  });

  it('still validates, so no step names a link that was filtered out', () => {
    for (const trip of shared) {
      const result = storedTripSchema.safeParse(JSON.parse(JSON.stringify(trip)));
      expect(result.success, trip.id).toBe(true);
    }
  });
});

describe('the stock photos of a shared trip', () => {
  // The look-back draws its cover, so only the hero ships, for the page's og:image.
  it('drops every day photo', () => {
    const trips = tripsDocumentSchema.parse(tripsDocument).trips;
    const withDayPhotos = trips.find((trip) => trip.itinerary?.some((day) => day.photoKey));
    if (!withDayPhotos) throw new Error('no trip with day photos');
    expect(toSharedTrip(withDayPhotos).itinerary?.some((day) => 'photoKey' in day)).toBe(false);
  });

  it('keeps the hero photo and drops every stay and stop photo', () => {
    const trips = tripsDocumentSchema.parse(tripsDocument).trips;
    const withPhotos = trips.find((trip) => trip.stays?.some((stay) => stay.photoKey) && trip.stops?.some((stop) => stop.photoKey));
    if (!withPhotos) throw new Error('no trip with stay and stop photos');
    const shared = toSharedTrip(withPhotos);
    expect(shared.heroImageKey).toBe(withPhotos.heroImageKey);
    expect(shared.stays?.some((stay) => stay.photoKey)).toBeFalsy();
    expect(shared.stops?.some((stop) => stop.photoKey)).toBeFalsy();
    expect(shared.stops?.length).toBe(withPhotos.stops?.length);
  });
});

describe('the journal on a link', () => {
  const written: StoredTrip = { ...fixture, journal: [
    { id: 'j1', date: '2025-01-01', title: 'Private words', photos: ['/api/trek/immich/1b4e28ba-2fa1-11d2-883f-0016d3cca427'] },
  ] };
  const slug = 'fixtureslug000000001';

  it('is dropped, from a look-back and from a plan', () => {
    for (const plan of [false, true]) {
      const [shared] = shareableTrips([{ ...written, share: { slug, plan } }], '2026-12-16');
      expect(shared?.trip.journal).toBeUndefined();
      expect(JSON.stringify(shared)).not.toContain('Private words');
    }
  });

  it('is kept where the trip opts in, without its photos', () => {
    for (const plan of [false, true]) {
      const [shared] = shareableTrips([{ ...written, share: { slug, plan, journal: true } }], '2026-12-16');
      expect(shared?.trip.journal).toEqual([{ id: 'j1', date: '2025-01-01', title: 'Private words' }]);
    }
  });
});

describe('the share settings a site is built by', () => {
  const answered = [{ ...fixture, share: { slug: 'abcdefghijklmnop', plan: true } }, { ...fixture, id: 'not-named' }];
  const named = (share?: StoredTrip['share']) => [{ ...overlaySchema.parse(overlayJson).trips[0]!, id: 'fixture', share }];

  it('are the overlay\'s, so a share withdrawn or narrowed since the reader answered is not built as it was', () => {
    const [withdrawn] = sharedAsNamed(answered, named());
    expect(withdrawn!.share).toBeUndefined();
    expect(shareBlockedReason(withdrawn!)).not.toBeNull();
    expect(sharedAsNamed(answered, named({ slug: 'abcdefghijklmnop' })).map((trip) => trip.share)).toEqual([{ slug: 'abcdefghijklmnop' }]);
  });

  it('leave out a trip the overlay does not name', () => {
    expect(sharedAsNamed(answered, named()).map((trip) => trip.id)).toEqual(['fixture']);
  });
});
