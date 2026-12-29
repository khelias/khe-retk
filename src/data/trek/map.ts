import { distanceKm } from '../../lib/geo';
import { paddedDate, t } from '../../lib/i18n';
import type { Text } from '../../lib/locale';
import { daysBetween, isoPlusDays, tripPhase } from '../../lib/trip-helpers';
import { COLLAB_LINK_PREFIX, COLLAB_NOTE_PREFIX } from '../collab';
import { isoDate } from '../schema';
import type {
  JournalEntry,
  BudgetRow,
  CheckItem,
  Coords,
  DayEvent,
  EventPlace,
  MealCard,
  MealSlot,
  MoneyItem,
  NoteCard,
  NoteIcon,
  StoredDayCard,
  StoredStayCard,
  StoredStop,
  StoredTrip,
  TransportBox,
  TripResource,
} from '../types';
import type { OverlayBase, OverlayTrip } from './overlay';
import type { TrekAccommodation, TrekAssignment, TrekDay, TrekRead, TrekReservation } from './read';
import { safeLink, scrub, secretsOf } from './scrub';
import { IMMICH_PREFIX, TREK_KEY_PREFIX, TREK_UPLOAD } from './paths';
import { PHOTO_ID } from '../photo-id';
import { withoutHidden, type Hidden } from './trim';

/**
 * A TREK trip and its overlay entry as trips' stored trip (ADR-019). Pure: the
 * reader and the tests give it the same answer. What TREK has no place for comes
 * from the overlay; what trips has no place for is left behind, and every
 * booking code the read holds is removed from the result.
 */

/** The tags that say which step a day is built around, which other steps are
 *  worth remembering, and which are only instead of another. */
export const PRIMARY_TAG = 'Päeva põhiasi';
export const HIGHLIGHT_TAG = 'Tipphetk';
export const OPTIONAL_TAG = 'Varuvariant';
/** A Shopping place with this tag is the day's supplies (the meal slot `supplies`); without it, a step. */
export const SUPPLIES_TAG = 'Varud';
/** The budget category of a deposit, whose expense is held money and whose return is a negative one. */
export const DEPOSIT_CATEGORY = 'Tagatisrahad';
/** A place of this category is where the family eats, not a step (Rule 3). */
const EATERY = 'Restaurant';
const SHOPPING = 'Shopping';

/** A day note with one of these icons (a car, a shield, a map, luggage) is a note card, not a step.
 *  By code point, so no emoji is written here. */
const NOTE_ICONS: Readonly<Record<string, NoteIcon>> = {
  '\u{1F697}': 'car',
  '\u{1F6E1}': 'shield',
  '\u{1F5FA}': 'map',
  '\u{1F9F3}': 'luggage',
};

const noteIconOf = (emoji: string | null | undefined): NoteIcon | undefined => NOTE_ICONS[(emoji ?? '').replace(/\uFE0F/g, '').trim()];
/** A flight longer than this is the day's transport, not a step on it. */
const LONG_HAUL_KM = 3000;

const uploadKey = (path: string | null | undefined): string | undefined =>
  path && TREK_UPLOAD.test(path) ? `${TREK_KEY_PREFIX}${path}` : undefined;

const BUDGET_CATEGORY: Readonly<Record<string, Text>> = {
  flights: { et: 'Lennud', en: 'Flights' },
  accommodation: { et: 'Majutus', en: 'Lodging' },
  transport: { et: 'Transport', en: 'Transport' },
  food: { et: 'Toit', en: 'Food' },
  activities: { et: 'Tegevused', en: 'Activities' },
  shopping: { et: 'Ostud', en: 'Shopping' },
  other: { et: 'Muu', en: 'Other' },
};

const clock = (value: string | null | undefined): string | undefined => {
  const match = value ? /(?:^|T|\s)([01]\d|2[0-3]):([0-5]\d)/.exec(value) : null;
  return match ? `${match[1] ?? ''}:${match[2] ?? ''}` : undefined;
};

/** The end of a span, when it is after the start. */
const after = (end: string | undefined, start: string | undefined): string | undefined =>
  end && start && end > start ? end : undefined;

const coordsOf = (lat: number | null | undefined, lng: number | null | undefined): Coords | undefined =>
  typeof lat === 'number' && typeof lng === 'number' ? [lat, lng] : undefined;

const money = (amount: number, currency: string): Text => {
  const sign = amount < 0 ? '\u2212' : '';
  const whole = String(Math.round(Math.abs(amount) * 100) / 100);
  const symbol = currency === 'EUR' ? '€' : currency === 'USD' ? '$' : currency;
  return { et: `${sign}${whole.replace('.', ',')} ${symbol}`, en: symbol.length === 1 ? `${sign}${symbol}${whole}` : `${sign}${whole} ${symbol}` };
};

