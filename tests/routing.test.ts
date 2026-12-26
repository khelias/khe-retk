import { describe, expect, it } from 'vitest';
import type { DayCard, Trip } from '../src/data/types';
import { routePath, routeSlug } from '../src/lib/trip-helpers';
import { dayPins, dayStops, directionsUrl, placeUrl, tripRouteUrl } from '../src/lib/trip-map';
import { dayIdFromHash, parseTripRoute, planPath, planRoute, planViewPaths, tripPath, tripViewPaths } from '../src/retk/routes';

describe('routing under a base path', () => {
  it('reads the slug at the host root, as the atlas and share builds do', () => {
    expect(routeSlug('/', '/')).toBe('');
    expect(routeSlug('/baltikum-2026', '/')).toBe('baltikum-2026');
    expect(routeSlug('/baltikum-2026/', '/')).toBe('baltikum-2026');
    expect(routePath('baltikum-2026', '/')).toBe('/baltikum-2026');
    expect(routePath('', '/')).toBe('/');
  });

  it('reads the slug below /trips/, the demo base', () => {
    expect(routeSlug('/trips/', '/trips/')).toBe('');
    expect(routeSlug('/trips', '/trips/')).toBe('');
    expect(routeSlug('/trips/baltikum-2026', '/trips/')).toBe('baltikum-2026');
    expect(routePath('baltikum-2026', '/trips/')).toBe('/trips/baltikum-2026');
    expect(routePath('', '/trips/')).toBe('/trips/');
  });

  it('does not strip a base that is only a prefix of the first segment', () => {
    expect(routeSlug('/tripsx/a', '/trips/')).toBe('tripsx/a');
  });
});

describe('the trip page views', () => {
  it('reads a trip and its view from the path below either base', () => {
    for (const base of ['/', '/trips/']) {
      const at = (path: string) => parseTripRoute(routeSlug(`${base}${path}`, base));
      expect(at('')).toBeNull();
      expect(at('norra-2025')).toEqual({ slug: 'norra-2025', view: 'start' });
      expect(at('norra-2025/')).toEqual({ slug: 'norra-2025', view: 'start' });
      expect(at('norra-2025/paevad')).toEqual({ slug: 'norra-2025', view: 'days' });
      expect(at('norra-2025/paev/d3-to-geiranger')).toEqual({ slug: 'norra-2025', view: 'day', dayId: 'd3-to-geiranger' });
      expect(at('norra-2025/kaart')).toEqual({ slug: 'norra-2025', view: 'map' });
      expect(at('norra-2025/info')).toEqual({ slug: 'norra-2025', view: 'info' });
      expect(at('norra-2025/tagasivaade')).toEqual({ slug: 'norra-2025', view: 'recap' });
    }
  });

  it('opens the start for an unknown sub-path or a day with no id', () => {
    expect(parseTripRoute('norra-2025/elsewhere')).toEqual({ slug: 'norra-2025', view: 'start' });
    expect(parseTripRoute('norra-2025/paev')).toEqual({ slug: 'norra-2025', view: 'start' });
  });

  it('writes the path each view is read from', () => {
    for (const route of [
      { slug: 's', view: 'start' as const },
      { slug: 's', view: 'days' as const },
      { slug: 's', view: 'day' as const, dayId: 'd1' },
      { slug: 's', view: 'map' as const },
      { slug: 's', view: 'info' as const },
      { slug: 's', view: 'recap' as const },
    ]) {
      expect(parseTripRoute(tripPath(route.slug, route.view, route.dayId))).toEqual(route);
    }
    expect(routePath(tripPath('s', 'map'), '/trips/')).toBe('/trips/s/kaart');
  });

  it('lands an old day link on the day view', () => {
    const days = [{ id: 'a1', date: '2026-05-16' }, { id: 'b2' }];
    expect(dayIdFromHash('#day-2026-05-16', days)).toBe('a1');
    expect(dayIdFromHash('#day-b2', days)).toBe('b2');
    expect(dayIdFromHash('#day-2026-01-01', days)).toBeUndefined();
    expect(dayIdFromHash('', days)).toBeUndefined();
  });
});

