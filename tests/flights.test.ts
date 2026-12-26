import { describe, expect, it } from 'vitest';
import type { Coords, DayCard, DayEvent, Stop, Trip } from '../src/data/types';
import {
  dayRoute,
  dayStops,
  flightLine,
  frameGroup,
  hasDayMap,
  journeyFrame,
  journeyLegs,
  routeParts,
  scopeFrame,
  scopeLines,
  scopeMarks,
  shortName,
  stepWays,
  tripBoats,
  tripDrawing,
  tripFlights,
  tripKml,
  tripRouteUrl,
} from '../src/lib/trip-map';
import { islandTrip } from './fixtures/island-trip';

/**
 * Lisbon, a flight to two beds on São Miguel, and back for two nights on the coast by Lisbon.
 */
const CITY_BED: Coords = [38.712, -9.14];
/** 3.4 km from the bed, so a drive between the two ends near a flight's start. */
const TOWER: Coords = [38.73, -9.172];
const ISLAND_AIRPORT: Coords = [37.741, -25.698];
const MIDWAY: Coords = [37.79, -25.55];
const BED_A: Coords = [37.772, -25.31];
const SPRING: Coords = [37.756, -25.335];
const BED_B: Coords = [37.89, -25.82];
const CITY_AIRPORT: Coords = [38.774, -9.134];
const COAST_BED: Coords = [38.697, -9.421];

const step = (id: string, query: string, coords: Coords, mode?: 'plane'): DayEvent =>
  ({ id, label: query, place: { query, coords, mode } });

const day = (date: string, stopId: string, ...events: DayEvent[]): DayCard =>
  ({ id: date, date, stopId, title: date, events });

const base = (id: string, coords: Coords, from: string, nights: number): Stop =>
  ({ id, shortName: id, coords, from, nights });

const stay = (id: string, coords: Coords, ...days: string[]) => ({ id, name: id, mapQuery: id, coords, days });

const ROAD: readonly Coords[] = [CITY_BED, TOWER, CITY_BED, ISLAND_AIRPORT, MIDWAY, BED_A, BED_B, ISLAND_AIRPORT];

const trip = {
  id: 'one-island',
  title: 'One island',
  startDate: '2028-03-06',
  nights: 10,
  stops: [
    base('city', CITY_BED, '2028-03-06', 3),
    base('a', BED_A, '2028-03-09', 4),
    base('b', BED_B, '2028-03-13', 1),
    base('coast', COAST_BED, '2028-03-14', 2),
  ],
  route: ['city', 'a', 'b', 'coast'],
  stays: [
    stay('City bed', CITY_BED, '2028-03-06', '2028-03-07', '2028-03-08'),
    stay('Bed A', BED_A, '2028-03-09', '2028-03-10', '2028-03-11', '2028-03-12'),
    stay('Bed B', BED_B, '2028-03-13'),
    stay('Coast bed', COAST_BED, '2028-03-14', '2028-03-15'),
  ],
  itinerary: [
    day('2028-03-06', 'city'),
    day('2028-03-07', 'city', step('tower', 'Tower', TOWER)),
    day('2028-03-08', 'city'),
    day('2028-03-09', 'a', step('fly-out', 'Island airport', ISLAND_AIRPORT, 'plane')),
    day('2028-03-10', 'a', step('spring', 'Hot spring', SPRING)),
    day('2028-03-11', 'a'),
    day('2028-03-12', 'a'),
    day('2028-03-13', 'b'),
    day(
      '2028-03-14',
      'coast',
      step('to-airport', 'Island airport', ISLAND_AIRPORT),
      step('fly-back', 'City airport', CITY_AIRPORT, 'plane'),
    ),
    day('2028-03-15', 'coast'),
  ],
  routeCoordinates: ROAD,
  routeDaySpans: { '2028-03-07': [0, 2], '2028-03-09': [3, 5], '2028-03-13': [5, 6], '2028-03-14': [6, 7] },
} as unknown as Trip;

const days = trip.itinerary!;
const drive = (date: string) => {
  const index = days.findIndex((card) => card.date === date);
  const stops = dayStops(trip, days[index]!, index);
  return stops && [stops.origin.query, ...stops.waypoints.map((stop) => stop.query), stops.destination.query];
};

