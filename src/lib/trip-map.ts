import type { Coords, DayCard, DayEvent, DayEventKind, EventPlace, PlaceStart, Port, StayCard, Stop, TravelMode, Trip, TripResource } from '@/data/types';
import type { Locale, Text } from '@/lib/locale';
import { nightText, paddedDate, t } from '@/lib/i18n';
import { escapeMarkup } from '@/lib/markup';
import { distanceKm } from '@/lib/geo';
import { ACCENT, routeStops, tripPhase } from '@/lib/trip-helpers';
import { orderedEvents, resourceHref, stayForDay, timeLabel } from '@/lib/trip-resources';

/**
 * The map is the itinerary drawn on the ground. Every pin comes from a step's
 * `place` and every bed from a stay's `coords`, so the map, the Google Maps
 * links and the KML export cannot drift from the day plan: there is no second
 * list of places to keep in step.
 */

export interface MapPin {
  /** The step's id. */
  id: string;
  date: string;
  label: Text;
  time?: Text;
  end?: string;
  night?: boolean;
  kind?: DayEventKind;
  query: string;
  coords: Coords;
  mode?: TravelMode;
  from?: PlaceStart;
}

export interface MapBed {
  id: string;
  name: Text;
  query: string;
  coords: Coords;
  /** ISO dates slept here. */
  days: readonly string[];
}

/** Whether a place is on the drive: one with a travel mode is reached another
 *  way and stays out of the day's route and the trip's. */
const isDriven = (place: { mode?: TravelMode }) => place.mode === undefined;

/** Whether a place is where a flight lands, which splits the drive around it. */
const isLanding = (place: { mode?: TravelMode }) => place.mode === 'plane';

/** A day's steps that happen somewhere, in the order the day is read. */
export function dayPins(day: DayCard): readonly MapPin[] {
  if (!day.date) return [];
  const date = day.date;
  return orderedEvents(day).flatMap((event) =>
    event.place
      ? [
          {
            id: event.id,
            date,
            label: event.label,
            time: event.time,
            end: event.end,
            night: event.night,
            kind: event.kind,
            query: event.place.query,
            coords: event.place.coords,
            mode: event.place.mode,
            from: event.place.from,
          },
        ]
      : [],
  );
}

/** The date the map shows a day by, when the day has pins of its own to
 *  show; a day without them has no map of its own to open. */
export function dayMapDate(day: DayCard): string | undefined {
  return dayPins(day).length > 0 ? day.date : undefined;
}

export function tripPins(trip: Trip): readonly MapPin[] {
  return (trip.itinerary ?? []).flatMap((day) => dayPins(day));
}

/** What Google Maps finds a stay by: its own words, else its point. */
export function stayQuery(stay: StayCard): string | undefined {
  return stay.mapQuery ?? (stay.coords ? `${String(stay.coords[0])},${String(stay.coords[1])}` : undefined);
}

function bedOf(stay: StayCard | undefined): MapBed | undefined {
  const query = stay && stayQuery(stay);
  if (!stay?.coords || !stay.id || !query) return undefined;
  return {
    id: stay.id,
    name: stay.name,
    query,
    coords: stay.coords,
    days: stay.days ?? [],
  };
}

export function tripBeds(trip: Trip): readonly MapBed[] {
  return (trip.stays ?? []).flatMap((stay) => {
    const bed = bedOf(stay);
    return bed ? [bed] : [];
  });
}

/** True when a trip's map is drawn from its day plan rather than a hand list. */
export function hasDayPlaces(trip: Trip): boolean {
  return tripPins(trip).length > 0;
}

/** The line a map draws and frames: the stored road, or for a trip without one
 *  (flown, or by ferry) its bases in route order, which the maps draw dashed
 *  so it does not read as a road. */
export function tripLine(trip: Trip): { coords: readonly Coords[]; road: boolean } {
  const road = trip.routeCoordinates ?? [];
  if (road.length > 1) return { coords: road, road: true };
  return { coords: routeStops(trip).map((stop) => stop.coords), road: false };
}

/** Where a base's name stands beside its mark on a map without a road: away
 *  from a base so near that the two share a spot at whole-trip zoom, else to
 *  the right. */
export function nameSide(stop: Stop, stops: readonly Stop[]): 'left' | 'right' {
  const near = stops.find((other) => other !== stop && distanceKm(stop.coords, other.coords) < 80);
  return near && stop.coords[1] < near.coords[1] ? 'left' : 'right';
}

/* -------------------------------------------------------------------------- */
/*  Google Maps                                                                */
/* -------------------------------------------------------------------------- */