const season = (start: string): Text => {
  const month = Number(start.slice(5, 7));
  const [et, en] =
    month >= 3 && month <= 5 ? ['Kevad', 'Spring']
    : month >= 6 && month <= 8 ? ['Suvi', 'Summer']
    : month >= 9 && month <= 11 ? ['Sügis', 'Autumn']
    : ['Talv', 'Winter'];
  return { et: `${et} ${start.slice(0, 4)}`, en: `${en} ${start.slice(0, 4)}` };
};

/** The town in a postal address: the last part with no number that is not the
 *  country alone. */
const town = (address: string | null | undefined): string | undefined => {
  const parts = (address ?? '').split(',').map((part) => part.trim()).filter(Boolean);
  const named = parts.slice(0, -1).filter((part) => !/\d/.test(part));
  return named.at(-1) ?? parts[0];
};

interface Stay {
  card: StoredStayCard;
  source: TrekAccommodation;
  base: OverlayBase | undefined;
  from: string;
  to: string;
}

type Link = (url: string | null | undefined) => string | undefined;

function mapStays(read: TrekRead, overlay: OverlayTrip, dateOf: ReadonlyMap<number, string>, link: Link): Stay[] {
  const bookingUrl = new Map(
    read.reservations.flatMap((r) => (r.accommodation_id && r.url ? [[r.accommodation_id, r.url] as const] : [])),
  );
  return read.accommodations
    .flatMap((source) => {
      const from = dateOf.get(source.start_day_id);
      const to = dateOf.get(source.end_day_id);
      if (!from || !to) return [];
      const nights = Math.max(0, daysBetween(from, to));
      const base = overlay.bases.find((candidate) => candidate.stays?.includes(source.id));
      const lines = (source.notes ?? '').split('\n').map((line) => line.trim()).filter(Boolean);
      // The warning sign a TREK note marks itself with.
      const alert = lines.find((line) => line.startsWith('⚠')); // design-lint-allow emoji: read from the note, not drawn
      const kv = lines
        .filter((line) => line !== alert)
        .map((line) => {
          const split = /^([^:]{1,30}):\s+(.+)$/.exec(line);
          return split ? { k: split[1] ?? '', v: split[2] ?? '' } : { k: { et: 'Märkus', en: 'Note' }, v: line };
        });
      const card: StoredStayCard = {
        id: `a${String(source.id)}`,
        name: source.place_name,
        url: link(bookingUrl.get(source.id)),
        meta: base?.meta ?? base?.name ?? town(source.place_address) ?? source.place_name,
        nights,
        checkIn: clock(source.check_in),
        checkOut: clock(source.check_out),
        alert: alert?.replace(/^⚠️?\s*/u, ''), // design-lint-allow emoji: the same sign, taken off
        kv,
        coords: coordsOf(source.place_lat, source.place_lng),
        photoKey: uploadKey(source.place_image),
        days: Array.from({ length: nights }, (_, i) => isoPlusDays(from, i)),
      };
      return [{ card, source, base, from, to }];
    })
    .toSorted((a, b) => a.from.localeCompare(b.from));
}

/** Consecutive stays at one base are one stop, and each stop runs to the next
 *  one, so a night on the way counts to the base left. */
function mapStops(stays: readonly Stay[], dayBases: readonly StoredStop[]): StoredStop[] {
  const groups: { base: OverlayBase | undefined; stays: Stay[] }[] = [];
  // A stay with no point and no base cannot be a stop: the one before runs on.
  for (const stay of stays.filter((s) => s.base?.coords ?? s.card.coords)) {
    const last = groups.at(-1);
    if (last && stay.base && last.base === stay.base) last.stays.push(stay);
    else groups.push({ base: stay.base, stays: [stay] });
  }
  const ids = new Set<string>();
  const nights: StoredStop[] = groups.flatMap((group, index) => {
    const first = group.stays[0];
    if (!first) return [];
    const next = groups[index + 1]?.stays[0];
    const from = first.from;
    const to = next ? next.from : group.stays.reduce((end, stay) => (stay.to > end ? stay.to : end), first.to);
    const coords = group.base?.coords ?? first.card.coords;
    if (!coords) return [];
    let id = group.base?.id ?? `stay-${String(first.source.id)}`;
    while (ids.has(id)) id = `${id}-2`;
    ids.add(id);
    return [{
      id,
      shortName: group.base?.name ?? first.source.place_name,
      from,
      nights: Math.max(0, daysBetween(from, to)),
      coords,
      photoKey: group.base?.photoKey ?? first.card.photoKey,
    }];
  });
  // A base for a day with no night comes before the bed whose day it is, after the one left.
  // The stops run on from one another (the schema holds them to it), so such a base fits only the day
  // the bed changes, or the last morning.
  const edges = new Set([...nights.map((stop) => stop.from), ...nights.slice(-1).map((stop) => isoPlusDays(stop.from, stop.nights))]);
  const taken = new Set(nights.map((stop) => stop.id));
  const waiting = dayBases.filter((one) => edges.has(one.from) && !taken.has(one.id));
  // In the order visited, each before the bed whose day it is, the last morning's after them all.
  return [...nights, ...waiting].toSorted((a, b) => a.from.localeCompare(b.from) || a.nights - b.nights);
}