describe('a plan share\'s addresses', () => {
  const bases = ['/', '/r/fixtureslug000000003/'];

  it('reads a view directly below the base, without the trip id', () => {
    for (const base of bases) {
      const at = (path: string) => planRoute('rooma-2027', routeSlug(`${base}${path}`, base));
      expect(at('')).toBeNull();
      expect(at('reis')).toEqual({ slug: 'rooma-2027', view: 'start' });
      expect(at('reis/')).toEqual({ slug: 'rooma-2027', view: 'start' });
      expect(at('paevad')).toEqual({ slug: 'rooma-2027', view: 'days' });
      expect(at('paev/day-0410/')).toEqual({ slug: 'rooma-2027', view: 'day', dayId: 'day-0410' });
      expect(at('kaart/')).toEqual({ slug: 'rooma-2027', view: 'map' });
      expect(at('info')).toEqual({ slug: 'rooma-2027', view: 'info' });
      expect(at('tagasivaade')).toEqual({ slug: 'rooma-2027', view: 'recap' });
      expect(at('elsewhere')).toEqual({ slug: 'rooma-2027', view: 'start' });
    }
  });

  it('writes the page\'s links back without the id', () => {
    for (const base of bases) {
      const href = (path: string) => routePath(planPath(path), base);
      expect(href('')).toBe(base);
      expect(href(tripPath('rooma-2027'))).toBe(`${base}reis`);
      expect(href(tripPath('rooma-2027', 'map'))).toBe(`${base}kaart`);
      expect(href(tripPath('rooma-2027', 'day', 'day-0410'))).toBe(`${base}paev/day-0410`);
    }
  });

  it('gives the demo a page at each view and day below /trips/, each read back as itself', () => {
    const paths = tripViewPaths({ id: 'lapland-2026', itinerary: [{ id: 'd1' }] });
    expect(paths).toEqual([
      'lapland-2026',
      'lapland-2026/paevad',
      'lapland-2026/kaart',
      'lapland-2026/info',
      'lapland-2026/tagasivaade',
      'lapland-2026/paev/d1',
    ]);
    for (const path of paths) {
      const slug = routeSlug(`/trips/${path}/`, '/trips/');
      expect(slug).toBe(path);
      const route = parseTripRoute(slug);
      expect(route?.slug).toBe('lapland-2026');
      expect(tripPath('lapland-2026', route?.view, route?.dayId)).toBe(path);
    }
  });

  it('lists every view the build writes a page at, each read back as itself', () => {
    const paths = planViewPaths({ id: 't', itinerary: [{ id: 'd1' }, { id: 'd2' }] });
    expect(paths).toEqual(['reis', 'paevad', 'kaart', 'info', 'tagasivaade', 'paev/d1', 'paev/d2']);
    for (const path of paths) {
      const route = planRoute('t', path);
      expect(route && planPath(tripPath('t', route.view, route.dayId))).toBe(path);
    }
  });
});

