import { beforeAll, describe, expect, it } from 'vitest';
import { loadTrips } from '../src/data/trips';
import { SCHEMA_VERSION, tripsDocumentSchema } from '../src/data/schema';
import rawDocument from './fixtures/atlas';
import type { DayCard, DayEvent, MealCard, Trip } from '../src/data/types';
import {
  currentDayIndex,
  datedTodo,
  dayResidue,
  daysForResource,
  dayTimeline,
  timelineKey,
  mealsForDay,
  moneyTodo,
  moneyWith,
  nextItemIndex,
  notesForDay,
  timelineMarks,
  openerPhoto,
  orderedEvents,
  resourceHref,
  resourcesForDay,
  rowMoney,
  stayForDay,
  stayMoney,
  stepNotes,
  stepResources,
  tripWideResources,
  weatherForDay,
} from '../src/lib/trip-resources';
import { t } from '../src/lib/i18n';
import { localIsoDate, stopById } from '../src/lib/trip-helpers';
import { legacyTrip } from './fixtures/legacy-trip';
import { dayRoute, daySegment, dayPins, tripBeds, tripKml, tripPins, tripRouteUrl, MAX_WAYPOINTS } from '../src/lib/trip-map';

let trips: readonly Trip[];

beforeAll(async () => {
  ({ trips } = await loadTrips());
});

const STATUSES = new Set(['planning', 'live', 'archived']);
const COSTS = new Set(['low', 'low-medium', 'medium', 'medium-high', 'high']);
const KINDS = new Set(['navigate', 'ticket', 'official', 'info']);

function dayOf(trip: Trip, date: string): DayCard {
  const day = trip.itinerary?.find((one) => one.date === date);
  if (!day) throw new Error(`missing day ${date}`);
  return day;
}

/** The trip with a link bound to a day and to no step. */
const withRoadPage = (trip: Trip): Trip => ({
  ...trip,
  resources: [...(trip.resources ?? []), { id: 'road-page', kind: 'info', label: 'Road conditions', url: 'https://example.com/roads', days: ['2026-12-09'] }],
});

/** A value usable as `Text`: a non-empty string or an `{ et, en }` pair. */
function isText(value: unknown): boolean {
  if (typeof value === 'string') return value.length > 0;
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as { et?: unknown }).et === 'string' &&
    typeof (value as { en?: unknown }).en === 'string'
  );
}

function isCoords(value: unknown): boolean {
  return (
    Array.isArray(value) &&
    value.length === 2 &&
    typeof value[0] === 'number' &&
    typeof value[1] === 'number'
  );
}

function tripById(id: string): Trip {
  const trip = trips.find((candidate) => candidate.id === id);
  if (!trip) throw new Error(`missing trip ${id}`);
  return trip;
}