/** The overlay's bases for a day with no night: the first day a place of theirs is visited, at
 *  its coordinates unless the overlay gives others. `days` are in order. */
function mapDayBases(days: readonly TrekDay[], overlay: OverlayTrip): { stop: StoredStop; places: ReadonlySet<number> }[] {
  return overlay.bases.flatMap((base) => {
    const places = new Set(base.places ?? []);
    for (const day of days) {
      const place = day.assignments.find((a) => places.has(a.place.id))?.place;
      if (!place) continue;
      const coords = base.coords ?? coordsOf(place.lat, place.lng);
      return coords ? [{ stop: { id: base.id, shortName: base.name, from: day.date, nights: 0, coords, photoKey: base.photoKey }, places }] : [];
    }
    return [];
  });
}

interface Row {
  event: DayEvent;
  position: number;
  image?: string;
  transport?: boolean;
  primary?: boolean;
  highlight?: boolean;
  optional?: boolean;
}

/** TREK's order: by position, then a row with a clock in clock order, a row
 *  without one staying behind the row before it. */
function inTrekOrder(rows: readonly Row[]): Row[] {
  // Places, notes and bookings share one order; a stable sort keeps them in
  // that order on a tie.
  // The `~` of an approximate time does not count in the order.
  const startsAt = (row: Row | undefined): string => (typeof row?.event.time === 'string' ? row.event.time.replace(/^~/, '') : '');
  const sorted = rows.toSorted((a, b) => a.position - b.position);
  const groups: Row[][] = [];
  for (const row of sorted) {
    const last = groups.at(-1);
    if (startsAt(row) || !last) groups.push([row]);
    else last.push(row);
  }
  const startOf = (group: readonly Row[]): string => startsAt(group[0]);
  return groups.toSorted((a, b) => startOf(a).localeCompare(startOf(b))).flat();
}

/** Which row is the day's main one, and the roles of the rest. A day with
 *  nothing marked has no roles at all, so its steps read as a plain list. */
function withRoles(rows: readonly Row[]): DayEvent[] {
  if (!rows.some((row) => row.primary || row.highlight || row.optional)) return rows.map((row) => row.event);
  if (rows.every((row) => row.optional)) return rows.map((row) => ({ ...row.event, kind: 'optional' as const }));
  const lead =
    rows.find((row) => row.primary) ??
    rows.find((row) => !row.transport && !row.optional) ??
    rows.find((row) => !row.optional);
  return rows.map((row) => {
    if (row === lead) return { ...row.event, kind: 'primary' as const };
    if (row.optional) return { ...row.event, kind: 'optional' as const, highlight: row.highlight };
    // A highlight sits on a logistics or an optional step, so a marked ordinary
    // step takes the first.
    if (row.transport || row.highlight) return { ...row.event, kind: 'logistics' as const, highlight: row.highlight };
    return row.event;
  });
}

const legMode = (assignment: TrekAssignment): EventPlace['mode'] => {
  const mode = assignment.incoming_leg_transport_mode ?? assignment.leg_transport_mode;
  return mode === 'walking' ? 'walk' : mode === 'transit' ? 'transit' : undefined;
};

const airport = (name: string): string => (/airport|lennujaam/i.test(name) ? name : `${name} airport`);

interface Endpoint {
  name: string;
  code: string;
  coords: Coords;
  time?: string;
  date?: string;
}

const endpointsOf = (reservation: TrekReservation): Endpoint[] =>
  reservation.endpoints
    .toSorted((a, b) => a.sequence - b.sequence)
    .flatMap((end) => {
      const coords = coordsOf(end.lat, end.lng);
      return coords
        ? [{ name: end.name, code: end.code ?? end.name, coords, time: clock(end.local_time), date: end.local_date ?? undefined }]
        : [];
    });

const legsOf = (reservation: TrekReservation): { flight?: string; rows: { k: Text; v: Text }[] } => {
  const metadata = reservation.metadata;
  const rows = (metadata?.legs ?? []).flatMap((leg) => {
    const { from, to, dep_time: dep, arr_time: arr } = leg;
    if (!from || !to) return [];
    return [{ k: leg.flight_number || `${from} → ${to}`, v: `${from}${dep ? ` ${dep}` : ''} → ${to}${arr ? ` ${arr}` : ''}` }];
  });
  return { flight: metadata?.flight_number || metadata?.airline || undefined, rows };
};