describe('directions by travel mode', () => {
  const travelmode = (url: string) => new URL(url).searchParams.get('travelmode');

  it('asks for driving unless the place says otherwise', () => {
    expect(travelmode(directionsUrl(undefined, 'Bryggen'))).toBe('driving');
    expect(travelmode(directionsUrl(undefined, 'Bryggen', [], 'walk'))).toBe('walking');
    expect(travelmode(directionsUrl(undefined, 'Bryggen', [], 'transit'))).toBe('transit');
  });

  it('opens a place reached by boat as the place, since Google cannot route a boat', () => {
    expect(directionsUrl(undefined, 'Hellesylt', [], 'boat')).toBe(placeUrl('Hellesylt'));
  });

  const step = (id: string, query: string, coords: readonly [number, number], extra: object = {}) => ({
    id,
    time: '09:00',
    label: query,
    kind: 'logistics' as const,
    place: { query, coords },
    ...extra,
  });
  const day: DayCard = {
    id: 'd1',
    date: '2026-01-01',
    title: 'A day',
    events: [
      step('s1', 'Start', [1, 1]),
      { ...step('s2', 'Old town', [2, 2]), place: { query: 'Old town', coords: [2, 2], mode: 'walk' as const, via: true } },
      step('s3', 'Museum', [3, 3]),
      step('s4', 'End', [4, 4]),
    ],
  };
  const trip = { id: 't', itinerary: [day] } as unknown as Trip;

  it('keeps the pin of a place reached on foot, and its mode', () => {
    expect(dayPins(day).map((pin) => [pin.id, pin.mode])).toEqual([
      ['s1', undefined],
      ['s2', 'walk'],
      ['s3', undefined],
      ['s4', undefined],
    ]);
  });

  it('leaves a place with a mode out of the day\'s drive and the trip route', () => {
    const stops = dayStops(trip, day, 0);
    expect(stops?.origin.query).toBe('Start');
    expect(stops?.destination.query).toBe('End');
    expect(stops?.waypoints.map((stop) => stop.query)).toEqual(['Museum']);
    // Its `via` does not put it on the whole-trip route either.
    expect(tripRouteUrl(trip)).toBeUndefined();
  });
});

describe('a day\'s transport box splits the drive at its ports', () => {
  const at = (query: string, coords: [number, number], extra: object = {}) => ({ id: query, label: query, place: { query, coords, ...extra } });
  const AMS = { query: 'AMS airport', coords: [52.3105, 4.7683] as [number, number], mode: 'plane' as const, name: 'AMS' };
  const BOS = { query: 'BOS airport', coords: [42.3656, -71.0096] as [number, number], mode: 'plane' as const, name: 'BOS' };
  const bed = { id: 'apartment', name: 'Apartment', mapQuery: 'Apartment', coords: [42.35, -71.06] as [number, number], days: ['2025-06-12'] };
  const landing = {
    id: 'd1',
    date: '2025-06-12',
    title: 'Flight to Boston',
    // The long flight is only a box: the step lands at Amsterdam, and the next one is driven.
    events: [at('Amsterdam', AMS.coords, { mode: 'plane' }), at('Boston airport', [42.3657, -71.0097]), at('Groceries', [42.352, -71.055])],
    transport: { title: 'AMS → BOS', rows: [], ports: [AMS, BOS] },
  } as unknown as DayCard;
  const flown = { itinerary: [landing], stays: [bed] } as unknown as Trip;
  const drive = (card: DayCard, trip: Trip) => {
    const stops = dayStops(trip, card, 0);
    return stops && [stops.origin.query, ...stops.waypoints.map((stop) => stop.query), stops.destination.query];
  };

  it('starts the drive at the airport flown to, not at the one left', () => {
    expect(drive(landing, flown)).toEqual(['Boston airport', 'Groceries', 'Apartment']);
  });

  it('leaves no drive when the day\'s only places are two beds a flight apart', () => {
    const bare = { ...landing, events: [] } as unknown as DayCard;
    const first = { id: 'd0', date: '2025-06-11', title: 'Before', events: [] } as unknown as DayCard;
    const faraway = { id: 'faraway', name: 'Faraway', mapQuery: 'Faraway', coords: [48.85, 2.35] as [number, number], days: ['2025-06-11'] };
    const trip = { itinerary: [first, bare], stays: [faraway, bed] } as unknown as Trip;
    expect(dayStops(trip, bare, 1)).toBeUndefined();
  });

  it('leaves a flight home alone, which only drives to the airport', () => {
    const home = {
      id: 'd2',
      date: '2025-06-20',
      title: 'Flight home',
      events: [at('Zoo', [42.3026, -71.0866]), at('Boston airport', [42.3657, -71.0097])],
      transport: { title: 'BOS → AMS', rows: [], ports: [BOS, AMS] },
    } as unknown as DayCard;
    const trip = { itinerary: [home], stays: [] } as unknown as Trip;
    expect(drive(home, trip)).toEqual(['Zoo', 'Boston airport']);
  });
});