describe('loaded trip data', () => {
  it('loads every trip of the document', () => {
    expect(trips.map((trip) => trip.id)).toEqual(rawDocument.trips.map((trip) => trip.id));
    expect(trips).toHaveLength(8);
  });

  it('every trip conforms to the shape: title, short title, season, status and a marker coord', () => {
    trips.forEach((trip) => {
      expect(isText(trip.title), `trip ${trip.id} title`).toBe(true);
      expect(isText(trip.shortTitle), `trip ${trip.id} shortTitle`).toBe(true);
      expect(isText(trip.season), `trip ${trip.id} season`).toBe(true);
      expect(STATUSES.has(trip.status), `trip ${trip.id} status enum`).toBe(true);
      expect(isCoords(trip.coords), `trip ${trip.id} coords`).toBe(true);
    });
  });

  it('every trip has a colour and a drawn motif for its cover (ADR-016)', () => {
    trips.forEach((trip) => {
      expect(trip.color, `trip ${trip.id} color`).toMatch(/^#[0-9a-f]{6}$/i);
      expect(trip.heroArt, `trip ${trip.id} heroArt`).toBeTruthy();
    });
  });

  it('every day has an ISO date, and none carries the dateless labels', () => {
    trips.forEach((trip) => {
      trip.itinerary?.forEach((day, i) => {
        expect(day.date, `trip ${trip.id} day ${String(i)}`).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(day, `trip ${trip.id} day ${String(i)}`).not.toHaveProperty('dnum');
      });
    });
  });

  it('a short trip by car is fully populated and bilingual', () => {
    const baltics = tripById('baltikum-2026');

    expect(baltics.itinerary?.length).toBe(3);
    expect(baltics.stays?.length).toBe(1);
    expect(baltics.resources?.length).toBeGreaterThan(0);
    expect(baltics.budget?.length).toBeGreaterThan(0);

    // Authored bilingually: both locales present and distinct.
    if (typeof baltics.title === 'string') throw new Error('expected the title to be bilingual');
    expect(baltics.title.et.length).toBeGreaterThan(0);
    expect(baltics.title.en.length).toBeGreaterThan(0);
    expect(baltics.title.et).not.toBe(baltics.title.en);

    expect(typeof tripById('kreeta-2025').heroImage).toBe('string');
  });

  it('Lapland is on the roadbook: dated days, one lead row each, beds and a routed line', () => {
    const lapland = tripById('lapland-2026');
    expect(lapland.mapPlaces).toBeUndefined();
    lapland.itinerary?.forEach((day) => {
      expect(day.date).toMatch(/^2026-12-\d{2}$/);
      expect(day.events.filter((event) => event.kind === 'primary'), day.date).toHaveLength(1);
    });
    lapland.stays?.forEach((stay) => {
      expect(stay.coords, stay.id).toBeDefined();
      expect(stay.days?.length, stay.id).toBeGreaterThan(0);
    });
    // The polyline comes from `npm run route`; the days of the ferry and the train have no drive.
    expect(lapland.routeCoordinates?.length).toBeGreaterThan(100);
    expect(Object.keys(lapland.routeDaySpans ?? {})).toEqual([
      '2026-12-06', '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11',
    ]);
    expect(currentDayIndex(lapland, '2026-12-06')).toBe(1);
  });

  it('an old trip has dated days and no event roles', () => {
    const prague = tripById('praha-2024');
    expect(prague.itinerary?.length).toBeGreaterThan(0);
    prague.itinerary?.forEach((day) => {
      expect(day.date).toBeDefined();
      expect(day.events.every((event) => event.kind === undefined)).toBe(true);
    });
  });

  it('joins a step to its link on an undated day as well', () => {
    const event = { id: 'park-step', time: 'päev', label: 'Park', resourceIds: ['park'] };
    const day = { id: 'day-one', dnum: '01', title: 'Day', events: [event] };
    const trip = {
      ...legacyTrip,
      itinerary: [day],
      resources: [{ id: 'park', kind: 'official' as const, label: 'Park', url: 'https://example.com' }],
    };
    expect(stepResources(trip, event).map((resource) => resource.id)).toEqual(['park']);
    expect(resourcesForDay(trip, day).map((resource) => resource.id)).toEqual(['park']);
  });

  it('a road trip renders its own itinerary, map and resource registry', () => {
    const norway = tripById('norra-2025');

    expect(norway.itinerary?.length).toBe(8);
    expect(norway.stays?.length).toBe(5);
    expect(norway.resources?.length).toBeGreaterThan(0);
    expect(norway.stops?.length).toBeGreaterThan(0);
    // The map is drawn from the day plan; there is no second list of places.
    expect(norway.mapPlaces).toBeUndefined();
    expect(tripPins(norway).length).toBeGreaterThan(15);

    // Large route polyline resolved from routeKey via the asset registry.
    expect(norway.routeCoordinates?.length).toBeGreaterThan(100);

    // Hero + every lodging photo resolved to a bundled URL.
    expect(typeof norway.heroImage).toBe('string');
    norway.stays?.forEach((stay) => {
      expect(typeof stay.photo).toBe('string');
    });

    // Its content is authored bilingually rather than as English keys.
    expect(typeof norway.title).not.toBe('string');

    // Focused days have exactly one main event; practical and optional rows stay secondary.
    norway.itinerary?.forEach((day) => {
      expect(
        day.events.filter((event) => event.kind === 'primary'),
        `day ${day.date ?? '?'} primary event`,
      ).toHaveLength(1);
      expect(day.events.every((event) => event.kind !== undefined)).toBe(true);
    });
  });

  it('every resource is reachable and every cross-reference lands on a real day', () => {
    trips.forEach((trip) => {
      const dates = new Set(trip.itinerary?.map((day) => day.date).filter(Boolean));
      const check = (days: readonly string[] | undefined, what: string) => {
        days?.forEach((day) => {
          expect(dates.has(day), `${trip.id} ${what} points at unknown day ${day}`).toBe(true);
        });
      };
      trip.resources?.forEach((resource) => {
        expect(KINDS.has(resource.kind), `kind ${resource.kind}`).toBe(true);
        expect(Boolean(resource.url ?? resource.mapQuery), `resource ${resource.id} target`).toBe(true);
        expect(resourceHref(resource).startsWith('http')).toBe(true);
        if (resource.cost) expect(COSTS.has(resource.cost), `cost ${resource.cost}`).toBe(true);
        check(resource.days, `resource ${resource.id}`);
      });
      trip.stays?.forEach((stay, i) => { check(stay.days, `stay ${String(i)}`); });
      trip.notes?.forEach((note, i) => { check(note.days, `note ${String(i)}`); });
      trip.meals?.forEach((meal) => { check(meal.days, `meal ${meal.resourceId}`); });
    });
  });

  it('resource ids are unique within a trip, so a day link resolves to one thing', () => {
    trips.forEach((trip) => {
      const ids = trip.resources?.map((resource) => resource.id) ?? [];
      expect(new Set(ids).size, `trip ${trip.id} duplicate resource ids`).toBe(ids.length);
    });
  });

  it('the loader resolves every asset key: no stored *Key fields leak through', () => {
    trips.forEach((trip) => {
      expect('heroImageKey' in trip, `trip ${trip.id} leaks heroImageKey`).toBe(false);
      expect('routeKey' in trip, `trip ${trip.id} leaks routeKey`).toBe(false);
      expect('share' in trip, `trip ${trip.id} leaks share`).toBe(false);
      trip.stays?.forEach((stay, i) => {
        expect('photoKey' in stay, `trip ${trip.id} stay ${i} leaks photoKey`).toBe(false);
      });
      trip.stops?.forEach((stop, i) => {
        expect('photoKey' in stop, `trip ${trip.id} stop ${i} leaks photoKey`).toBe(false);
      });
      trip.itinerary?.forEach((day) => {
        expect('photoKey' in day, `trip ${trip.id} day ${day.id} leaks photoKey`).toBe(false);
      });
    });
  });
});

describe('day-scoped views of the shared registries', () => {
  it('pulls the tickets, notes and stay that belong to a given day', () => {
    const lapland = tripById('lapland-2026');
    const leviDay = dayOf(lapland, '2026-12-09');

    const ids = resourcesForDay(lapland, leviDay).map((resource) => resource.id);
    expect(ids).toContain('santa-post');
    expect(ids).toContain('water-world');
    // A resource belonging to another day must not leak in.
    expect(ids).not.toContain('arktikum');

    expect(stayForDay(lapland, leviDay)?.id).toBe('levi-hotel-spa');
    // Arrival day: the Levi stay's own paperwork belongs here.
    expect(stayForDay(lapland, leviDay)?.days?.[0]).toBe('2026-12-09');
  });

  it('surfaces a rule against every day it governs, from the one note', () => {
    const lapland = tripById('lapland-2026');
    for (const date of ['2026-12-06', '2026-12-09', '2026-12-11']) {
      expect(notesForDay(lapland, dayOf(lapland, date)).map((note) => t(note.title, 'et'))).toContain('Talvel roolis');
    }
  });

  it('keeps a rule bound to a step off the day as a whole', () => {
    const rome = tripById('rooma-2027');
    const day = rome.itinerary?.find((one) => one.events.some((event) => event.noteIds?.includes('church-dress')));
    const church = day?.events.find((event) => event.noteIds?.includes('church-dress'));
    if (!day || !church) throw new Error('no step with a rule');
    expect(stepNotes(rome, church).map((note) => note.id)).toEqual(['church-dress']);
    expect(notesForDay(rome, day).some((note) => note.id === 'church-dress')).toBe(false);
  });

  it('takes weather from the base the day is spent at, not the one it sleeps at', () => {
    const stored = tripById('lapland-2026');
    const lapland: Trip = {
      ...stored,
      itinerary: stored.itinerary?.map((day) => (day.date === '2026-12-11' ? { ...day, weatherStopId: 'levi' } : day)),
    };
    expect(weatherForDay(lapland, dayOf(lapland, '2026-12-07'))?.high).toBe(stopById(lapland, 'rovaniemi')?.weather.high);

    // Slept on the night train south, but driven from the fells, so the day
    // names its own base and comes out colder.
    const lastDrive = dayOf(lapland, '2026-12-11');
    expect(lastDrive.stopId).toBe('train-south');
    expect(lastDrive.weatherStopId).toBe('levi');
    const fells = weatherForDay(lapland, lastDrive);
    const bed = stopById(lapland, 'train-south')?.weather;
    expect(fells?.high).toBe(stopById(lapland, 'levi')?.weather.high);
    expect(bed && fells && fells.high).toBeLessThan(bed?.high ?? NaN);
  });

  it('carries measured weather, not prose', () => {
    for (const trip of trips) {
      for (const stop of trip.stops ?? []) {
        const weather = stop.weather;
        expect(Number.isFinite(weather.high), `${trip.id}/${stop.id} high`).toBe(true);
        expect(weather.high, `${trip.id}/${stop.id} high over low`).toBeGreaterThanOrEqual(weather.low);
        expect(weather.wet, `${trip.id}/${stop.id} wet share`).toBeGreaterThanOrEqual(0);
        expect(weather.wet, `${trip.id}/${stop.id} wet share`).toBeLessThanOrEqual(1);
        // An average has to say which years it averaged; a measurement does not.
        if (weather.basis === 'normal') expect(weather.years, `${trip.id}/${stop.id} years`).toBeTruthy();
        if (weather.forecastUrl !== undefined) expect(weather.forecastUrl, `${trip.id}/${stop.id} forecast`).toMatch(/^https:\/\//);
      }
      // A day may borrow another base's weather, but only a base that exists.
      for (const day of trip.itinerary ?? []) {
        if (!day.weatherStopId) continue;
        expect(stopById(trip, day.weatherStopId), `${trip.id}/${day.date ?? ''}`).toBeDefined();
      }
    }
  });

  it('puts a focused day in clock order, and leaves a legacy day as authored', () => {
    const lapland = tripById('lapland-2026');
    const day = dayOf(lapland, '2026-12-09');
    // Authored out of order, it still reads by the clock.
    const shuffled = { ...day, events: day.events.toReversed() };
    expect(orderedEvents(shuffled).map((event) => t(event.time, 'et'))).toEqual([
      '09:00', '11:30', '~12:00', '~14:00', '~15:00', '16:00',
    ]);

    // A legacy day's times are words ("hommik", "õhtu"), so it keeps the
    // order it was authored in.
    const multi = (legacyTrip.itinerary ?? []).filter((one) => one.events.length > 1);
    expect(multi.length).toBeGreaterThan(0);
    for (const one of multi) {
      expect(orderedEvents(one)).toEqual(one.events);
    }
  });

  it('leaves a step with no clock behind the one it was authored after', () => {
    const day = dayOf(tripById('lapland-2026'), '2026-12-09');
    const step = (id: string, time?: string, night?: boolean): DayEvent => ({ id, label: id, time, night, kind: 'primary' });
    const ids = (...events: DayEvent[]) => orderedEvents({ ...day, events }).map((event) => event.id);
    expect(ids(step('a', '09:35'), step('untimed'), step('b', '16:00'))).toEqual(['a', 'untimed', 'b']);
    // It moves with that step, wherever the clock takes it, and one written first stays first.
    expect(ids(step('first'), step('late', '16:00'), step('after'), step('early', '09:00'))).toEqual(['first', 'early', 'late', 'after']);
    // A night row's hour is not the day's.
    expect(ids(step('a', '09:00'), step('night', '01:00', true), step('untimed'), step('b', '16:00'))).toEqual(['a', 'untimed', 'b', 'night']);
  });

  it('binds a link to the step that needs it, and never renders it twice on a day', () => {
    const lapland = withRoadPage(tripById('lapland-2026'));
    const day = dayOf(lapland, '2026-12-09');

    // The navigation hangs off the lunch step, not off the day.
    const lunch = day.events.find((event) => event.resourceIds?.includes('eat-abc-kittila'));
    expect(lunch?.kind).toBe('logistics');
    expect(stepResources(lapland, lunch!)[0]?.kind).toBe('navigate');

    // Everything the day touches, once each, and the residue is what no step took.
    const all = resourcesForDay(lapland, day).map((resource) => resource.id);
    expect(all).toEqual([...new Set(all)]);
    expect(dayResidue(lapland, day).map((resource) => resource.id)).toEqual(['road-page']);
    expect(dayResidue(lapland, dayOf(lapland, '2026-12-07'))).toEqual([]);
  });

  it('cites a resource on every day that reaches it, by either binding', () => {
    const base = tripById('lapland-2026');
    const found = base.resources?.find((resource) => resource.id === 'santa-post');
    if (!found) throw new Error('missing resource');
    // Bound to one day directly and carried by a step on another.
    const post = { ...found, days: ['2026-12-08'] };
    const lapland = {
      ...base,
      resources: base.resources?.map((resource) => (resource.id === post.id ? post : resource)),
    };
    expect(daysForResource(lapland, post)).toEqual(['2026-12-08', '2026-12-09']);
    // Only what belongs to no day at all reaches the trip-wide shelf.
    expect(tripWideResources(lapland).map((resource) => resource.id)).toEqual(['levi-hotel-spa', 'schv']);
  });

  it('puts the meals on the timeline without inventing a time', () => {
    const lapland = tripById('lapland-2026');
    const shape = (date: string, trip = lapland) =>
      dayTimeline(trip, dayOf(trip, date)).map((item) =>
        item.kind === 'meal'
          ? `${item.meal.time ?? '-'} ${item.meal.slot}`
          : `${t(item.event.time, 'et')}${
              item.meal ? ` +${item.meal.slot}` : ''
            }`,
      );

    // Lunch rides in the shop stop that names its pick; a time from the record
    // shows, breakfast goes first and an untimed shop run last.
    expect(shape('2026-12-07')).toEqual([
      '07:30 breakfast', '09:25', '10:00', '13:15 +lunch', '18:30 dinner', '- supplies',
    ]);
    // An untimed dinner takes its slot's place, after the 16:00 row.
    expect(shape('2026-12-06')).toEqual(['07:20', '07:40', '08:00', '08:30 breakfast', '11:00', '12:00', '16:00', '- dinner']);
    // A dinner sharing the lunch's pick still gets a row of its own: a step
    // carries one meal.
    const shared = {
      ...lapland,
      meals: (lapland.meals ?? []).map((meal) =>
        meal.slot === 'dinner' && meal.days.includes('2026-12-07')
          ? { id: meal.id, slot: meal.slot, days: meal.days, resourceId: 'eat-hesburger-citymarket' }
          : meal,
      ),
    };
    expect(
      dayTimeline(shared, dayOf(shared, '2026-12-07'))
        .filter((item) => item.meal?.slot === 'dinner')
        .map((item) => item.kind),
    ).toEqual(['meal']);

    // Every meal of the day appears exactly once, inside a step or on its own.
    for (const d of lapland.itinerary ?? []) {
      const shown = dayTimeline(lapland, d).flatMap((item) => (item.meal ? [item.meal] : []));
      expect(shown.toSorted((a, b) => a.slot.localeCompare(b.slot))).toEqual(
        mealsForDay(lapland, d).toSorted((a, b) => a.slot.localeCompare(b.slot)),
      );
    }

    // And a place the register eats at is cited on that day, not trip-wide.
    const nili = lapland.resources?.find((resource) => resource.id === 'eat-nili');
    expect(daysForResource(lapland, nili!)).toEqual(['2026-12-07']);
    expect(tripWideResources(lapland).map((resource) => resource.id)).toEqual(['levi-hotel-spa', 'schv']);
  });

  it('keeps breakfast first on a day whose first step has no clock', () => {
    const day = dayOf(tripById('lapland-2026'), '2026-12-09');
    const step = (id: string, time?: string): DayEvent => ({ id, label: id, time, kind: 'primary' });
    const trip = { ...tripById('lapland-2026'), meals: [{ id: 'early', slot: 'breakfast', resourceId: 'cafe', days: ['2026-12-09'] } satisfies MealCard] };
    const rows = dayTimeline(trip, { ...day, events: [step('untimed'), step('a', '09:00')] });
    expect(rows.map(timelineKey)).toEqual(['meal-early', 'step-untimed', 'step-a']);
  });

  it('merges meals by the clock and leaves the steps where they were', () => {
    const meal = (slot: MealCard['slot'], resourceId: string, time?: string): MealCard => ({
      id: `${slot}-${resourceId}`,
      slot,
      resourceId,
      days: ['2026-01-01'],
      ...(time ? { time } : {}),
    });
    const day: DayCard = {
      id: 'day-a',
      date: '2026-01-01',
      title: 'a',
      events: [
        { id: 'drive', time: '09:00', label: 'drive', kind: 'logistics' },
        { id: 'diner', time: '12:00', label: 'diner stop', kind: 'primary', resourceIds: ['diner'] },
        { id: 'show', time: '18:00', label: 'show', kind: 'logistics' },
        { id: 'sleep', time: 'öö', label: 'sleep', kind: 'logistics', night: true },
      ],
    };
    const trip = (meals: readonly MealCard[]) =>
      ({ ...tripById('lapland-2026'), itinerary: [day], meals }) as Trip;
    const labels = (meals: readonly MealCard[]) =>
      dayTimeline(trip(meals), day).map((item) =>
        item.kind === 'meal' ? `meal ${item.meal.slot}` : `${item.event.label as string}${item.meal ? '+' : ''}`,
      );

    expect(labels([])).toEqual(['drive', 'diner stop', 'show', 'sleep']);
    // Two meals with one pick: the earlier slot rides in the step.
    expect(labels([meal('dinner', 'diner'), meal('lunch', 'diner')])).toEqual([
      'drive', 'diner stop+', 'show', 'meal dinner', 'sleep',
    ]);
    // A timed meal sorts by its time, after a step at the same minute; the
    // breakfast goes first, the shop run before the night.
    expect(labels([meal('supplies', 'shop'), meal('dinner', 'grill', '18:00'), meal('breakfast', 'cafe')])).toEqual([
      'meal breakfast', 'drive', 'diner stop', 'show', 'meal dinner', 'meal supplies', 'sleep',
    ]);

    // A step whose time cannot be read pulls no meal ahead of it.
    const evening: DayCard = {
      ...day,
      events: [day.events[0]!, { id: 'walk', time: 'Õhtul', label: 'walk', kind: 'logistics' }, day.events[3]!],
    };
    expect(
      dayTimeline({ ...trip([meal('dinner', 'grill', '21:00')]), itinerary: [evening] }, evening).map((item) =>
        item.kind === 'meal' ? 'meal' : (item.event.label as string),
      ),
    ).toEqual(['drive', 'walk', 'meal', 'sleep']);

    // Where today stands: behind only once the hour, or an untimed meal's
    // slot, has gone. After the last timed step an untimed dinner is still
    // ahead until six, and the night row is never behind.
    const marked = dayTimeline(trip([meal('dinner', 'grill')]), day);
    expect(timelineMarks(marked, 6 * 60)).toEqual(['next', undefined, undefined, undefined, undefined]);
    expect(timelineMarks(marked, 13 * 60)).toEqual(['past', 'past', 'next', undefined, undefined]);
    expect(timelineMarks(marked, 22 * 60)).toEqual(['past', 'past', 'past', 'past', undefined]);
    const lateDay: DayCard = { ...day, events: day.events.slice(0, 2).concat(day.events[3]!) };
    expect(timelineMarks(dayTimeline({ ...trip([meal('dinner', 'grill')]), itinerary: [lateDay] }, lateDay), 16 * 60))
      .toEqual(['past', 'past', undefined, undefined]);

    // The next row can be a meal with a time of its own, never an untimed one.
    const items = dayTimeline(trip([meal('lunch', 'cafe', '13:00'), meal('dinner', 'grill')]), day);
    expect(items[nextItemIndex(items, 12 * 60 + 30)]).toMatchObject({ kind: 'meal', meal: { slot: 'lunch' } });
    expect(items[nextItemIndex(items, 17 * 60)]).toMatchObject({ kind: 'event', event: { label: 'show' } });
    expect(nextItemIndex(items, 20 * 60)).toBe(-1);
  });

  it('answers what is still to pay from the one money register', () => {
    const stored = tripById('lapland-2026');
    // A stay paid in advance keeps a deposit too.
    const lapland: Trip = {
      ...stored,
      money: [...(stored.money ?? []), { id: 'mo-levi-deposit', label: 'Deposit', amount: '100 €', status: 'deposit', stayId: 'levi-hotel-spa' }],
    };
    // On 25 November: every due item by date, and the one free cancellation
    // still open, on the day it runs out.
    const todo = moneyTodo(lapland, '2026-11-25');
    const dates = todo.map((entry) => entry.date ?? '-');
    expect(dates).toEqual(dates.toSorted());
    expect(todo.filter((entry) => entry.kind === 'cancel').map((entry) => entry.kind === 'cancel' && entry.stay.id))
      .toEqual(['levi-hotel-spa']);
    expect(todo.find((entry) => entry.kind === 'cancel')).toMatchObject({ date: '2026-12-02' });
    const water = todo.find((entry) => entry.kind === 'due' && entry.item.id === 'mo-water');
    expect(water?.date).toBe('2026-12-09');
    // A deadline with a clock time carries it.
    const timed: Trip = { ...lapland, stays: lapland.stays?.map((stay) => ({ ...stay, cancelBy: '2026-12-02T23:59' })) };
    expect(moneyTodo(timed, '2026-11-25').find((entry) => entry.kind === 'cancel')).toMatchObject({ date: '2026-12-02', time: '23:59' });
    // A stay that has a register keeps its sums there, not in `price`.
    for (const stay of lapland.stays ?? []) {
      expect(stay.price, stay.id).toBeUndefined();
      expect(stay.cancelBy, stay.id).toBeDefined();
      expect(stayMoney(lapland, stay).length, stay.id).toBeGreaterThan(0);
      expect(stay.kv.some((row) => t(row.k, 'et') === 'Tühistamine')).toBe(false);
    }
    expect(moneyWith(lapland, 'deposit').map((item) => item.stayId)).toEqual([undefined, 'levi-hotel-spa']);
    // After the trip nothing is left to cancel.
    expect(moneyTodo(lapland, '2026-12-13').every((entry) => entry.kind === 'due')).toBe(true);
  });

  it('says a sum to pay is past its date once the day has gone, and only then', () => {
    const lapland = tripById('lapland-2026');
    const water = (today: string) => {
      const entry = moneyTodo(lapland, today).find((e) => e.kind === 'due' && e.item.id === 'mo-water');
      return entry?.kind === 'due' ? entry.overdue : undefined;
    };
    // The water park is dated the 9th.
    expect(water('2026-12-08')).toBe(false);
    expect(water('2026-12-09')).toBe(false);
    expect(water('2026-12-10')).toBe(true);
    // A sum with no date has no date to be past, and a cancel entry no flag.
    const undated: Trip = {
      ...lapland,
      money: lapland.money?.map((item) => (item.id === 'mo-water' ? { ...item, date: undefined } : item)),
    };
    const entry = moneyTodo(undated, '2027-01-01').find((e) => e.kind === 'due' && e.item.id === 'mo-water');
    expect(entry).toMatchObject({ kind: 'due', overdue: false });
    expect(moneyTodo(lapland, '2026-11-25').find((e) => e.kind === 'cancel')).not.toHaveProperty('overdue');
  });

  it('lists a budget row\'s sums in its sheet, and keeps only the dated ones in what is to pay', () => {
    // The flight home as it stands before it is bought: due, with no date.
    const stored = tripById('rooma-2027');
    const rome: Trip = {
      ...stored,
      money: stored.money?.map((item) => (item.id === 'mo-flight-home' ? { ...item, status: 'due' as const, date: undefined } : item)),
    };
    const lodging = rome.budget?.find((row) => row.moneyIds?.includes('mo-hotel'));
    if (!lodging) throw new Error('no lodging row');
    expect(rowMoney(rome, lodging).map((item) => item.id)).toEqual(lodging.moneyIds);
    const todo = datedTodo(rome, '2026-12-10');
    // The flights still to buy have no date: their row's sheet has them.
    expect(todo.some((entry) => entry.kind === 'due' && entry.item.id === 'mo-flight-home')).toBe(false);
    expect(todo.every((entry) => entry.date !== undefined)).toBe(true);
    // A sum with no date and no row stays in the list, or nothing would show it.
    const loose: Trip = { ...rome, budget: rome.budget?.map((row) => ({ ...row, moneyIds: undefined })) };
    expect(datedTodo(loose, '2026-12-10').some((entry) => entry.kind === 'due' && entry.item.id === 'mo-flight-home')).toBe(true);
  });

  it('keeps a legacy day as authored', () => {
    for (const d of legacyTrip.itinerary ?? []) {
      expect(dayTimeline(legacyTrip, d).map((item) => (item.kind === 'event' ? item.event : null))).toEqual(d.events);
    }
  });

  it('points every meal at a place the registry actually holds', () => {
    for (const trip of trips) {
      const known = new Set((trip.resources ?? []).map((resource) => resource.id));
      for (const meal of trip.meals ?? []) {
        for (const id of [meal.resourceId, ...(meal.alternatives ?? [])]) {
          expect(known.has(id), `${trip.id} ${id}`).toBe(true);
        }
        // A meal that names no day would render nowhere and be edited forever.
        expect(meal.days.length, `${trip.id} ${meal.resourceId}`).toBeGreaterThan(0);
      }
    }
  });

  it('leaves no registry link retyped into an event', () => {
    for (const trip of trips) {
      for (const day of trip.itinerary ?? []) {
        for (const event of day.events) {
          expect(event, `${trip.id} ${day.date ?? ''}`).not.toHaveProperty('link');
          for (const id of event.resourceIds ?? []) {
            expect(trip.resources?.some((resource) => resource.id === id), id).toBe(true);
          }
        }
      }
    }
  });

  it('finds today only when today is one of the itinerary days', () => {
    const lapland = tripById('lapland-2026');
    expect(currentDayIndex(lapland, '2026-12-12')).toBe(7);
    expect(currentDayIndex(lapland, '2026-12-05')).toBe(0);
    expect(currentDayIndex(lapland, '2026-09-05')).toBe(-1);
    expect(currentDayIndex(lapland, '2027-01-01')).toBe(-1);
    // A legacy trip has no ISO dates, so it never has a "today".
    expect(currentDayIndex(legacyTrip, legacyTrip.startDate)).toBe(-1);
  });

  it('points at the next step that is a plan, not an alternative or the night', () => {
    const at = (time: string, kind?: 'primary' | 'logistics' | 'optional', night?: boolean) => ({
      id: `at-${time}`,
      time,
      label: time,
      ...(kind ? { kind } : {}),
      ...(night ? { night } : {}),
    });
    const rows = (...events: ReturnType<typeof at>[]) => events.map((event) => ({ kind: 'event' as const, event }));
    const items = rows(
      at('08:45', 'logistics'),
      at('09:30', 'optional'),
      at('09:45', 'primary'),
      at('~15:00', 'logistics'),
      at('öö', 'logistics', true),
    );
    // Before the day starts, the first step.
    expect(nextItemIndex(items, 6 * 60)).toBe(0);
    // A step that started under a quarter of an hour ago is still the one.
    expect(nextItemIndex(items, 8 * 60 + 55)).toBe(0);
    // An optional row at the current time is skipped for the planned one.
    expect(nextItemIndex(items, 9 * 60 + 20)).toBe(2);
    // A "~" time still reads, and a night row is never next.
    expect(nextItemIndex(items, 12 * 60)).toBe(3);
    expect(nextItemIndex(items, 20 * 60)).toBe(-1);
    // A legacy day with words for times has nothing to point at.
    expect(nextItemIndex(rows(at('hommik'), at('õhtu')), 0)).toBe(-1);
  });

  it('takes today from the local calendar, not from UTC', () => {
    // Late evening local time is already the next day in UTC for any zone
    // west of it; the day on the phone is the one the travellers are in.
    expect(localIsoDate(new Date(2031, 8, 3, 23, 30))).toBe('2031-09-03');
    expect(localIsoDate(new Date(2026, 0, 1, 0, 5))).toBe('2026-01-01');
  });
});

describe('schema validation', () => {
  const minimalTrip = {
    id: 'x',
    status: 'planning',
    coords: [1, 2],
    title: { et: 'a', en: 'a' },
    shortTitle: 'a',
    season: 'a',
    startDate: '2026-01-01',
    nights: 1,
    summary: 'a',
  };

  it('refuses a key it does not name, at any depth, instead of dropping it', () => {
    const doc = (trip: object) => ({ schemaVersion: SCHEMA_VERSION, trips: [trip] });
    expect(tripsDocumentSchema.safeParse(doc(minimalTrip)).success).toBe(true);
    expect(tripsDocumentSchema.safeParse(doc({ ...minimalTrip, region: undefined, foo: 1 })).success).toBe(false);
    const real = rawDocument.trips.find((trip) => (trip.stops?.length ?? 0) > 0);
    if (real?.stops === undefined) throw new Error('no trip with stops');
    expect(tripsDocumentSchema.safeParse(doc(real)).success).toBe(true);
    const stops = real.stops.map((stop, i) => (i === 0 ? { ...stop, foo: 1 } : stop));
    expect(tripsDocumentSchema.safeParse(doc({ ...real, stops })).success).toBe(false);
  });

  it('refuses a budget row that names an unknown sum, or a sum another row has', () => {
    const doc = (trip: object) => ({ schemaVersion: SCHEMA_VERSION, trips: [{ ...minimalTrip, ...trip }] });
    const money = [{ id: 'flight', label: 'Flight', amount: '100 €', status: 'paid' }];
    const messages = (budget: object[]) =>
      tripsDocumentSchema.safeParse(doc({ money, budget })).error?.issues.map((issue) => issue.message) ?? [];
    expect(messages([{ label: 'Flights', amount: '100 €', moneyIds: ['flight'] }])).toEqual([]);
    expect(messages([{ label: 'Flights', amount: '100 €', moneyIds: ['ferry'] }])).toEqual(['unknown money id "ferry"']);
    expect(messages([
      { label: 'Flights', amount: '100 €', moneyIds: ['flight'] },
      { label: 'Travel', amount: '100 €', moneyIds: ['flight'] },
    ])).toEqual(['money "flight" is already in budget row 0']);
    expect(messages([{ label: 'Flights', amount: '100 €', moneyIds: ['flight', 'flight'] }])).toEqual(['money "flight" is listed twice in this row']);
    expect(messages([{ label: 'Total', amount: '100 €', total: true, moneyIds: ['flight'] }])).toEqual(['the total row lists no sums']);
  });

  it('accepts a minimal valid document', () => {
    const doc = { schemaVersion: SCHEMA_VERSION, trips: [minimalTrip] };
    expect(tripsDocumentSchema.safeParse(doc).success).toBe(true);
  });

  it('rejects an out-of-range status enum', () => {
    const doc = { schemaVersion: SCHEMA_VERSION, trips: [{ ...minimalTrip, status: 'Planning' }] };
    expect(tripsDocumentSchema.safeParse(doc).success).toBe(false);
  });

  it('rejects a wrong schemaVersion', () => {
    expect(tripsDocumentSchema.safeParse({ schemaVersion: 999, trips: [] }).success).toBe(false);
  });

  it('rejects a trip missing required fields', () => {
    const doc = { schemaVersion: SCHEMA_VERSION, trips: [{ id: 'x', status: 'planning' }] };
    expect(tripsDocumentSchema.safeParse(doc).success).toBe(false);
  });

  it('takes a highlight only beside a main thing, never on it', () => {
    const withEvents = (events: unknown) => ({
      schemaVersion: SCHEMA_VERSION,
      trips: [{ ...minimalTrip, itinerary: [{ id: 'd1', date: '2026-01-01', title: 'a', events }] }],
    });
    const main = { id: 's1', time: '10:00', label: 'main', kind: 'primary' };
    const ok = [
      main,
      { id: 's2', time: '12:00', label: 'also', kind: 'logistics', highlight: true },
      { id: 's3', time: '14:00', label: 'and the detour', kind: 'optional', highlight: true },
    ];
    expect(tripsDocumentSchema.safeParse(withEvents(ok)).success).toBe(true);
    // The main thing is one already.
    expect(tripsDocumentSchema.safeParse(withEvents([{ ...main, highlight: true }])).success).toBe(false);
    // A day without roles keeps every row in recap, so the mark means nothing there.
    expect(
      tripsDocumentSchema.safeParse(withEvents([{ id: 's1', time: '10:00', label: 'a walk', highlight: true }])).success,
    ).toBe(false);
  });

  describe('ids and step times (v21)', () => {
    const day = (events: unknown[], id = 'd1') => ({ id, date: '2026-01-01', title: 'a', events });
    const withDays = (...days: unknown[]) => ({
      schemaVersion: SCHEMA_VERSION,
      trips: [{ ...minimalTrip, itinerary: days }],
    });
    const withStep = (step: Record<string, unknown>) =>
      withDays(day([{ id: 's1', time: '09:00', label: 'a', ...step }]));
    const ok = (doc: unknown) => tripsDocumentSchema.safeParse(doc).success;

    it('needs an id on every entity', () => {
      expect(ok(withDays(day([{ id: 's1', time: '09:00', label: 'a' }])))).toBe(true);
      expect(ok(withDays(day([{ time: '09:00', label: 'a' }])))).toBe(false);
      expect(ok(withDays({ date: '2026-01-01', title: 'a', events: [] }))).toBe(false);
      const trip = (key: string, row: object) => ({
        schemaVersion: SCHEMA_VERSION,
        trips: [{ ...minimalTrip, [key]: [row] }],
      });
      expect(ok(trip('stays', { name: 'Inn', meta: 'a', kv: [] }))).toBe(false);
      expect(ok(trip('stays', { id: 'inn', name: 'Inn', meta: 'a', kv: [] }))).toBe(true);
      expect(ok(trip('notes', { title: 'a', body: 'b' }))).toBe(false);
      expect(ok(trip('checklist', { text: 'Passport' }))).toBe(false);
      expect(ok(trip('checklist', { id: 'passport', text: 'Passport' }))).toBe(true);
    });

    it('takes a generated or kebab-case id and refuses the rest', () => {
      for (const id of ['k3x9a0qz', 'fell-hike']) expect(ok(withDays(day([], id)))).toBe(true);
      for (const id of ['', 'Fell', 'fell_hike', 'fell--hike', 'a'.repeat(65)]) expect(ok(withDays(day([], id)))).toBe(false);
    });

    it('refuses a duplicate id within a kind and allows one id on two kinds', () => {
      expect(ok(withDays(day([], 'a'), day([], 'a')))).toBe(false);
      // Steps are unique across the trip, not per day.
      const step = (id: string) => ({ id, time: '09:00', label: 'a' });
      expect(ok(withDays(day([step('s1')], 'a'), day([step('s1')], 'b')))).toBe(false);
      expect(ok(withDays(day([step('s1')], 'a'), day([step('s2')], 'b')))).toBe(true);
      // The same word names a day, a step and a stay: the key is (trip, kind, id).
      expect(
        ok({
          schemaVersion: SCHEMA_VERSION,
          trips: [
            {
              ...minimalTrip,
              itinerary: [day([step('shared')], 'shared')],
              stays: [{ id: 'shared', name: 'Inn', meta: 'a', kv: [] }],
            },
          ],
        }),
      ).toBe(true);
      expect(
        ok({
          schemaVersion: SCHEMA_VERSION,
          trips: [{ ...minimalTrip, checklist: [{ id: 'a', text: 'x' }, { id: 'a', text: 'y' }] }],
        }),
      ).toBe(false);
    });

    it('takes an end after the start and refuses a bad one', () => {
      expect(ok(withStep({ end: '11:00' }))).toBe(true);
      expect(ok(withStep({ time: '~11:00', end: '18:00' }))).toBe(true);
      expect(ok(withStep({ end: '9:00' }))).toBe(false);
      expect(ok(withStep({ end: '24:00' }))).toBe(false);
      expect(ok(withStep({ end: '09:00' }))).toBe(false);
      expect(ok(withStep({ end: '08:30' }))).toBe(false);
      // A start that is no clock time has nothing to be after.
      expect(ok(withStep({ time: 'õhtul', end: '21:00' }))).toBe(true);
      expect(ok(withStep({ time: { et: '09:00', en: '09:00' }, end: '08:00' }))).toBe(false);
    });

    it('takes a step without a time, a night step without one, and an end only with a time', () => {
      expect(ok(withStep({ time: undefined }))).toBe(true);
      expect(ok(withStep({ time: undefined, night: true }))).toBe(true);
      expect(ok(withStep({ time: undefined, end: '11:00' }))).toBe(false);
      expect(ok(withStep({ time: '09:00', end: '11:00' }))).toBe(true);
    });

    it('still reads a dateless fixture day', () => {
      const [fixtureDay] = legacyTrip.itinerary ?? [];
      const day0 = { ...fixtureDay, events: fixtureDay?.events.map((step) => ({ id: step.id, time: step.time, label: step.label })) };
      expect(ok(withDays(day0))).toBe(true);
    });

    it('refuses a range written into time, and keeps an end-only time', () => {
      expect(ok(withStep({ time: '10:00–19:00' }))).toBe(false);
      expect(ok(withStep({ time: '~11:00-18:00' }))).toBe(false);
      expect(ok(withStep({ time: { et: '21:00–22:00', en: '21:00–22:00' } }))).toBe(false);
      expect(ok(withStep({ time: '–11:00' }))).toBe(true);
    });

    it('takes a travel mode of walk or transit on a place, and refuses any other', () => {
      const place = (mode?: string) => ({ query: 'q', coords: [1, 2], ...(mode ? { mode } : {}) });
      expect(ok(withStep({ place: place() }))).toBe(true);
      expect(ok(withStep({ place: place('walk') }))).toBe(true);
      expect(ok(withStep({ place: place('transit') }))).toBe(true);
      expect(ok(withStep({ place: place('driving') }))).toBe(false);
      expect(ok(withStep({ place: place('bike') }))).toBe(false);
    });
  });

  it('rejects a day with neither an ISO date nor a dnum', () => {
    const withDay = (day: unknown) => ({
      schemaVersion: SCHEMA_VERSION,
      trips: [{ ...minimalTrip, itinerary: [{ id: 'd1', ...(day as object) }] }],
    });
    expect(tripsDocumentSchema.safeParse(withDay({ title: 'a', events: [] })).success).toBe(false);
    expect(
      tripsDocumentSchema.safeParse(withDay({ date: '2026-01-01', title: 'a', events: [] })).success,
    ).toBe(true);
    expect(tripsDocumentSchema.safeParse(withDay({ dnum: '1', title: 'a', events: [] })).success).toBe(true);
  });

  it('rejects a resource that points nowhere, and a non-ISO day reference', () => {
    const withResource = (resource: unknown) => ({
      schemaVersion: SCHEMA_VERSION,
      trips: [{ ...minimalTrip, resources: [resource] }],
    });
    expect(tripsDocumentSchema.safeParse(withResource({ id: 'a', kind: 'info', label: 'a' })).success).toBe(false);
    expect(
      tripsDocumentSchema.safeParse(withResource({ id: 'a', kind: 'info', label: 'a', url: 'https://x' })).success,
    ).toBe(true);
    expect(
      tripsDocumentSchema.safeParse(
        withResource({ id: 'a', kind: 'info', label: 'a', url: 'https://x', days: ['1.11'] }),
      ).success,
    ).toBe(false);
  });

  it('binds a rule to a step only by a known id, on a day the rule lists', () => {
    const withBinding = (noteDays: readonly string[], noteIds: readonly string[], ids = ['rule']) => ({
      schemaVersion: SCHEMA_VERSION,
      trips: [
        {
          ...minimalTrip,
          notes: ids.map((id) => ({ id, title: 'Rule', body: 'The rule', days: noteDays })),
          itinerary: [{ id: 'd1', date: '2026-01-01', title: 'a', events: [{ id: 's1', time: '09:00', label: 'a', noteIds }] }],
        },
      ],
    });
    expect(tripsDocumentSchema.safeParse(withBinding(['2026-01-01'], ['rule'])).success).toBe(true);
    expect(tripsDocumentSchema.safeParse(withBinding(['2026-01-01'], ['nope'])).success).toBe(false);
    expect(tripsDocumentSchema.safeParse(withBinding(['2026-01-02'], ['rule'])).success).toBe(false);
    expect(tripsDocumentSchema.safeParse(withBinding(['2026-01-01'], ['rule'], ['rule', 'rule'])).success).toBe(
      false,
    );
  });

  it('resolves a money row to its stay and its resource, and reads a cancellation deadline', () => {
    const withMoney = (item: Record<string, unknown>, cancelBy = '2026-01-01T16:00') => ({
      schemaVersion: SCHEMA_VERSION,
      trips: [
        {
          ...minimalTrip,
          stays: [{ id: 'inn', name: 'Inn', meta: 'a', kv: [], cancelBy }],
          resources: [{ id: 'tour', kind: 'ticket', label: 'Tour', url: 'https://x' }],
          money: [{ id: 'm1', label: 'a', amount: 'US$1', status: 'due', ...item }],
        },
      ],
    });
    expect(tripsDocumentSchema.safeParse(withMoney({ stayId: 'inn', resourceId: 'tour' })).success).toBe(true);
    expect(tripsDocumentSchema.safeParse(withMoney({ stayId: 'motel' })).success).toBe(false);
    expect(tripsDocumentSchema.safeParse(withMoney({ resourceId: 'nope' })).success).toBe(false);
    expect(tripsDocumentSchema.safeParse(withMoney({ status: 'owed' })).success).toBe(false);
    expect(tripsDocumentSchema.safeParse(withMoney({ date: '7.11' })).success).toBe(false);
    expect(tripsDocumentSchema.safeParse(withMoney({}, '2026-01-01')).success).toBe(true);
    expect(tripsDocumentSchema.safeParse(withMoney({}, '2026-01-01 16:00')).success).toBe(false);
  });

  it('lets a step name a meal pick only on a day that meal lists, and reads a meal time as HH:MM', () => {
    const withMeal = (mealDays: readonly string[], time?: string) => ({
      schemaVersion: SCHEMA_VERSION,
      trips: [
        {
          ...minimalTrip,
          resources: [{ id: 'diner', kind: 'navigate', label: 'Diner', mapQuery: 'Diner' }],
          meals: [{ id: 'lunch-1', slot: 'lunch', resourceId: 'diner', days: mealDays, ...(time ? { time } : {}) }],
          itinerary: [
            { id: 'd1', date: '2026-01-01', title: 'a', events: [{ id: 's1', time: '12:00', label: 'a', resourceIds: ['diner'] }] },
            { id: 'd2', date: '2026-01-02', title: 'b', events: [] },
          ],
        },
      ],
    });
    expect(tripsDocumentSchema.safeParse(withMeal(['2026-01-01'])).success).toBe(true);
    expect(tripsDocumentSchema.safeParse(withMeal(['2026-01-02'])).success).toBe(false);
    expect(tripsDocumentSchema.safeParse(withMeal(['2026-01-01'], '12:30')).success).toBe(true);
    expect(tripsDocumentSchema.safeParse(withMeal(['2026-01-01'], '~12:30')).success).toBe(false);
    expect(tripsDocumentSchema.safeParse(withMeal(['2026-01-01'], '24:00')).success).toBe(false);
  });
});

describe('chapter openers', () => {
  const tripById = (id: string): Trip => {
    const trip = trips.find((candidate) => candidate.id === id);
    if (!trip) throw new Error(`missing trip ${id}`);
    return trip;
  };

  it('opens each base once, on the day it is reached', () => {
    const norway = tripById('norra-2025');
    const days = norway.itinerary ?? [];
    const openers = days.map((day, index) => openerPhoto(norway, day, index));
    expect(openers.filter(Boolean)).toHaveLength(5);
    // Flåm is reached on 9 July; the day that follows only continues it.
    expect(openers[days.findIndex((day) => day.date === '2025-07-09')]).toBeTruthy();
    expect(openers[days.findIndex((day) => day.date === '2025-07-10')]).toBeUndefined();
    // The flight home has no base, so it opens nothing.
    expect(openers[days.length - 1]).toBeUndefined();
    // Every stop photo resolved to a bundled URL, not left as a key.
    for (const stop of norway.stops ?? []) {
      expect(stop.photo, stop.id).toMatch(/\.jpg$/);
    }
  });

  it('leaves a trip without stop photos alone', () => {
    const baltics = tripById('baltikum-2026');
    const openers = (baltics.itinerary ?? []).map((day, index) => openerPhoto(baltics, day, index));
    expect(openers.filter(Boolean)).toHaveLength(0);
  });
});

describe('the map is the day plan', () => {
  /** Norway with the passes it was driven over marked for the whole-trip route, and one step skipped. */
  const norway = (): Trip => {
    const trip = trips.find((candidate) => candidate.id === 'norra-2025');
    if (!trip) throw new Error('missing trip');
    const via = new Set(['Bakeriet i Lom', 'Geiranger Skywalk', 'Bøyabreen', 'Norsk Bremuseum', 'Tvindefossen']);
    return {
      ...trip,
      itinerary: trip.itinerary?.map((day) => ({
        ...day,
        events: day.events.map((event) =>
          event.place && [...via].some((name) => event.place?.query.startsWith(name))
            ? { ...event, place: { ...event.place, via: true } }
            : event.place?.query.startsWith('Geiranger Sjokolade') ? { ...event, kind: 'optional' as const } : event),
      })),
    };
  };
  const dayAt = (trip: Trip, date: string) => {
    const index = (trip.itinerary ?? []).findIndex((day) => day.date === date);
    const day = trip.itinerary?.[index];
    if (!day) throw new Error(`missing ${date}`);
    return { day, index };
  };

  it('puts every pin in southern Norway, not in a namesake elsewhere', () => {
    for (const pin of tripPins(norway())) {
      const [lat, lng] = pin.coords;
      expect(lat, pin.query).toBeGreaterThan(60);
      expect(lat, pin.query).toBeLessThan(63);
      expect(lng, pin.query).toBeGreaterThan(5);
      expect(lng, pin.query).toBeLessThan(12);
    }
  });

  it('drives a day from the bed it woke in to the bed it sleeps in', () => {
    const trip = norway();
    const { day, index } = dayAt(trip, '2025-07-07');
    const route = dayRoute(trip, day, index);
    expect(route?.origin).toContain('Scandic Lillehammer');
    expect(route?.destination).toContain('Geirangerfjorden Feriesenter');
    // An optional step stays off the route.
    expect(route?.waypoints.some((stop) => stop.includes('Sjokolade'))).toBe(false);
    expect(route?.waypoints).toContain('Flydalsjuvet, Geirangervegen, Geiranger');
    expect(route?.url).toMatch(/^https:\/\/www\.google\.com\/maps\/dir\/\?api=1&/);
    expect(route?.waypoints.length).toBeLessThanOrEqual(MAX_WAYPOINTS);
  });

  it('starts the first drive where the car is picked up and ends it where it goes back', () => {
    const trip = norway();
    const first = dayAt(trip, '2025-07-05');
    // The flight row has no place of its own: a navigate link to an airport on
    // the departure would lead nowhere useful.
    expect(dayRoute(trip, first.day, first.index)?.origin).toContain('Oslo Airport');
    const last = dayAt(trip, '2025-07-12');
    expect(dayRoute(trip, last.day, last.index)?.destination).toContain('Bergen Airport');
    // A day spent on trains and on foot has no pin of its own.
    const home = { ...last.day, events: last.day.events.filter((event) => !event.place) };
    expect(dayPins(home)).toHaveLength(0);
  });

  it('cuts the road line into the stretch driven that day', () => {
    const trip = norway();
    const segment = daySegment(trip, dayAt(trip, '2025-07-07').index);
    expect(segment.length).toBeGreaterThan(10);
    // From the inland valley to the fjord, not the reverse.
    expect(segment[0]?.[1]).toBeGreaterThan(10);
    expect(segment.at(-1)?.[1]).toBeLessThan(7.5);
    // A day that loops out from its base has a stretch of its own, and one by
    // ferry and train has none.
    expect(daySegment(trip, dayAt(trip, '2025-07-06').index).length).toBeGreaterThan(10);
    const lapland = trips.find((candidate) => candidate.id === 'lapland-2026')!;
    expect(daySegment(lapland, dayAt(lapland, '2026-12-05').index)).toHaveLength(0);
  });

  it('hands the whole trip to Google Maps through its beds, dropping the last over the cap', () => {
    const params = new URL(tripRouteUrl(norway()) ?? 'https://x').searchParams;
    const stops = (params.get('waypoints') ?? '').split('|');
    // Five beds and five via places overrun the nine-stop cap; the last bed drops off.
    expect(stops).toHaveLength(MAX_WAYPOINTS);
    const beds = tripBeds(norway());
    expect(beds).toHaveLength(5);
    for (const bed of beds.slice(0, -1)) expect(stops).toContain(bed.query);
    expect(stops).not.toContain(beds.at(-1)?.query);
    expect(params.get('origin')).toContain('Oslo Airport');
    expect(params.get('destination')).toContain('Bergen Airport');
  });

  it('keeps the whole-trip route on the roads driven, not the fastest ones', () => {
    const params = new URL(tripRouteUrl(norway()) ?? 'https://x').searchParams;
    const stops = (params.get('waypoints') ?? '').split('|');
    // The via places stand between the beds they were driven past.
    const at = (text: string) => stops.findIndex((stop) => stop.includes(text));
    const order = ['Scandic Lillehammer', 'Bakeriet i Lom', 'Dalsnibba', 'Geirangerfjorden Feriesenter', 'Loen Apartments', 'Bremuseum', 'Flåmsbrygga', 'Tvindefossen'].map(at);
    expect(order).not.toContain(-1);
    expect(order).toEqual(order.toSorted((a, b) => a - b));
  });

  it('drives a day over the pass it names', () => {
    const trip = norway();
    const { day, index } = dayAt(trip, '2025-07-07');
    expect(dayRoute(trip, day, index)?.waypoints.some((stop) => stop.includes('Dalsnibba'))).toBe(true);
    // The road line itself climbs to the viewpoint.
    const near = (lat: number, lng: number) =>
      daySegment(trip, index).some(([a, b]) => Math.abs(a - lat) < 0.01 && Math.abs(b - lng) < 0.01);
    expect(near(62.04888, 7.26919)).toBe(true);
    expect(near(61.48491, 6.7545)).toBe(false);
  });

  it('writes a KML that names every pin with its date', () => {
    const kml = tripKml(norway(), 'et');
    const pins = tripPins(norway()).length;
    expect(kml.startsWith('<?xml')).toBe(true);
    expect(kml).toContain('<name>11.07 15:30 Köisraudteega Fløyeni mäele</name>');
    expect(kml).toContain('<LineString>');
    expect((kml.match(/<Placemark>/g) ?? []).length).toBeGreaterThan(pins);
    expect(kml).not.toMatch(/&(?!amp;|lt;|gt;|quot;)/);
    // Google My Maps rejects a file that is not well-formed XML outright.
    const parsed = new DOMParser().parseFromString(kml, 'application/xml');
    expect(parsed.getElementsByTagName('parsererror')).toHaveLength(0);
    expect(parsed.getElementsByTagName('Placemark').length).toBeGreaterThan(pins);
  });

  it('counts a bed\'s nights with the singular for one', () => {
    const stay = (id: string, days: readonly string[]) => ({
      id,
      name: id,
      meta: '',
      kv: [],
      mapQuery: `${id} query`,
      coords: [10, 20] as const,
      days,
    });
    const trip = { ...norway(), stays: [stay('one', ['2031-09-01']), stay('three', ['2031-09-02', '2031-09-03', '2031-09-04'])] };
    const et = tripKml(trip, 'et');
    expect(et).toContain('<description>1 öö. one query</description>');
    expect(et).toContain('<description>3 ööd. three query</description>');
    const en = tripKml(trip, 'en');
    expect(en).toContain('<description>1 night. one query</description>');
    expect(en).toContain('<description>3 nights. three query</description>');
  });

  it('colours the lead pin and the road in the accent', () => {
    const kml = tripKml(norway(), 'et');
    expect(kml).toContain('<Style id="primary"><IconStyle><color>ff3152b5</color>');
    expect(kml).toContain('<LineStyle><color>e63152b5</color>');
  });
});

describe('the text the data carries', () => {
  /** Every string in the document with the locale it is read in: `et` or `en`
   *  inside a pair, `bare` for a string both locales show. */
  function texts(node: unknown, locale = 'bare', path = ''): { path: string; locale: string; value: string }[] {
    if (typeof node === 'string') return [{ path, locale, value: node }];
    if (Array.isArray(node)) return node.flatMap((item, i) => texts(item, locale, `${path}[${String(i)}]`));
    if (node === null || typeof node !== 'object') return [];
    const keys = Object.keys(node);
    const pair = keys.length === 2 && keys.includes('et') && keys.includes('en');
    return Object.entries(node).flatMap(([key, value]) => texts(value, pair ? key : locale, `${path}.${key}`));
  }

  let all: ReturnType<typeof texts>;
  beforeAll(async () => {
    const document = (await import('./fixtures/atlas')).default;
    all = document.trips.flatMap((trip) => texts(trip, 'bare', trip.id));
  });

  it('has no em dash: a comma, a colon or a full stop, and an en dash for a range', () => {
    expect(all.filter((text) => text.value.includes('—')).map((text) => text.path)).toEqual([]);
  });

  it('writes a sum with a decimal comma in Estonian and a point in English', () => {
    const point = /[$€]\s?\d+\.\d{2}(?!\d)|\d+\.\d{2}\s?(EUR|€)/;
    const comma = /[$€]\s?\d+,\d{2}(?!\d)|\d+,\d{2}\s?(EUR|€)/;
    expect(all.filter((text) => text.locale === 'et' && point.test(text.value)).map((text) => text.path)).toEqual([]);
    expect(all.filter((text) => text.locale === 'en' && comma.test(text.value)).map((text) => text.path)).toEqual([]);
    // A bare string is shown in both languages, so it cannot carry either.
    expect(
      all.filter((text) => text.locale === 'bare' && (point.test(text.value) || comma.test(text.value))).map((text) => text.path),
    ).toEqual([]);
  });

  it('keeps reconstruction to-dos out of what a reader sees', () => {
    const todo = /Täida mälu järgi|Fill from memory|lisa hotell|add hotel|Kohatäide|placeholder/i;
    expect(all.filter((text) => todo.test(text.value)).map((text) => text.path)).toEqual([]);
  });
});