/** A long flight as the day's transport box: its legs and its ports. */
function transportBox(flights: readonly TrekReservation[]): { box: TransportBox; names: string } | undefined {
  const parts = flights.map((flight) => ({ ends: endpointsOf(flight), legs: legsOf(flight) }));
  const names = parts.map((part) => part.ends.map((end) => end.name).join(' → ')).join(', ');
  const first = parts[0]?.ends[0];
  const last = parts.at(-1)?.ends.at(-1);
  if (!first || !last) return undefined;
  const rows = parts.flatMap(({ ends, legs }) =>
    legs.rows.length > 0
      ? legs.rows
      : [{ k: legs.flight ?? { et: 'Lend', en: 'Flight' }, v: ends.map((end) => `${end.code}${end.time ? ` ${end.time}` : ''}`).join(' → ') }],
  );
  return {
    names,
    box: {
      title: `${first.name} → ${last.name}`,
      icon: 'plane',
      rows,
      ports: parts.flatMap((part) =>
        part.ends.map((end) => ({ query: airport(end.name), coords: end.coords, mode: 'plane' as const, name: end.code })),
      ),
    },
  };
}

const isLongHaul = (reservation: TrekReservation): boolean => {
  const ends = endpointsOf(reservation);
  const first = ends[0];
  const last = ends.at(-1);
  return reservation.type === 'flight' && !!first && !!last && distanceKm(first.coords, last.coords) > LONG_HAUL_KM;
};

/** A booked ride, flight or crossing as a step. */
function transportRow(reservation: TrekReservation, day: TrekDay, moves: boolean): Row {
  const { date } = day;
  const ends = endpointsOf(reservation);
  const from = ends[0];
  const to = ends.at(-1);
  const sameDay = (value: string | null | undefined) => (value?.slice(0, 10) === date ? clock(value) : undefined);
  const time =
    sameDay(reservation.reservation_time) ?? ends.find((end) => end.date === date && end.time)?.time;
  const end = after(sameDay(reservation.reservation_end_time), time);
  let place: EventPlace | undefined;
  if (reservation.type === 'flight' && from && to && from !== to) {
    place = {
      query: airport(to.name),
      coords: to.coords,
      mode: 'plane',
      name: to.code,
      from: { query: airport(from.name), coords: from.coords, name: from.code },
    };
  } else if (reservation.type === 'ferry' && from && to && ends.length === 2 && moves) {
    place = { query: to.name, coords: to.coords, mode: 'boat', from: { query: from.name, coords: from.coords } };
  }
  return {
    event: {
      id: `r${String(reservation.id)}`,
      label: reservation.title,
      time,
      end,
      sub: reservation.notes ?? undefined,
      place,
    },
    position: reservation.day_positions?.[String(day.id)] ?? reservation.day_plan_position ?? Number.MAX_SAFE_INTEGER,
    transport: true,
  };
}

interface Registry {
  resources: Map<string, TripResource>;
  meals: MealCard[];
  /** Written note cards from the days' notes, one card for the same words on several days. */
  cards: Map<string, NoteCard & { days: string[] }>;
  /** An optional step's own price, by place. */
  optional: Map<number, MoneyItem>;
  link: Link;
}

const mapQueryOf = (place: TrekAssignment['place']): string =>
  place.address ? `${place.name}, ${place.address}` : place.name;

/** Registers a link and answers its id. */
function addResource(registry: Registry, resource: TripResource): string {
  registry.resources.set(resource.id, resource);
  return resource.id;
}

/** A place's links, registered once however often it is visited. */
function placeLinks(registry: Registry, place: TrekAssignment['place']): string[] {
  const ids = [
    addResource(registry, { id: `map-${String(place.id)}`, kind: 'navigate', label: place.name, mapQuery: mapQueryOf(place) }),
  ];
  const website = registry.link(place.website);
  if (website && /^https?:\/\//i.test(website)) {
    ids.push(addResource(registry, { id: `web-${String(place.id)}`, kind: 'official', label: place.name, url: website }));
  }
  return ids;
}

/** A booking's link, when it has one the page may show. */
function bookingLink(registry: Registry, reservation: TrekReservation, kind: 'ticket' | 'info'): string[] {
  const url = registry.link(reservation.url);
  return url ? [addResource(registry, { id: `res-${String(reservation.id)}`, kind, label: reservation.title, url })] : [];
}

function addMeal(registry: Registry, assignment: TrekAssignment, date: string, supplies: boolean): void {
  const { place } = assignment;
  const time = clock(assignment.assignment_time ?? place.place_time);
  const hour = time ? Number(time.slice(0, 2)) : 19;
  const slot: MealSlot = supplies ? 'supplies' : hour < 11 ? 'breakfast' : hour < 16 ? 'lunch' : 'dinner';
  registry.meals.push({
    id: `meal-${String(assignment.id)}`,
    slot,
    resourceId: addResource(registry, {
      id: `eat-${String(place.id)}`,
      kind: 'navigate',
      label: place.name,
      mapQuery: mapQueryOf(place),
    }),
    note: assignment.notes ?? place.notes ?? undefined,
    days: [date],
    time,
  });
}