describe('a flight splits the day’s drive', () => {
  it('starts the fly-in day’s drive at the airport landed at', () => {
    expect(drive('2028-03-09')).toEqual(['Island airport', 'Bed A']);
  });

  it('ends the fly-out day’s drive at the airport, with nothing driven after landing', () => {
    expect(drive('2028-03-14')).toEqual(['Bed B', 'Island airport']);
    const url = new URL(dayRoute(trip, days[8]!, 8)!.url);
    expect(url.searchParams.get('destination')).toBe('Island airport');
  });

  it('takes the part after the landing only when nothing before it goes anywhere', () => {
    expect(drive('2028-03-07')).toEqual(['City bed', 'Tower', 'City bed']);
  });
});

describe('the flights drawn', () => {
  it('run from where the day was to where it lands', () => {
    expect(tripFlights(trip).map((flight) => [flight.date, flight.from.query, flight.to.query])).toEqual([
      ['2028-03-09', 'City bed', 'Island airport'],
      ['2028-03-14', 'Island airport', 'City airport'],
    ]);
  });

  it('cut the road at the jump only, keeping every vertex', () => {
    const { pieces, road } = tripDrawing(trip);
    expect(road).toBe(true);
    // The tower edges end 3.4 km from a flight's start and are driven: not cut.
    expect(pieces).toEqual([ROAD.slice(0, 3), ROAD.slice(3)]);
  });

  it('cut the road where it resumes at the bed, when the way from the airport was not driven', () => {
    // 14 km from the airport landed at: the next day's drive starts there.
    const far: Coords = [38.65, -9.13];
    const stays = trip.stays!.map((card) => (card.id === 'Coast bed' ? { ...card, coords: far } : card));
    const { pieces } = tripDrawing({ ...trip, stays, routeCoordinates: [...ROAD, far] });
    expect(pieces).toEqual([ROAD.slice(0, 3), ROAD.slice(3), [far]]);
  });

  it('give their step no way there: its place is where it lands, not where to catch it', () => {
    expect(stepWays([], days[3]!.events[0]!.place, 'Go', 'en')).toEqual([]);
    expect(stepWays([], days[1]!.events[0]!.place, 'Go', 'en')).toHaveLength(1);
  });

  it('cut the road without day spans, which a shared build has none of', () => {
    expect(tripDrawing({ ...trip, routeDaySpans: undefined }).pieces).toHaveLength(2);
  });

  it('cut the parts of the road split at today at the same edge', () => {
    expect(routeParts(trip, '2028-02-01').ahead).toEqual([ROAD.slice(0, 3), ROAD.slice(3)]);
    const onTheDay = routeParts(trip, '2028-03-09');
    expect(onTheDay.past).toEqual([ROAD.slice(0, 3), [ISLAND_AIRPORT]]);
    expect(onTheDay.today).toEqual([ROAD.slice(3, 6)]);
    expect(onTheDay.ahead).toEqual([ROAD.slice(5)]);
  });

  it('are in the KML as dated lines of their own, beside the day’s drive', () => {
    const kml = tripKml(trip, 'en');
    expect(kml.match(/<styleUrl>#flight<\/styleUrl>/g)).toHaveLength(2);
    expect(kml.match(/<styleUrl>#road<\/styleUrl>/g)).toHaveLength(4);
    expect(kml).toContain('<name>09.03 Island airport</name><styleUrl>#flight</styleUrl>');
  });
});

describe('the whole-trip view of a trip flown between its bases', () => {
  it('frames the group with the most nights, with its steps only', () => {
    const group = frameGroup(trip)!;
    expect(group.bases.map((stop) => stop.id)).toEqual(['a', 'b']);
    expect(group.coords).toEqual([BED_A, BED_B, ISLAND_AIRPORT, SPRING, ISLAND_AIRPORT, ISLAND_AIRPORT]);
    for (const elsewhere of [CITY_BED, TOWER, CITY_AIRPORT, COAST_BED]) expect(group.coords).not.toContainEqual(elsewhere);
  });

  it('links from the airport landed at, through its beds, to the one flown out of', () => {
    const params = new URL(tripRouteUrl(trip)!).searchParams;
    expect(params.get('origin')).toBe('Island airport');
    expect(params.get('waypoints')).toBe('Bed A|Bed B');
    expect(params.get('destination')).toBe('Island airport');
  });

  it('is the whole trip when nothing is flown', () => {
    const driven = {
      ...trip,
      itinerary: days.map((card) => ({
        ...card,
        events: card.events.map((event) => ({ ...event, place: event.place && { ...event.place, mode: undefined } })),
      })),
    } as Trip;
    expect(frameGroup(driven)).toBeUndefined();
    expect(tripDrawing(driven)).toEqual({ pieces: [ROAD], flights: [], jumps: [], road: true });
  });
});

/* A flight that says its airport, boat trips from a pier, and the way from home. */
const HOME_AIRPORT: Coords = [59.41, 24.83];
const HUB_AIRPORT: Coords = [48.354, 11.786];
const PIER: Coords = [37.715, -25.435];
const ISLET: Coords = [37.705, -25.443];

const port = (name: string, coords: Coords) => ({ query: name, coords, mode: 'plane' as const, name });

const legged = {
  ...trip,
  itinerary: days.map((card) => {
    if (card.date === '2028-03-06') {
      return { ...card, transport: { title: 'Out', rows: [], ports: [port('TLL', HOME_AIRPORT), port('MUC', HUB_AIRPORT), port('LIS', CITY_AIRPORT)] } };
    }
    if (card.date === '2028-03-09') {
      return { ...card, events: [{ ...card.events[0]!, place: { ...card.events[0]!.place!, name: 'PDL', from: { query: 'City airport', coords: CITY_AIRPORT, name: 'LIS' } } }] };
    }
    if (card.date === '2028-03-14') {
      return { ...card, events: [card.events[0]!, { ...card.events[1]!, place: { ...card.events[1]!.place!, name: 'LIS' } }] };
    }
    if (card.date === '2028-03-10') {
      return {
        ...card,
        events: [
          ...card.events,
          { id: 'islet', label: 'Islet', place: { query: 'Islet', coords: ISLET, mode: 'boat' as const, from: { query: 'Pier', coords: PIER } } },
          { id: 'dolphins', label: 'Dolphins', place: { query: 'Dolphins', coords: [37.69, -25.47] as Coords, mode: 'boat' as const } },
        ],
      };
    }
    return card;
  }),
} as Trip;

describe('a flight that says where it takes off', () => {
  it('is drawn from there, and cuts the road and links as before', () => {
    const [out] = tripFlights(legged);
    expect(flightLine(out!)).toEqual([CITY_AIRPORT, ISLAND_AIRPORT]);
    expect(out!.from.query).toBe('City bed');
    expect(tripDrawing(legged).pieces).toEqual(tripDrawing(trip).pieces);
    expect(frameGroup(legged)!.bases).toEqual(frameGroup(trip)!.bases);
    expect(tripRouteUrl(legged)).toBe(tripRouteUrl(trip));
  });
});

describe('boat trips', () => {
  it('run from the pier to the island, and one without a start draws nothing', () => {
    expect(tripBoats(legged).map((leg) => [leg.date, leg.from.query, leg.to.query])).toEqual([['2028-03-10', 'Pier', 'Islet']]);
  });
});

describe('a boat to the island slept on', () => {
  const MAINLAND: Coords = [43.44, 16.69];
  const PIER_OUT: Coords = [43.502, 16.44];
  const PIER_IN: Coords = [43.18, 16.55];
  const ISLAND: Coords = [43.185, 16.6];
  const BAY: Coords = [43.163, 16.695];
  const boat = (id: string, query: string, coords: Coords, from: Coords): DayEvent =>
    ({ id, label: query, place: { query, coords, mode: 'boat', from: { query: `${query} start`, coords: from } } });
  const crossing = {
    ...trip,
    stays: [stay('Mainland bed', MAINLAND, '2028-03-06'), stay('Island bed', ISLAND, '2028-03-07', '2028-03-08')],
    itinerary: [
      day('2028-03-06', 'a'),
      day('2028-03-07', 'b', step('pier', 'Pier', PIER_OUT), boat('over', 'Island pier', PIER_IN, PIER_OUT)),
      day('2028-03-08', 'b', step('bay', 'Bay', BAY), boat('reef', 'Reef', [43.16, 16.42], PIER_IN)),
    ],
    routeCoordinates: [MAINLAND, PIER_OUT, ISLAND, BAY, ISLAND],
    routeDaySpans: { '2028-03-07': [0, 1], '2028-03-08': [2, 4] },
  } as unknown as Trip;
  const stops = (index: number) => {
    const found = dayStops(crossing, crossing.itinerary![index]!, index);
    return found && [found.origin.query, ...found.waypoints.map((stop) => stop.query), found.destination.query];
  };

  it('ends the day’s drive at the pier and cuts the road there', () => {
    expect(stops(1)).toEqual(['Mainland bed', 'Pier']);
    expect(tripDrawing(crossing).pieces).toEqual([[MAINLAND, PIER_OUT], [ISLAND, BAY, ISLAND]]);
    expect(tripDrawing(crossing).jumps.map((jump) => jump.line)).toEqual([[PIER_OUT, PIER_IN]]);
    expect(tripFlights(crossing)).toEqual([]);
    expect(tripBoats(crossing)).toHaveLength(2);
  });

  it('keeps the road whole by a crossing shorter than the cut’s reach', () => {
    const near = (lat: number): Coords => [lat, 16.8];
    const short = {
      ...crossing,
      stays: [stay('Mainland bed', near(43.0), '2028-03-06'), stay('Island bed', near(43.046), '2028-03-07')],
      itinerary: [day('2028-03-06', 'a'), day('2028-03-07', 'b', step('pier', 'Pier', near(43.02)), boat('over', 'Island pier', near(43.045), near(43.02)))],
      routeCoordinates: [near(43.0), near(43.01), near(43.02), near(43.046)],
    } as unknown as Trip;
    expect(tripDrawing(short).pieces).toEqual([[near(43.0), near(43.01), near(43.02)], [near(43.046)]]);
  });

  it('drives to the pier the boat leaves from without a step there', () => {
    const [first, second, third] = crossing.itinerary!;
    const bare = { ...crossing, itinerary: [first, { ...second!, events: second!.events.slice(1) }, third] } as unknown as Trip;
    const found = dayStops(bare, bare.itinerary![1]!, 1);
    expect([found?.origin.query, found?.destination.query]).toEqual(['Mainland bed', 'Island pier start']);
  });

  it('leaves a boat trip back to the same bed out of the drive', () => {
    expect(stops(2)).toEqual(['Island bed', 'Bay', 'Island bed']);
  });
});

describe('the whole way', () => {
  it('runs port to port and along the flights, in order', () => {
    expect(journeyLegs(legged).map((leg) => [leg.from.query, leg.to.query])).toEqual([
      ['TLL', 'MUC'],
      ['MUC', 'LIS'],
      ['City airport', 'Island airport'],
      ['Island airport', 'City airport'],
    ]);
    expect(journeyFrame(legged)).toContainEqual(HOME_AIRPORT);
  });

  it('stays out of the flights the road, the framed group and the look-back read', () => {
    expect(tripFlights(legged)).toHaveLength(2);
    expect(scopeFrame(legged, '2028-02-01', { kind: 'whole' })).not.toContainEqual(HOME_AIRPORT);
  });

  it('is drawn on the day that passes its ports, which has a map for it', () => {
    const scope = { kind: 'day', date: '2028-03-06' } as const;
    expect(scopeLines(legged, '2028-02-01', scope).flights).toEqual([[HOME_AIRPORT, HUB_AIRPORT], [HUB_AIRPORT, CITY_AIRPORT]]);
    expect(scopeMarks(legged, scope).map((mark) => mark.name)).toEqual(['TLL', 'MUC', 'LIS']);
    expect(scopeFrame(legged, '2028-02-01', scope)).toEqual(expect.arrayContaining([HOME_AIRPORT, CITY_AIRPORT, CITY_BED]));
    const day = legged.itinerary![0]!;
    expect(hasDayMap(day)).toBe(true);
    expect(hasDayMap({ ...day, transport: undefined })).toBe(false);
  });

  it('leaves the ports out of today\'s frame, whose lines do not draw them', () => {
    expect(scopeFrame(legged, '2028-03-06', { kind: 'today' })).not.toContainEqual(HOME_AIRPORT);
    expect(scopeFrame(legged, '2028-03-09', { kind: 'today' })).toEqual(expect.arrayContaining([CITY_AIRPORT, ISLAND_AIRPORT]));
  });

  it('draws no boat trips, which it has no marks for', () => {
    expect(scopeLines(legged, '2028-02-01', { kind: 'journey' }).boats).toEqual([]);
    expect(scopeLines(legged, '2028-02-01', { kind: 'whole' }).boats).toEqual([[PIER, ISLET]]);
  });

  it('marks the airports and ports only', () => {
    const marks = scopeMarks(legged, { kind: 'journey' });
    expect(marks.every((mark) => mark.kind === 'plane')).toBe(true);
    expect(marks.map((mark) => mark.name)).toEqual(expect.arrayContaining(['TLL', 'MUC', 'LIS', 'PDL']));
    // The city airport is a port and a landing: one mark.
    expect(marks.filter((mark) => mark.coords[0] === CITY_AIRPORT[0])).toHaveLength(1);
  });
});

describe('the marks and lines of a view', () => {
  it('names a place by its own name, else its query up to the first comma', () => {
    expect(shortName({ query: 'Islet' })).toBe('Islet');
    expect(shortName({ query: 'Islet', name: 'PDL' })).toBe('PDL');
  });

  it('draws one mark where the drive to an airport and the flight from it meet, as the flight', () => {
    const toAirport = step('to-airport', 'Island airport', ISLAND_AIRPORT);
    const flyNorth: DayEvent = { id: 'fly-back', label: 'x', place: { query: 'City airport', coords: CITY_AIRPORT, mode: 'plane', from: { query: 'Island airport', coords: ISLAND_AIRPORT, name: 'PDL' } } };
    const out = { ...trip, itinerary: [day('2028-03-14', 'coast', toAirport, flyNorth)] } as Trip;
    const marks = scopeMarks(out, { kind: 'day', date: '2028-03-14' });
    expect(marks.map((mark) => [mark.kind, mark.name])).toEqual([['plane', 'PDL'], ['plane', 'City airport']]);
  });

  it('opens the step at an airport the day flies into, whose mark is the port\'s', () => {
    const pickUp = step('pick-up', 'Car rental', CITY_AIRPORT);
    const [first, ...rest] = legged.itinerary!;
    const out = { ...legged, itinerary: [{ ...first!, events: [pickUp] }, ...rest] } as Trip;
    const marks = scopeMarks(out, { kind: 'day', date: '2028-03-06' });
    expect(marks.map((mark) => [mark.kind, mark.name, mark.event?.id, mark.covers?.id])).toEqual([
      ['plane', 'LIS', undefined, 'pick-up'],
      ['plane', 'TLL', undefined, undefined],
      ['plane', 'MUC', undefined, undefined],
    ]);
  });

  it('keeps a day to its own travel, in the trip colour only when it is today', () => {
    const scope = { kind: 'day', date: '2028-03-09' } as const;
    const other = scopeLines(legged, '2028-02-01', scope);
    expect(other.day).toEqual([ROAD.slice(3, 6)]);
    expect(other.today).toEqual([]);
    expect(other.flights).toEqual([[CITY_AIRPORT, ISLAND_AIRPORT]]);
    expect(other.boats).toEqual([]);
    expect(scopeLines(legged, '2028-03-09', scope).today).toEqual([ROAD.slice(3, 6)]);
    expect(scopeFrame(legged, '2028-02-01', scope)).toEqual(expect.arrayContaining([CITY_AIRPORT, CITY_BED, BED_A]));
  });
});

describe('an island trip planned in full', () => {
  const bare = {
    ...islandTrip,
    itinerary: islandTrip.itinerary!.map((card) => ({
      ...card,
      transport: card.transport && { ...card.transport, ports: undefined },
      events: card.events.map((event) => ({ ...event, place: event.place && { ...event.place, name: undefined, from: undefined } })),
    })),
  };

  it('frames the islands and links the drive the same with or without the new fields', () => {
    const [group, before] = [frameGroup(islandTrip)!, frameGroup(bare)!];
    expect(group.bases).toEqual(before.bases);
    expect(group.coords).toEqual(before.coords);
    expect(tripRouteUrl(islandTrip)).toBe(tripRouteUrl(bare));
    expect(tripFlights(islandTrip).map((flight) => [flight.from, flight.to])).toEqual(tripFlights(bare).map((flight) => [flight.from, flight.to]));
    expect(tripDrawing(islandTrip).pieces).toEqual(tripDrawing(bare).pieces);
  });
});