export function placeUrl(query: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

/** Google Maps takes at most nine stops between origin and destination in its
 *  app and on desktop; a mobile browser takes three. The app is what opens on
 *  a phone, so nine is the working limit. */
export const MAX_WAYPOINTS = 9;

type RoutedMode = Exclude<TravelMode, 'boat' | 'plane'>;

const TRAVEL_MODES: Record<RoutedMode, string> = { walk: 'walking', transit: 'transit' };

/** Whether Google Maps can route the way a place is reached: it cannot route
 *  a boat or a flight, so such a place has only its place link. */
export const hasDirections = (mode?: TravelMode): mode is RoutedMode | undefined => mode !== 'boat' && mode !== 'plane';

/** Directions to a place. Driving unless the place says how it is reached;
 *  a place without directions (`hasDirections`) opens as itself. */
export function directionsUrl(
  origin: string | undefined,
  destination: string,
  waypoints: readonly string[] = [],
  mode?: TravelMode,
): string {
  if (!hasDirections(mode)) return placeUrl(destination);
  const params = new URLSearchParams({ api: '1', destination, travelmode: mode ? TRAVEL_MODES[mode] : 'driving' });
  if (origin) params.set('origin', origin);
  if (waypoints.length > 0) params.set('waypoints', waypoints.slice(0, MAX_WAYPOINTS).join('|'));
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

export interface RouteStop {
  query: string;
  coords: Coords;
}

export interface DayStops {
  origin: RouteStop;
  destination: RouteStop;
  waypoints: readonly RouteStop[];
}

interface DayPlace extends RouteStop {
  /** The step's pin, where this place is reached by plane. */
  landing?: MapPin;
  /** The first place after a flight of the day's transport box, which no step of the day lands at. */
  flown?: boolean;
  /** Where the boat leaves from, when this place is the far side of a crossing. */
  crossedFrom?: RouteStop;
}

/** Whether a boat carries the day over to the side it sleeps on, so no drive
 *  joins its two ends. A boat trip out and back, to an island and home to the
 *  same bed, is not one. */
const isCrossing = (pin: MapPin, morning?: RouteStop, evening?: RouteStop): boolean =>
  pin.mode === 'boat' && pin.from !== undefined && morning !== undefined && evening !== undefined &&
  morning.query !== evening.query && distanceKm(pin.coords, evening.coords) < distanceKm(pin.from.coords, evening.coords) &&
  distanceKm(pin.from.coords, morning.coords) < distanceKm(pin.coords, morning.coords);

/** The places a day moves between, in order: the bed woken up in, every step
 *  driven, flown or crossed by boat to that is not an alternative, and the bed
 *  slept in. */
function daySequence(trip: Trip, day: DayCard, index: number): readonly DayPlace[] {
  const previous = index > 0 ? trip.itinerary?.[index - 1] : undefined;
  const morning = previous ? bedOf(stayForDay(trip, previous)) : undefined;
  const evening = bedOf(stayForDay(trip, day));
  const crosses = (pin: MapPin) => isCrossing(pin, morning, evening);
  const pins = dayPins(day)
    .filter((pin) => pin.kind !== 'optional' && (isDriven(pin) || isLanding(pin) || crosses(pin)))
    .map((pin): DayPlace => ({
      query: pin.query,
      coords: pin.coords,
      landing: isLanding(pin) ? pin : undefined,
      crossedFrom: crosses(pin) ? pin.from : undefined,
    }));
  return withFlights([...(morning ? [morning] : []), ...pins, ...(evening ? [evening] : [])], day.transport?.ports);
}

/** The day's transport box flies between its ports, which no step of the day says: the first place
 *  on the arrival side of each flight is where the drive starts again, as after a flight step. The
 *  flights drawn (`tripFlights`) stay the steps' own, since the ports are only the screen's. */
function withFlights(places: readonly DayPlace[], ports: readonly Port[] = []): readonly DayPlace[] {
  const landings = new Set<number>();
  ports.slice(1).forEach((to, i) => {
    const from = ports[i];
    if (!from || to.mode !== 'plane') return;
    const arrived = (place: DayPlace) => distanceKm(place.coords, to.coords) < distanceKm(place.coords, from.coords);
    const first = places.findIndex((place, at) => at > 0 && arrived(place) && !arrived(places[at - 1]!));
    if (first > 0) landings.add(first);
  });
  return places.map((place, at) => (landings.has(at) ? { ...place, flown: true } : place));
}

const asStop = ({ query, coords }: RouteStop): RouteStop => ({ query, coords });

/** The drive through places in order, when they go anywhere. */
function driveThrough(places: readonly DayPlace[]): DayStops | undefined {
  const origin = places[0];
  const destination = places[places.length - 1];
  // Drop a stop only where it repeats its neighbour: a step at the bed you
  // just left or are about to reach. A midday call at the bed (bags in before
  // a walk) is part of the drive and stays in it.
  const sequence = places.filter((stop, i) => i === 0 || stop.query !== places[i - 1]?.query);
  // A day spent at the base with nothing to drive to is not a route.
  if (!origin || !destination || sequence.length < 2) return undefined;
  return {
    origin: asStop(origin),
    destination: asStop(destination),
    waypoints: sequence.slice(1, -1).slice(0, MAX_WAYPOINTS).map(asStop),
  };
}

/**
 * The day as one drive: from the bed you woke up in to the bed you sleep in,
 * through every step that is not an alternative. An optional row is "instead
 * of" or "only if there is time", so it gets its own link on the map rather
 * than a place in the route; so does a step reached on foot or by transit,
 * which is no part of the drive. A flight or a boat crossing splits the day, and
 * its drive is the first part that goes anywhere: to the airport or the pier, or
 * from the one landed at.
 * The Google Maps link and the road line drawn on the map
 * (`scripts/road-route.ts`) both come from here, so they cannot differ.
 */
export function dayStops(trip: Trip, day: DayCard, index: number): DayStops | undefined {
  const parts: DayPlace[][] = [[]];
  for (const place of daySequence(trip, day, index)) {
    // The drive ends where the boat leaves, also where no step of its own says so.
    const closing = parts[parts.length - 1]!;
    const pier = place.crossedFrom;
    const last = closing.at(-1);
    if (pier && last && distanceKm(last.coords, pier.coords) > 1) closing.push(pier);
    if (place.landing || place.flown || pier) parts.push([]);
    parts[parts.length - 1]!.push(place);
  }
  return parts.map(driveThrough).find(Boolean);
}

export interface DayRoute {
  origin: string;
  destination: string;
  waypoints: readonly string[];
  url: string;
}

export function dayRoute(trip: Trip, day: DayCard, index: number): DayRoute | undefined {
  const stops = dayStops(trip, day, index);
  if (!stops) return undefined;
  const waypoints = stops.waypoints.map((stop) => stop.query);
  return {
    origin: stops.origin.query,
    destination: stops.destination.query,
    waypoints,
    url: directionsUrl(stops.origin.query, stops.destination.query, waypoints),
  };
}

/**
 * The whole trip as one route: arrival, every bed in order with the `via`
 * places between them, departure. Google allows nine stops in between, so a
 * `via` place is added only where the fastest road between two beds is not the
 * one driven, and on a long trip the last beds fall past the cap. Google
 * cannot drive a flight, so on a trip with one between its bases the route is
 * the main group's (`frameGroup`): from the airport landed at, through its
 * beds, to the one flown out of.
 */
export function tripRouteUrl(trip: Trip): string | undefined {
  const { landing, takeOff } = mainGroup(trip) ?? {};
  const days = (trip.itinerary ?? []).flatMap((day) => {
    const date = day.date ?? '';
    if ((landing && date < landing.date) || (takeOff && date > takeOff.date)) return [];
    let events = orderedEvents(day);
    if (date === landing?.date) events = events.slice(events.findIndex((event) => event.id === landing.id) + 1);
    if (date === takeOff?.date) events = events.slice(0, events.findIndex((event) => event.id === takeOff.id));
    return [{ day, events, sleeps: date !== takeOff?.date }];
  });
  const driven = days.flatMap(({ day, events }) =>
    day.date
      ? events.flatMap((event) => (event.kind !== 'optional' && event.place && isDriven(event.place) ? [event.place.query] : []))
      : [],
  );
  const first = landing?.to.query ?? driven[0];
  const last = takeOff?.from.query ?? driven.at(-1);
  if (!first || !last) return undefined;
  const stops: string[] = [];
  for (const { day, events, sleeps } of days) {
    for (const event of events) {
      if (event.place?.via && isDriven(event.place)) stops.push(event.place.query);
    }
    const bed = sleeps ? bedOf(stayForDay(trip, day)) : undefined;
    if (bed && stops[stops.length - 1] !== bed.query) stops.push(bed.query);
  }
  if (stops.length === 0) return undefined;
  return directionsUrl(first, last, stops);
}

/* -------------------------------------------------------------------------- */
/*  Flights                                                                    */
/* -------------------------------------------------------------------------- */

export interface Flight {
  /** The id of the step that lands. */
  id: string;
  date: string;
  label: Text;
  /** Where the day was before it: where the road is cut and where the main
   *  group of bases is left from. */
  from: RouteStop;
  /** Where it takes off and the line is drawn from: the landing place's
   *  `from` (the airport), else `from`. */
  start: RouteStop;
  to: RouteStop;
  /** The bed slept in that night, when it is on the landing's side: the road
   *  resumes there if the way from the airport was not that day's drive. */
  night?: RouteStop;
}

const flightsOf = new WeakMap<Trip, readonly Flight[]>();

/** Each flight of the trip, from where the day was before it to where it
 *  lands. Read from the day plan, never from the road, which has no air in it.
 *  Worked out once per trip object. */
export function tripFlights(trip: Trip): readonly Flight[] {
  const known = flightsOf.get(trip);
  if (known) return known;
  const flights = (trip.itinerary ?? []).flatMap((day, index) => {
    const places = daySequence(trip, day, index);
    const bed = bedOf(stayForDay(trip, day));
    return places.flatMap((place, i) => {
      const before = places[i - 1];
      const { landing } = place;
      if (!landing || !before) return [];
      const night =
        bed && distanceKm(bed.coords, place.coords) < distanceKm(bed.coords, before.coords) ? asStop(bed) : undefined;
      const start = asStop(landing.from ?? before);
      return [{ id: landing.id, date: landing.date, label: landing.label, from: asStop(before), start, to: asStop(place), night }];
    });
  });
  flightsOf.set(trip, flights);
  return flights;
}

/** A flight as the line a map draws for it. */
export const flightLine = (flight: Flight): readonly Coords[] => [flight.start.coords, flight.to.coords];

/** How near a vertex of the road must be to an end of a flight to be that end:
 *  an airport and its approach roads, not the next district. */
const FLIGHT_END_KM = 5;

/** Where the road is cut: what carries the day without a road, and the bed on
 *  its far side when the road resumes there. */
type Cut = Pick<Flight, 'date' | 'from' | 'to' | 'night'>;

/** The trip's boat crossings (`isCrossing`), each with the bed slept in on its
 *  far side. */
function tripCrossings(trip: Trip): readonly Cut[] {
  return (trip.itinerary ?? []).flatMap((day, index) =>
    daySequence(trip, day, index).flatMap((place): Cut[] =>
      place.crossedFrom
        ? [{ date: day.date ?? '', from: asStop(place.crossedFrom), to: asStop(place), night: bedOf(stayForDay(trip, day)) }]
        : []));
}

/** What the road is cut at: the trip's flights and its boat crossings. */
const roadCuts = (trip: Trip): readonly Cut[] => [...tripFlights(trip), ...tripCrossings(trip)];

/** A road line cut where a flight or a crossing jumps it: at an edge with one
 *  end at its start and the other at its landing, or at that night's bed, in
 *  either order. Every vertex is kept; a line without such an edge is one
 *  piece. */
function roadPieces(line: readonly Coords[], cuts: readonly Cut[]): readonly (readonly Coords[])[] {
  if (line.length === 0) return [];
  if (cuts.length === 0) return [line];
  const jumps = (a: Coords, b: Coords) =>
    cuts.some(({ from, to, night }) => {
      // A short crossing's two piers must not both be near one stretch of road.
      const near = Math.min(FLIGHT_END_KM, distanceKm(from.coords, to.coords) / 3);
      const at = (point: Coords, stop: RouteStop) => distanceKm(point, stop.coords) <= near;
      return [to, night].some((end) => end !== undefined && ((at(a, from) && at(b, end)) || (at(a, end) && at(b, from))));
    });
  const pieces: Coords[][] = [[line[0]!]];
  for (let i = 1; i < line.length; i += 1) {
    if (jumps(line[i - 1]!, line[i]!)) pieces.push([]);
    pieces[pieces.length - 1]!.push(line[i]!);
  }
  return pieces;
}

/** What a map draws of a trip's travel: `tripLine` cut at the flights and boat
 *  crossings, the flights themselves, and both as the lines over the gaps. */
export function tripDrawing(trip: Trip): {
  pieces: readonly (readonly Coords[])[];
  flights: readonly Flight[];
  jumps: readonly { date: string; line: readonly Coords[] }[];
  road: boolean;
} {
  const { coords, road } = tripLine(trip);
  const flights = tripFlights(trip);
  const crossings = tripCrossings(trip);
  return {
    pieces: roadPieces(coords, road ? roadCuts(trip) : []),
    flights,
    jumps: [
      ...flights.map((flight) => ({ date: flight.date, line: flightLine(flight) })),
      ...crossings.map(({ date, from, to }) => ({ date, line: [from.coords, to.coords] })),
    ],
    road,
  };
}

/** Whether a map names the bases beside their marks (`nameSide`): without a
 *  road, or on a trip with a flight, where they can share a spot. */
export const namesBases = ({ road, flights }: { road: boolean; flights: readonly Flight[] }) => !road || flights.length > 0;

/** Every step with a place, with the base it is done from. */
function tripSpots(trip: Trip): readonly { event: DayEvent; stopId?: string; coords: Coords }[] {
  return (trip.itinerary ?? []).flatMap((day) =>
    day.events.flatMap((event) => (event.place ? [{ event, stopId: day.stopId, coords: event.place.coords }] : [])));
}

/** Where flights part a trip's bases into groups, the group with the most
 *  nights, with the flight into it and the one out of it. */
function mainGroup(trip: Trip): { bases: readonly Stop[]; landing?: Flight; takeOff?: Flight } | undefined {
  const flights = tripFlights(trip);
  if (flights.length === 0) return undefined;
  const groups: Stop[][] = [];
  let previous: Stop | undefined;
  for (const stop of routeStops(trip)) {
    const left = previous?.from;
    if (left === undefined || flights.some((flight) => left < flight.date && flight.date <= stop.from)) groups.push([]);
    groups[groups.length - 1]!.push(stop);
    previous = stop;
  }
  if (groups.length < 2) return undefined;
  const nights = (group: readonly Stop[]) => group.reduce((sum, stop) => sum + stop.nights, 0);
  const bases = groups.reduce((most, group) => (nights(group) > nights(most) ? group : most));
  const arrived = bases[0]!.from;
  const lastBase = bases[bases.length - 1]!.from;
  return {
    bases,
    landing: flights.filter((flight) => flight.date <= arrived).at(-1),
    takeOff: flights.find((flight) => flight.date > lastBase),
  };
}

/** What the whole-trip view frames on a trip flown between its bases: the group
 *  of bases with the most nights, the steps done from them and its airports,
 *  so the flights run off the edge. Undefined without such a flight, where the
 *  view frames the whole trip. */
export function frameGroup(trip: Trip): { bases: readonly Stop[]; coords: readonly Coords[] } | undefined {
  const group = mainGroup(trip);
  if (!group) return undefined;
  const { bases, landing, takeOff } = group;
  const ids = new Set(bases.map((base) => base.id));
  const steps = tripSpots(trip).flatMap((spot) => (spot.stopId && ids.has(spot.stopId) ? [spot.coords] : []));
  const airports = [landing?.to.coords, takeOff?.from.coords].filter((coords) => coords !== undefined);
  return { bases, coords: [...bases.map((base) => base.coords), ...steps, ...airports] };
}

/* -------------------------------------------------------------------------- */
/*  Boats and the way from home                                                */
/* -------------------------------------------------------------------------- */

export interface Leg {
  date: string;
  mode: 'plane' | 'boat';
  from: RouteStop;
  to: RouteStop;
}

const legLine = (leg: Leg): readonly Coords[] => [leg.from.coords, leg.to.coords];

/** Each boat trip whose place says where it starts; one without a `from` has
 *  no line, since a guess would draw a route nobody takes. */
export function tripBoats(trip: Trip): readonly Leg[] {
  return tripPins(trip).flatMap((pin) =>
    pin.mode === 'boat' && pin.from ? [{ date: pin.date, mode: 'boat' as const, from: asStop(pin.from), to: asStop(pin) }] : []);
}

/** A leg between each two ports a day's transport box passes. */
function portLegs(trip: Trip): readonly Leg[] {
  return (trip.itinerary ?? []).flatMap((day) => {
    const ports = day.transport?.ports ?? [];
    return ports.slice(1).map((to, i): Leg => ({
      date: day.date ?? '',
      mode: to.mode,
      from: asStop(ports[i]!),
      to: asStop(to),
    }));
  });
}

/** The whole way in order: the legs between the ports, and the trip's flights.
 *  Only the screen's map reads the ports, in the whole-way view and on the day
 *  that passes them: `tripFlights`, and so the road cut, the framed group, the
 *  look-back and print, never sees them. */
export function journeyLegs(trip: Trip): readonly Leg[] {
  return [...portLegs(trip), ...flightLegs(trip)].sort((a, b) => a.date.localeCompare(b.date));
}

const flightLegs = (trip: Trip): readonly Leg[] =>
  tripFlights(trip).map((flight) => ({ date: flight.date, mode: 'plane', from: flight.start, to: flight.to }));

/** The legs the trip's own steps travel, the ports left out. */
const stepLegs = (trip: Trip): readonly Leg[] => [...flightLegs(trip), ...tripBoats(trip)];

/** The legs as the map's two line layers. */
const legLines = (legs: readonly Leg[]) => ({
  flights: legs.filter((leg) => leg.mode === 'plane').map(legLine),
  boats: legs.filter((leg) => leg.mode === 'boat').map(legLine),
});

/** Whether a day has anything of its own for a map: a step with a place, or
 *  ports it passes. */
export const hasDayMap = (day: DayCard): boolean => dayPins(day).length > 0 || (day.transport?.ports?.length ?? 0) > 0;

/** What the whole-way view frames: every end of every leg. */
export const journeyFrame = (trip: Trip): readonly Coords[] => journeyLegs(trip).flatMap(legLine);

/* -------------------------------------------------------------------------- */
/*  What stands on the map                                                     */
/* -------------------------------------------------------------------------- */

/** What a place's mark says it is: its glyph, never a colour. */
type MarkKind = 'plane' | 'boat' | 'walk' | 'dot';

const markKind = (mode?: TravelMode): MarkKind =>
  mode === 'plane' || mode === 'boat' || mode === 'walk' ? mode : 'dot';

/** The name a map shows beside a place: its own `name` (an airport's code),
 *  else its query's part before the first comma. */
export const shortName = (place: { query: string; name?: Text }): Text =>
  place.name ?? place.query.split(',')[0]!.trim();

export interface PlaceMark {
  kind: MarkKind;
  coords: Coords;
  name: Text;
  /** The step it stands for and opens; a port has none. */
  event?: DayEvent;
  /** The step a port's mark covers: it opens that one, and is drawn as a port. */
  covers?: DayEvent;
  /** The days that come here. */
  dates: readonly string[];
}

/** Every step's place, and before it where its flight or boat starts. */
function tripMarks(trip: Trip): readonly PlaceMark[] {
  return (trip.itinerary ?? []).flatMap((day) =>
    day.events.flatMap((event) => {
      const { place } = event;
      if (!place) return [];
      const kind = markKind(place.mode);
      const at = (spot: PlaceStart): PlaceMark => ({ kind, coords: spot.coords, name: shortName(spot), event, dates: [day.date ?? ''] });
      return place.from ? [at(place.from), at(place)] : [at(place)];
    }));
}

function portMarks(trip: Trip): readonly PlaceMark[] {
  return (trip.itinerary ?? []).flatMap((day) =>
    (day.transport?.ports ?? []).map((port) => ({ kind: markKind(port.mode), coords: port.coords, name: shortName(port), dates: [day.date ?? ''] })));
}

/** Closer than this two marks are one spot: the drive to an airport and the
 *  flight from it name the same coordinates. */
const SAME_SPOT_KM = 0.05;
const MARK_RANK: Record<MarkKind, number> = { plane: 3, boat: 2, walk: 1, dot: 0 };
const weight = (mark: PlaceMark) =>
  MARK_RANK[mark.kind] * 4 + (mark.event ? 2 : 0) + (mark.event?.kind === 'primary' ? 1 : 0);

/** One mark per spot, the one that says most, with every day that comes there. */
function mergeMarks(marks: readonly PlaceMark[]): readonly PlaceMark[] {
  const merged: PlaceMark[] = [];
  for (const mark of marks) {
    const i = merged.findIndex((other) => distanceKm(other.coords, mark.coords) < SAME_SPOT_KM);
    const other = merged[i];
    if (!other) {
      merged.push(mark);
      continue;
    }
    const [shown, covered] = weight(mark) > weight(other) ? [mark, other] : [other, mark];
    merged[i] = { ...shown, covers: shown.event ? undefined : (shown.covers ?? covered.event), dates: [...new Set([...other.dates, ...mark.dates])] };
  }
  return merged;
}

/* -------------------------------------------------------------------------- */
/*  The map's views                                                            */
/* -------------------------------------------------------------------------- */

/** What a map shows: the whole trip (on a trip flown between its bases, its
 *  main group), today's stretch, the whole way from home and back, one base
 *  and its steps, or one day. */
export type MapScope =
  | { kind: 'whole' }
  | { kind: 'today' }
  | { kind: 'journey' }
  | { kind: 'base'; stopId: string }
  | { kind: 'day'; date: string };

export function scopeMarks(trip: Trip, scope: MapScope): readonly PlaceMark[] {
  if (scope.kind === 'journey') {
    return mergeMarks([...tripMarks(trip).filter((mark) => mark.kind === 'plane'), ...portMarks(trip)]);
  }
  const marks = tripMarks(trip);
  if (scope.kind !== 'day') return mergeMarks(marks);
  return mergeMarks([...marks, ...portMarks(trip)].filter((mark) => mark.dates.includes(scope.date)));
}

/** The bases a view shows: a day the ones it wakes and sleeps at, the whole
 *  way none (it is airports, and the bases would pile up on one spot). */
export function scopeBases(trip: Trip, scope: MapScope): readonly Stop[] {
  if (scope.kind === 'journey') return [];
  if (scope.kind !== 'day') return routeStops(trip);
  const days = trip.itinerary ?? [];
  const index = days.findIndex((day) => day.date === scope.date);
  const ids = new Set([days[index - 1]?.stopId, days[index]?.stopId]);
  return routeStops(trip).filter((stop) => ids.has(stop.id));
}

export type LineKind = 'rest' | 'past' | 'ahead' | 'day' | 'today' | 'flights' | 'boats';

/** The lines of a view. A day draws the rest of the road faint under its own
 *  stretch, which is in the trip colour only when the day is today. */
export function scopeLines(trip: Trip, today: string, scope: MapScope): Record<LineKind, readonly (readonly Coords[])[]> {
  const { pieces, road } = tripDrawing(trip);
  if (scope.kind === 'day') {
    const index = trip.itinerary?.findIndex((day) => day.date === scope.date) ?? -1;
    const stretch = roadPieces(daySegment(trip, index), roadCuts(trip));
    return {
      // Without a road the line from base to base stays as it is.
      rest: road ? pieces : [],
      ahead: road ? [] : pieces,
      past: [],
      day: scope.date === today ? [] : stretch,
      today: scope.date === today ? stretch : [],
      ...legLines([...journeyLegs(trip), ...tripBoats(trip)].filter((leg) => leg.date === scope.date)),
    };
  }
  return {
    ...routeParts(trip, today),
    rest: [],
    day: [],
    ...legLines(scope.kind === 'journey' ? journeyLegs(trip) : stepLegs(trip)),
  };
}

/** The points a view frames. */
export function scopeFrame(trip: Trip, today: string, scope: MapScope): readonly Coords[] {
  const whole = () =>
    frameGroup(trip)?.coords ?? [...tripDrawing(trip).pieces.flat(), ...tripSpots(trip).map((spot) => spot.coords)];
  if (scope.kind === 'journey') return journeyFrame(trip);
  if (scope.kind === 'base') {
    const base = routeStops(trip).find((stop) => stop.id === scope.stopId);
    if (!base) return whole();
    return [base.coords, ...tripSpots(trip).filter((spot) => spot.stopId === base.id).map((spot) => spot.coords)];
  }
  if (scope.kind === 'today') {
    // A day with a flight or a boat is framed with both its ends: that is its travel.
    const stretch = scopeLines(trip, today, { kind: 'day', date: today }).today;
    const travel = stepLegs(trip).filter((leg) => leg.date === today);
    return [...stretch.flat(), ...travel.flatMap(legLine)];
  }
  if (scope.kind === 'day') {
    const lines = scopeLines(trip, today, scope);
    const frame = [
      ...[...lines.day, ...lines.today, ...lines.flights, ...lines.boats].flat(),
      ...scopeMarks(trip, scope).map((mark) => mark.coords),
      ...scopeBases(trip, scope).map((stop) => stop.coords),
    ];
    return frame.length > 0 ? frame : whole();
  }
  return whole();
}

/* -------------------------------------------------------------------------- */
/*  The route line, cut into days                                              */
/* -------------------------------------------------------------------------- */

/**
 * The stretch of road driven on one day. `scripts/road-route.ts` routes each
 * day's drive and records where it sits in the trip's line, so this is a
 * slice, not a guess: a day that loops out from its base and back (a
 * palace, a waterfall) has a stretch of its own, and a day that stays put has none.
 */
export function daySegment(trip: Trip, index: number): readonly Coords[] {
  const date = trip.itinerary?.[index]?.date;
  const span = date ? trip.routeDaySpans?.[date] : undefined;
  if (!span) return [];
  return spanSlice(trip.routeCoordinates ?? [], span);
}

/** A day's stretch of the road line, both ends included. */
function spanSlice(line: readonly Coords[], span: readonly [number, number]): readonly Coords[] {
  return line.slice(span[0], span[1] + 1);
}

/** The ways to a step: its place, by its travel mode, or else what it names
 *  as one (a step on foot or by rideshare carries a map search). A flight's
 *  place is where it lands, not where to catch it, so it is no way there. Two
 *  named ways are told apart by their labels; one is `go`. */
export function stepWays(
  resources: readonly TripResource[],
  place: EventPlace | undefined,
  go: string,
  locale: Locale,
): { key: string; href: string; label: string }[] {
  if (place && !isLanding(place)) return [{ key: 'place', href: directionsUrl(undefined, place.query, [], place.mode), label: go }];
  const named = resources.filter((resource) => resource.kind === 'navigate');
  return named.map((resource) => ({
    key: resource.id,
    href: resourceHref(resource),
    label: named.length > 1 ? t(resource.label, locale) : go,
  }));
}

/** The trip's road split at today: what has been driven, today's stretch,
 *  and what is still ahead, each a run of the stored line in pieces, cut where
 *  a flight or a boat crossing jumps it. Before the trip it is all ahead, after it all behind; a
 *  day without a stretch of its own leaves today empty. */
export function routeParts(
  trip: Trip,
  today: string,
): Record<'past' | 'today' | 'ahead', readonly (readonly Coords[])[]> {
  const { coords: line, road } = tripLine(trip);
  const cuts = road ? roadCuts(trip) : [];
  const parts = (past: readonly Coords[], now: readonly Coords[], ahead: readonly Coords[]) => ({
    past: roadPieces(past, cuts),
    today: roadPieces(now, cuts),
    ahead: roadPieces(ahead, cuts),
  });
  // Without a road nothing is driven: the whole line stays dashed.
  if (!road) return parts([], [], line);
  const spans = Object.entries(trip.routeDaySpans ?? {});
  const phase = tripPhase(trip, today);
  if (phase === 'past') return parts(line, [], []);
  if (spans.length === 0 || phase === 'upcoming') return parts([], [], line);
  // The road behind runs to where today's stretch starts, or to the end of
  // the last stretch before today, so a gap between stretches is drawn too.
  const own = trip.routeDaySpans?.[today];
  const pastEnd = own ? own[0] : Math.max(0, ...spans.filter(([date]) => date < today).map(([, span]) => span[1]));
  const from = own ? own[1] : pastEnd;
  return parts(
    pastEnd > 0 ? line.slice(0, pastEnd + 1) : [],
    own ? spanSlice(line, own) : [],
    line.slice(from),
  );
}

const distancesOf = new WeakMap<Trip, ReadonlyMap<string, number>>();

/** Each day's road in whole km, summed from its stretch of the stored road
 *  line; a day with no stretch of its own has no entry. Keyed by the day's
 *  id, and worked out once per trip object, which never changes after load. */
export function dayDistances(trip: Trip): ReadonlyMap<string, number> {
  const known = distancesOf.get(trip);
  if (known) return known;
  const distances = new Map<string, number>();
  (trip.itinerary ?? []).forEach((day, index) => {
    const segment = daySegment(trip, index);
    if (segment.length < 2) return;
    let km = 0;
    for (let i = 1; i < segment.length; i += 1) km += distanceKm(segment[i - 1]!, segment[i]!);
    distances.set(day.id, Math.round(km));
  });
  distancesOf.set(trip, distances);
  return distances;
}

/** Hands the KML to the browser as a file named after the trip. */
export function downloadTripKml(trip: Trip, locale: Locale): void {
  const blob = new Blob([tripKml(trip, locale)], { type: 'application/vnd.google-earth.kml+xml' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${trip.id}.kml`;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

/* -------------------------------------------------------------------------- */
/*  KML for Google My Maps                                                     */
/* -------------------------------------------------------------------------- */

/** Six-digit `#rrggbb` as KML's `aabbggrr`, `alpha` in hex. */
function kmlColor(hex: string, alpha = 'ff'): string {
  return `${alpha}${hex.slice(5, 7)}${hex.slice(3, 5)}${hex.slice(1, 3)}`.toLowerCase();
}

function kmlPoint(coords: Coords): string {
  return `<Point><coordinates>${String(coords[1])},${String(coords[0])},0</coordinates></Point>`;
}

function kmlLine(coords: readonly Coords[]): string {
  const path = coords.map((c) => `${String(c[1])},${String(c[0])},0`).join(' ');
  return `<LineString><tessellate>1</tessellate><coordinates>${path}</coordinates></LineString>`;
}

/**
 * One KML document for Google My Maps: a pin per step and per bed, and a line
 * per driving day. My Maps imports a file as one layer and caps a map at ten
 * layers, so nothing here depends on folders surviving the import - every
 * name starts with its date, and the list in the app sorts into day order.
 */
export function tripKml(trip: Trip, locale: Locale): string {
  const title = t(trip.title, locale);
  const placemarks: string[] = [];
  const style = (kind: DayEventKind | undefined) =>
    kind === 'primary' ? '#primary' : kind === 'optional' ? '#optional' : '#step';

  for (const bed of tripBeds(trip)) {
    const first = bed.days[0];
    const nights = nightText(bed.days.length, locale);
    placemarks.push(
      `<Placemark><name>${escapeMarkup(`${first ? paddedDate(first) : ''} ${t(bed.name, locale)}`.trim())}</name>` +
        `<description>${escapeMarkup(`${nights}. ${bed.query}`)}</description>` +
        `<styleUrl>#bed</styleUrl>${kmlPoint(bed.coords)}</Placemark>`,
    );
  }
  for (const pin of tripPins(trip)) {
    const label = t(pin.label, locale);
    placemarks.push(
      `<Placemark><name>${escapeMarkup([paddedDate(pin.date), timeLabel(pin, locale), label].filter(Boolean).join(' '))}</name>` +
        `<description>${escapeMarkup(pin.query)}</description>` +
        `<styleUrl>${style(pin.kind)}</styleUrl>${kmlPoint(pin.coords)}</Placemark>`,
    );
  }
  (trip.itinerary ?? []).forEach((day, index) => {
    const segment = daySegment(trip, index);
    if (segment.length < 2 || !day.date) return;
    placemarks.push(
      `<Placemark><name>${escapeMarkup(`${paddedDate(day.date)} ${t(day.title, locale)}`)}</name>` +
        `<styleUrl>#road</styleUrl>${kmlLine(segment)}</Placemark>`,
    );
  });
  const flights = tripFlights(trip);
  for (const flight of flights) {
    placemarks.push(
      `<Placemark><name>${escapeMarkup(`${paddedDate(flight.date)} ${t(flight.label, locale)}`)}</name>` +
        `<styleUrl>#flight</styleUrl>${kmlLine(flightLine(flight))}</Placemark>`,
    );
  }

  const iconStyle = (id: string, color: string, scale: number) =>
    `<Style id="${id}"><IconStyle><color>${color}</color><scale>${String(scale)}</scale>` +
    '<Icon><href>https://maps.google.com/mapfiles/kml/paddle/wht-blank.png</href></Icon></IconStyle></Style>';
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<kml xmlns="http://www.opengis.net/kml/2.2"><Document>',
    `<name>${escapeMarkup(title)}</name>`,
    iconStyle('bed', kmlColor('#1c2a1f'), 1.1),
    iconStyle('primary', kmlColor(ACCENT), 1.1),
    iconStyle('step', kmlColor('#6d8a7a'), 0.9),
    iconStyle('optional', kmlColor('#b4b4b4'), 0.8),
    `<Style id="road"><LineStyle><color>${kmlColor(ACCENT, 'e6')}</color><width>4</width></LineStyle></Style>`,
    ...(flights.length > 0
      ? [`<Style id="flight"><LineStyle><color>${kmlColor('#6d8a7a', 'b3')}</color><width>2</width></LineStyle></Style>`]
      : []),
    ...placemarks,
    '</Document></kml>',
  ].join('\n');
}