/** A day note's `time` is its body (TREK's field name says otherwise). Its first line may be the clock,
 *  `Kell 21:00` or `Kell ~11:30`, or `öö` for a night aboard; the rest is the words. */
const NOTE_CLOCK = /^(?:Kell\s+)?(~?)([01]?\d|2[0-3]):([0-5]\d)$/i;

export function noteParts(raw: string | null | undefined): { time?: string; night?: boolean; body?: string } {
  const lines = (raw ?? '').split('\n');
  const first = (lines[0] ?? '').trim();
  const match = NOTE_CLOCK.exec(first);
  const night = !match && first.toLowerCase() === 'öö';
  const body = plainText((match || night ? lines.slice(1) : lines).join('\n')) || undefined;
  if (match) return { time: `${match[1] ?? ''}${(match[2] ?? '').padStart(2, '0')}:${match[3] ?? ''}`, body };
  return night ? { night, body } : { body };
}

/** "A", "A ja B", "A, B ja C". */
const listed = (labels: readonly string[]): string =>
  labels.length < 2 ? (labels[0] ?? '') : `${labels.slice(0, -1).join(', ')} ja ${labels.at(-1) ?? ''}`;

const labelOf = (text: Text): string => t(text, 'et');

function mapDay(
  read: TrekRead,
  day: TrekDay,
  registry: Registry,
  stops: readonly StoredStop[],
  placeStop: ReadonlyMap<number, string>,
): StoredDayCard {
  const { date } = day;
  let weatherStopId: string | undefined;
  const onDay = read.reservations.filter(
    (r) => r.day_id === day.id && r.type !== 'hotel' && !r.accommodation_id && !r.assignment_id,
  );
  const longHaul = onDay.filter(isLongHaul);
  const ferry = onDay.some((r) => r.type === 'ferry');
  const moves = stops.some((stop) => stop.from === date);

  const rows: Row[] = [];
  for (const assignment of day.assignments) {
    // A stay's own row on its check-in day: the stay shows it.
    if (assignment.accommodation_id) continue;
    const { place } = assignment;
    const tags = new Set(place.tags.map((tag) => tag.name));
    const primary = tags.has(PRIMARY_TAG);
    if (place.category?.name === EATERY && !primary) {
      addMeal(registry, assignment, date, false);
      continue;
    }
    if (place.category?.name === SHOPPING && tags.has(SUPPLIES_TAG) && !primary) {
      addMeal(registry, assignment, date, true);
      continue;
    }
    weatherStopId ??= placeStop.get(place.id);
    // A price the budget already holds as an expense is that expense, not a second row.
    const budgeted = read.budget?.items.some((item) => item.place_id === place.id) ?? false;
    if (tags.has(OPTIONAL_TAG) && typeof place.price === 'number' && place.price > 0 && !budgeted && !registry.optional.has(place.id)) {
      registry.optional.set(place.id, {
        id: `price-${String(place.id)}`,
        label: place.name,
        amount: money(place.price, place.currency ?? read.trip.currency ?? 'EUR'),
        status: 'optional',
        date,
      });
    }
    const time = clock(assignment.assignment_time ?? place.place_time);
    const coords = coordsOf(place.lat, place.lng);
    const excluded = !!assignment.route_excluded;
    const image = uploadKey(place.image_url);
    const tickets = read.reservations.flatMap((r) =>
      r.assignment_id === assignment.id ? bookingLink(registry, r, 'ticket') : [],
    );
    rows.push({
      event: {
        id: `p${String(assignment.id)}`,
        label: place.name,
        time,
        end: after(clock(assignment.assignment_end_time ?? place.end_time), time),
        sub: assignment.notes ?? place.notes ?? undefined,
        resourceIds: [...placeLinks(registry, place), ...tickets],
        place: coords
          ? {
              query: place.address ?? place.name,
              coords,
              // Off the car's route: by boat on a day with one, else on foot.
              mode: excluded ? (ferry ? 'boat' : 'walk') : legMode(assignment),
            }
          : undefined,
      },
      position: assignment.order_index,
      image,
      primary,
      highlight: tags.has(HIGHLIGHT_TAG),
      optional: tags.has(OPTIONAL_TAG),
    });
  }
  for (const note of day.notes) {
    const icon = noteIconOf(note.icon);
    const parts = noteParts(note.time);
    if (icon && parts.body) {
      // The same words on several days are one card.
      const key = `${icon}|${note.text}|${parts.body}`;
      const card = registry.cards.get(key) ?? { id: `n${String(note.id)}`, title: note.text, body: parts.body, icon, days: [] };
      card.days.push(date);
      registry.cards.set(key, card);
      continue;
    }
    rows.push({
      event: { id: `n${String(note.id)}`, label: note.text, time: parts.time, night: parts.night, sub: parts.body },
      position: note.sort_order ?? Number.MAX_SAFE_INTEGER,
    });
  }
  for (const reservation of onDay) {
    if (longHaul.includes(reservation)) continue;
    const row = transportRow(reservation, day, moves);
    const links = bookingLink(registry, reservation, 'info');
    if (links.length > 0) row.event = { ...row.event, resourceIds: links };
    rows.push(row);
  }

  const ordered = inTrekOrder(rows);
  const events = withRoles(ordered);
  const lead = ordered.find((row) => row.primary && row.image) ?? ordered.find((row) => row.image);
  const stop =
    stops.find((s) => date >= s.from && date < isoPlusDays(s.from, s.nights)) ??
    // A base for a day with no night owns the day it is visited on, where no bed does.
    stops.find((s) => s.nights === 0 && s.from === date) ??
    // The morning after the last night still belongs to the last base.
    [stops.findLast((s) => s.nights > 0)].find((s) => s && date === isoPlusDays(s.from, s.nights));
  const transport = longHaul.length > 0 ? transportBox(longHaul) : undefined;
  const title = day.title ?? date;
  // The day's own description, else its main step and highlights, else the flight's ports.
  const written = plainText(read.dayDescriptions[String(day.id)] ?? '').replace(/\s*\n\s*/g, ' ');
  const description = written && written !== title ? written : undefined;
  const marked = events.filter((event) => !event.night && (event.kind === 'primary' || event.highlight)).map((event) => labelOf(event.label));
  const built =
    listed(marked.length > 0 ? marked : events.length === 1 && !events[0]?.night ? [labelOf(events[0]?.label ?? '')] : []) || undefined;
  return {
    id: `day-${date.slice(5, 7)}${date.slice(8, 10)}`,
    date,
    title,
    subtitle: description ?? (built && built !== title ? built : undefined) ?? transport?.names,
    weatherStopId,
    events,
    transport: transport?.box,
    stopId: stop?.id,
    photoKey: lead?.image,
  };
}

function mapMoney(read: TrekRead, stays: readonly Stay[]): { money: MoneyItem[]; budget: BudgetRow[] } | undefined {
  const budget = read.budget;
  if (!budget || budget.items.length === 0) return undefined;
  const items = budget.items.toSorted((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0) || a.id - b.id);
  const stayOfBooking = new Map(
    read.reservations.flatMap((r) => (r.accommodation_id ? [[r.id, r.accommodation_id] as const] : [])),
  );
  const money_ = items.map((item): MoneyItem => {
    const accommodation =
      (item.reservation_id ? stayOfBooking.get(item.reservation_id) : undefined) ??
      stays.find((stay) => item.place_id != null && stay.source.place_id === item.place_id)?.source.id;
    const stayId = stays.find((stay) => stay.source.id === accommodation)?.card.id;
    // A deposit is held money, whoever put it up; its return is a negative expense.
    const status = item.category === DEPOSIT_CATEGORY && item.total_price > 0 ? 'deposit' : item.payers.length > 0 ? 'paid' : 'due';
    return {
      id: `m${String(item.id)}`,
      label: item.name,
      amount: money(item.total_price, item.currency ?? budget.currency),
      status,
      // The day an unpaid sum is due: "To pay" lists it by that date. A paid one is no deadline.
      date: status === 'due' ? isoDate.safeParse(item.expense_date).data : undefined,
      how: item.note ?? undefined,
      stayId,
    };
  });
  // Held money is no spend: its category is no row and its net is out of the total.
  const held = budget.by_category[DEPOSIT_CATEGORY] ?? items.filter((item) => item.category === DEPOSIT_CATEGORY).reduce((sum, item) => sum + item.total_price, 0);
  const categories = [...new Set(items.map((item) => item.category))].filter((category) => category !== DEPOSIT_CATEGORY);
  const rows: BudgetRow[] = categories.map((category) => {
    const own = items.filter((item) => item.category === category);
    const sum = budget.by_category[category] ?? own.reduce((total, item) => total + item.total_price, 0);
    return {
      label: BUDGET_CATEGORY[category] ?? category,
      amount: money(sum, budget.currency),
      moneyIds: own.map((item) => `m${String(item.id)}`),
    };
  });
  rows.push({ label: { et: 'Kokku', en: 'Total' }, amount: money(budget.total - held, budget.currency), total: true });
  return { money: money_, budget: rows };
}

const checklist = (read: TrekRead): CheckItem[] =>
  read.todos
    .toSorted((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0) || a.id - b.id)
    .map((todo) => {
      const due = todo.due_date ? paddedDate(todo.due_date) : undefined;
      return {
        id: `t${String(todo.id)}`,
        strong: todo.description ? todo.name : undefined,
        text: todo.description ? todo.description : todo.name,
        note: due ? { et: `Tähtaeg ${due}`, en: `Due ${due}` } : undefined,
      };
    });

/** TREK's editor writes Markdown; the page shows the words. */
const plainText = (markdown: string): string =>
  markdown
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^ {0,3}(#{1,6}|>) ?/gm, '')
    .replace(/\*\*|__|~~|`/g, '')
    .replace(/(^|\s)([*_])([^*_\n]+)\2(?=\s|[.,!?;:]|$)/gm, '$1$3')
    .replace(/<(https?:[^>\s]+)>/g, '$1')
    .replace(/\\([\\`*_[\]()#+.!-])/g, '$1')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

const bySortOrder = (a: { sort_order?: number | null }, b: { sort_order?: number | null }): number =>
  (a.sort_order ?? 0) - (b.sort_order ?? 0);

/** The journal's written entries on the trip's days: no drafts, no TREK placeholders, and of
 *  the photos only those linked from Immich, since TREK serves its uploads to a signed-in
 *  browser alone. */
function mapJournal(read: TrekRead): JournalEntry[] | undefined {
  const dates = new Set(read.days.map((day) => day.date));
  const entries = read.journal
    .filter((entry) => entry.type !== 'skeleton' && !entry.is_draft && !entry.dismissed && dates.has(entry.entry_date))
    .toSorted((a, b) => a.entry_date.localeCompare(b.entry_date) || bySortOrder(a, b) || a.id - b.id)
    .flatMap((entry): JournalEntry[] => {
      const photos = entry.photos
        .toSorted(bySortOrder)
        .flatMap(({ provider, asset_id }) =>
          provider === 'immich' && asset_id && PHOTO_ID.test(asset_id) ? [`${IMMICH_PREFIX}${asset_id}`] : []);
      const title = entry.title?.trim() || undefined;
      const story = plainText(entry.story ?? '') || undefined;
      if (!title && !story && photos.length === 0) return [];
      return [{ id: `j${String(entry.id)}`, date: entry.entry_date, title, story, photos: photos.length > 0 ? photos : undefined }];
    });
  return entries.length > 0 ? entries : undefined;
}

/** The trip's description is its summary, but for the paragraph that starts "Eelarve": the budget's footnote.
 *  The word and its colon are the paragraph's label, not its text. */
const FOOTNOTE = /^Eelarve(?![\p{L}\p{N}])[\s:.\u2013\u2014-]*/u;

export function splitDescription(description: string | null | undefined): { summary: string; footnote?: string } {
  const lines = (description ?? '').split('\n');
  const at = lines.findIndex((line) => FOOTNOTE.test(line.trim()));
  if (at < 0) return { summary: description ?? '' };
  const rest = (lines[at] ?? '').trim().replace(FOOTNOTE, '').trim();
  const footnote = rest.charAt(0).toLocaleUpperCase('et') + rest.slice(1);
  return { summary: lines.filter((_, index) => index !== at).join('\n').trim(), footnote: footnote || undefined };
}

const NOTE_LEAD = /^(\p{Extended_Pictographic})\uFE0F?\s*/u;

/** Collab's notes as trip-wide note cards: a title that starts with one of the four icons says which. */
function collabNotes(read: TrekRead): NoteCard[] {
  return read.collab_notes.flatMap((note) => {
    const body = plainText(note.content ?? '');
    if (!body) return [];
    const lead = NOTE_LEAD.exec(note.title);
    const icon = noteIconOf(lead?.[1]);
    return [{ id: `${COLLAB_NOTE_PREFIX}${String(note.id)}`, title: icon ? note.title.replace(NOTE_LEAD, '') : note.title, body, icon }];
  });
}

/** Collab's links as the trip's own: a page to open, with no step. */
function collabLinks(read: TrekRead, link: Link): TripResource[] {
  return read.collab_links.flatMap((one) => {
    const url = link(one.url);
    // A page to open: no other scheme, whoever typed it in TREK.
    return url && /^https?:\/\//i.test(url) ? [{ id: `${COLLAB_LINK_PREFIX}${String(one.id)}`, kind: 'official' as const, label: one.title, url }] : [];
  });
}

const STATUS = { upcoming: 'planning', live: 'live', past: 'archived' } as const;

/** The shelf's word for where the trip stands on a day. */
export const statusOf = (trip: Parameters<typeof tripPhase>[0], today: string): StoredTrip['status'] =>
  STATUS[tripPhase(trip, today)];

/** `today` (ISO) decides whether the trip is planned, under way or over. */
export function fromTrek(whole: TrekRead, overlay: OverlayTrip, today: string, hidden?: Hidden): StoredTrip {
  if (whole.trip.id !== overlay.trek) {
    throw new Error(`overlay ${overlay.id} is for TREK trip ${String(overlay.trek)}, not ${String(whole.trip.id)}`);
  }
  const read = hidden ? withoutHidden(whole, hidden) : whole;
  const { trip } = read;
  const days = read.days.toSorted((a, b) => a.day_number - b.day_number);
  const dateOf = new Map(days.map((day) => [day.id, day.date]));
  // Of the whole read: a code of a stay left out may still be quoted elsewhere.
  const secrets = secretsOf(whole);
  const link = safeLink(secrets);
  const stays = mapStays(read, overlay, dateOf, link);
  const named = mapDayBases(days, overlay);
  const stops = mapStops(stays, named.map((base) => base.stop));
  // Only a base that became a stop names the day's weather, for each place it was made from.
  const placeStop = new Map(
    named.filter((base) => stops.includes(base.stop)).flatMap((base) => [...base.places].map((place) => [place, base.stop.id] as const)),
  );
  const registry: Registry = { resources: new Map(), meals: [], cards: new Map(), optional: new Map(), link };
  // A trip with no days has only the days its dates make: left out when not one of them holds anything.
  const blank = (day: TrekDay): boolean =>
    !day.title && day.assignments.length === 0 && day.notes.length === 0 && !read.dayDescriptions[String(day.id)]?.trim() &&
    !read.reservations.some((r) => r.day_id === day.id) && !read.accommodations.some((a) => a.start_day_id === day.id || a.end_day_id === day.id);
  const itinerary = days.every(blank) ? undefined : days.map((day) => mapDay(read, day, registry, stops, placeStop));
  const sums = mapMoney(read, stays);
  const money = [...(sums?.money ?? []), ...registry.optional.values()];
  const { summary, footnote } = splitDescription(trip.description);
  // TREK's written cards come first; the overlay's stand in for any TREK has not got by title.
  const written = [...registry.cards.values()];
  const own = [...written, ...collabNotes(read)];
  // By the day notes' titles only: a Collab card a share leaves out must not take the overlay's with it.
  const taken = new Set(written.map((card) => labelOf(card.title)));
  const notes = [...own, ...(overlay.notes ?? []).filter((card) => !taken.has(labelOf(card.title)))];
  for (const resource of collabLinks(read, link)) registry.resources.set(resource.id, resource);
  const todos = checklist(read);
  const nights = overlay.nights ?? Math.max(0, daysBetween(trip.start_date, trip.end_date));
  // Wrapped once more: a bare pair would be flattened into two numbers.
  const visited = days.flatMap((day) =>
    day.assignments.flatMap((a) => {
      const point = coordsOf(a.place.lat, a.place.lng);
      return point ? [point] : [];
    }),
  );
  const points = stops.length > 0 ? stops.map((stop) => stop.coords) : visited.length > 0 ? visited.slice(0, 1) : overlay.coords ? [overlay.coords] : [];
  if (points.length === 0) throw new Error(`${overlay.id}: no stay or place to put the trip on the map`);
  const mean = (axis: 0 | 1) => points.reduce((sum, point) => sum + point[axis], 0) / points.length;

  const mapped: StoredTrip = {
    id: overlay.id,
    status: statusOf({ startDate: trip.start_date, nights, itinerary }, today),
    coords: [mean(0), mean(1)],
    title: trip.title,
    shortTitle: trip.title.split(':')[0]?.trim() ?? trip.title,
    color: overlay.color,
    subtitle: overlay.subtitle,
    region: overlay.region,
    season: overlay.season ?? season(trip.start_date),
    startDate: trip.start_date,
    nights,
    travelers: overlay.travelers,
    party: overlay.party,
    transportChip: overlay.transportChip,
    heroImageKey: overlay.heroImageKey ?? uploadKey(trip.cover_image),
    heroArt: overlay.heroArt,
    summary,
    stats: overlay.stats ?? [
      { value: String(nights), label: nights === 1 ? { et: 'öö', en: 'night' } : { et: 'ööd', en: 'nights' } },
      { value: String(stays.length), label: stays.length === 1 ? { et: 'ööbimispaik', en: 'place to stay' } : { et: 'ööbimispaika', en: 'places to stay' } },
    ],
    routeKey: overlay.routeKey,
    share: overlay.share,
    stops,
    route: stops.map((stop) => stop.id),
    itinerary,
    stays: stays.map((stay) => stay.card),
    meals: registry.meals.length > 0 ? registry.meals : undefined,
    resources: registry.resources.size > 0 ? [...registry.resources.values()] : undefined,
    money: money.length > 0 ? money : undefined,
    budget: sums?.budget,
    checklist: todos.length > 0 ? todos : undefined,
    notes: notes.length > 0 ? notes : undefined,
    budgetNote: footnote ?? overlay.budgetNote,
    journal: mapJournal(read),
  };
  // Serialised once, so keys left undefined are gone as they will be on the wire.
  return scrub(JSON.parse(JSON.stringify(mapped)) as StoredTrip, secrets);
}
