import { z } from 'zod';
import { ID_MAX, ID_PATTERN } from '../lib/ids';
import { CLOCK_RANGE, clockMinutes, hasEventRoles, isFreeDay, isoPlusDays } from '../lib/trip-helpers';
import { SCHEMA_VERSION } from './schema-version';
import type { StoredTrip } from './types';

/**
 * Runtime schema for a trips document. This mirrors the hand-written contract in
 * `types.ts`; the compile-time drift guard at the bottom fails the build if the
 * two ever disagree. Validation runs at load, so a document the build does not
 * know fails loudly instead of rendering garbage.
 */
export { SCHEMA_VERSION };

/** An entity's id: never changed, never reused, unique per kind in its trip
 *  (checked in `storedTripSchema`). */
export const entityId = z.string().max(ID_MAX).regex(ID_PATTERN, 'expected a lower-case kebab-case id');
export const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'HH:MM');

const localized = z.strictObject({ et: z.string(), en: z.string() });
export const textSchema = z.union([z.string(), localized]);
const text = textSchema;
/** A count of nights: the page adds it to a date. */
const nights = z.number().int().min(0);
/** ISO `YYYY-MM-DD`, the identity a day is referenced by: a day that exists,
 *  since the page does calendar arithmetic on it. */
export const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'expected an ISO YYYY-MM-DD date')
  .refine((value) => {
    const time = Date.parse(`${value}T00:00:00Z`);
    return !Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) === value;
  }, 'no such calendar day');
export const coords = z.tuple([z.number(), z.number()]).readonly();
const emblem = z.enum([
  'ferry', 'waterpark', 'cottage', 'zoo', 'home', 'hotel-house', 'hotel-building', 'sun', 'canyon',
]);

const mapPlace = z.strictObject({
  id: z.string(),
  stopId: z.string(),
  type: z.enum(['logistics', 'view', 'base', 'kids', 'nature', 'walk', 'optional']),
  title: text,
  shortTitle: text,
  day: z.string(),
  coords,
  time: text,
});

/** Written by `scripts/weather-normals.ts`, never by hand: the numbers only
 *  mean something if they came out of the archive. */
export const stopWeather = z.strictObject({
  high: z.number(),
  low: z.number(),
  wet: z.number().min(0).max(1),
  elevation: z.number().optional(),
  basis: z.enum(['normal', 'observed']),
  years: z.string().optional(),
  forecastUrl: z.url().optional(),
});

const stop = z.strictObject({
  id: z.string(),
  shortName: text,
  from: isoDate,
  nights,
  coords,
  weather: stopWeather.optional(),
  photoKey: z.string().optional(),
});

const dayRefs = z.array(isoDate).readonly();

const placeStart = z.strictObject({ query: z.string().min(1), coords, name: text.optional() });

const eventPlace = placeStart.extend({
  via: z.boolean().optional(),
  mode: z.enum(['walk', 'transit', 'boat', 'plane']).optional(),
  from: placeStart.optional(),
});

const port = placeStart.extend({ mode: z.enum(['plane', 'boat']) });

const dayEvent = z.strictObject({
  id: entityId,
  time: text.optional(),
  end: clock.optional(),
  night: z.boolean().optional(),
  label: text,
  sub: text.optional(),
  resourceIds: z.array(z.string()).readonly().optional(),
  strong: z.boolean().optional(),
  kind: z.enum(['primary', 'logistics', 'optional']).optional(),
  highlight: z.boolean().optional(),
  place: eventPlace.optional(),
  noteIds: z.array(z.string()).readonly().optional(),
}).superRefine((event, context) => {
  if (event.time === undefined) {
    if (event.end !== undefined) {
      context.addIssue({ code: 'custom', path: ['end'], message: 'an end needs a time: the step has no start' });
    }
    return;
  }
  const labels = typeof event.time === 'string' ? [event.time] : [event.time.et, event.time.en];
  if (labels.some((label) => CLOCK_RANGE.test(label))) {
    context.addIssue({
      code: 'custom',
      path: ['time'],
      message: 'a range does not go in time: the start is time, the end is end',
    });
  }
  if (event.end === undefined) return;
  const end = clockMinutes(event.end);
  const starts = labels.flatMap((label) => clockMinutes(label) ?? []);
  if (end !== undefined && starts.some((start) => end <= start)) {
    context.addIssue({ code: 'custom', path: ['end'], message: `end ${event.end} is not after the start` });
  }
});

const dayCard = z.strictObject({
  id: entityId,
  date: isoDate.optional(),
  dow: text.optional(),
  dnum: text.optional(),
  mon: text.optional(),
  ferry: z.boolean().optional(),
  emblem: emblem.optional(),
  title: text,
  subtitle: text.optional(),
  events: z.array(dayEvent).readonly(),
  transport: z
    .object({
      title: text,
      icon: z.enum(['ferry', 'plane']).optional(),
      rows: z.array(z.strictObject({ k: text, v: text })).readonly(),
      ports: z.array(port).readonly().optional(),
    })
    .optional(),
  stopId: z.string().optional(),
  photoKey: z.string().optional(),
  load: z.enum(['rest', 'easy', 'active', 'heavy']).optional(),
  weatherStopId: z.string().optional(),
}).superRefine((day, context) => {
  const primaryCount = day.events.filter((event) => event.kind === 'primary').length;
  if (hasEventRoles(day) && !isFreeDay(day) && primaryCount !== 1) {
    context.addIssue({
      code: 'custom',
      path: ['events'],
      message: 'A focused day must have exactly one primary event',
    });
  }
  // The main experience is a highlight already, and a day without roles keeps
  // every row in recap, so the mark would mean nothing on either.
  if (day.events.some((event) => event.highlight && (event.kind === 'primary' || event.kind === undefined))) {
    context.addIssue({
      code: 'custom',
      path: ['events'],
      message: 'highlight belongs on a logistics or optional step of a day with a primary one',
    });
  }
  // The day rail needs something to print, and cross-references need an
  // identity. `date` gives both; `dnum` is the display-only fallback of the
  // dateless shape, which is still read though no day in `trips.json` has it.
  if (day.date === undefined && day.dnum === undefined) {
    context.addIssue({
      code: 'custom',
      path: ['date'],
      message: 'A day needs either an ISO date or a dnum label',
    });
  }
});

const storedStayCard = z.strictObject({
  id: entityId,
  name: text,
  url: z.string().optional(),
  meta: text,
  nights: nights.optional(),
  price: text.optional(),
  cancelBy: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}(T([01]\d|2[0-3]):[0-5]\d)?$/, 'expected YYYY-MM-DD or YYYY-MM-DDTHH:MM')
    .optional(),
  checkIn: text.optional(),
  checkOut: text.optional(),
  alert: text.optional(),
  kv: z.array(z.strictObject({ k: text, v: text, href: z.string().optional() })).readonly(),
  mapQuery: z.string().optional(),
  coords: coords.optional(),
  emblem: emblem.optional(),
  photoKey: z.string().optional(),
  days: dayRefs.optional(),
});

const mealCard = z.strictObject({
  id: entityId,
  slot: z.enum(['breakfast', 'lunch', 'dinner', 'supplies']),
  resourceId: z.string(),
  alternatives: z.array(z.string()).readonly().optional(),
  note: text.optional(),
  days: dayRefs,
  time: clock.optional(),
});

const moneyItem = z.strictObject({
  id: entityId,
  label: text,
  amount: text,
  status: z.enum(['paid', 'due', 'optional', 'deposit']),
  date: isoDate.optional(),
  how: text.optional(),
  stayId: z.string().optional(),
  resourceId: z.string().optional(),
});

const budgetRow = z.strictObject({
  label: text,
  sub: text.optional(),
  amount: text,
  total: z.boolean().optional(),
  moneyIds: z.array(z.string()).readonly().optional(),
});

export const noteCard = z.strictObject({
  id: entityId,
  title: text,
  body: text,
  icon: z.enum(['car', 'shield', 'map', 'luggage']).optional(),
  days: dayRefs.optional(),
});

const tripResource = z.strictObject({
  id: z.string(),
  kind: z.enum(['navigate', 'ticket', 'official', 'info']),
  label: text,
  url: z.string().optional(),
  mapQuery: z.string().optional(),
  detail: text.optional(),
  price: text.optional(),
  deadline: text.optional(),
  cost: z.enum(['low', 'low-medium', 'medium', 'medium-high', 'high']).optional(),
  kids: z.boolean().optional(),
  days: dayRefs.optional(),
}).superRefine((resource, context) => {
  // A resource with neither a URL nor a map target renders as a dead label.
  if (!resource.url && !resource.mapQuery) {
    context.addIssue({
      code: 'custom',
      path: ['url'],
      message: 'A resource needs either a url or a mapQuery',
    });
  }
});

const checkItem = z.strictObject({ id: entityId, strong: text.optional(), text, note: text.optional() });

export const heroArtSchema = z.enum([
  'beach-tropic',
  'beach-med',
  'beach-sunset',
  'city-dusk',
  'city-day',
  'mountains',
  'aurora',
  'pyramids',
  'mesa',
  'cottage',
  'tower',
  'arch',
  'harbour',
]);

export const colorSchema = z.string().regex(/^#[0-9a-f]{6}$/i, 'expected a six-digit hex colour');
export const partySchema = z.strictObject({
  adults: z.number().int().min(1),
  childAges: z.array(z.number().int().min(0).max(17)).readonly(),
});

/** Long enough that the share URL cannot be guessed or walked: the link is the
 *  only thing standing between a shared trip and the open web. */
export const shareConfigSchema = z.strictObject({
  slug: z.string().regex(/^[a-z0-9]{16,64}$/, 'expected 16-64 lowercase alphanumerics'),
  allowUpcoming: z.boolean().optional(),
  plan: z.boolean().optional(),
  journal: z.boolean().optional(),
  /** The plan share carries the trip's Collab notes and links (ADR-019): the operator's word, per trip. */
  collab: z.boolean().optional(),
});
const journalEntry = z.strictObject({
  id: entityId,
  date: isoDate,
  title: text.optional(),
  story: text.optional(),
  photos: z.array(z.string()).readonly().optional(),
});
export const tripStat = z.strictObject({ value: z.string(), label: text });

const storedTripObject = z.strictObject({
  id: z.string(),
  status: z.enum(['planning', 'live', 'archived']),
  coords,
  title: text,
  shortTitle: text,
  color: colorSchema.optional(),
  subtitle: text.optional(),
  region: text.optional(),
  season: text,
  startDate: isoDate,
  nights,
  travelers: text.optional(),
  party: partySchema.optional(),
  heroImageKey: z.string().optional(),
  heroArt: heroArtSchema.optional(),
  summary: text,
  transportChip: text.optional(),
  itinerary: z.array(dayCard).readonly().optional(),
  stays: z.array(storedStayCard).readonly().optional(),
  meals: z.array(mealCard).readonly().optional(),
  money: z.array(moneyItem).readonly().optional(),
  budget: z.array(budgetRow).readonly().optional(),
  budgetNote: text.optional(),
  notes: z.array(noteCard).readonly().optional(),
  checklist: z.array(checkItem).readonly().optional(),
  resources: z.array(tripResource).readonly().optional(),
  stops: z.array(stop).readonly().optional(),
  route: z.array(z.string()).readonly().optional(),
  mapPlaces: z.array(mapPlace).readonly().optional(),
  routeKey: z.string().optional(),
  routeCoordinates: z.array(coords).readonly().optional(),
  routeDaySpans: z.record(isoDate, z.tuple([z.number().int().min(0), z.number().int().min(0)]).readonly()).optional(),
  stats: z.array(tripStat).readonly().optional(),
  share: shareConfigSchema.optional(),
  journal: z.array(journalEntry).readonly().optional(),
});

/** A step names its links by id, so a typo would render nothing at all rather
 *  than fail. Catch it at load instead. */
export const storedTripSchema = storedTripObject.superRefine((trip, context) => {
  const known = new Set((trip.resources ?? []).map((resource) => resource.id));
  // An id is unique per kind within a trip, so a row's key is (trip, kind, id).
  const uniqueIds = (kind: string, key: string, rows: readonly { id: string }[]) => {
    const seen = new Set<string>();
    rows.forEach((row, index) => {
      if (seen.has(row.id)) {
        context.addIssue({ code: 'custom', path: [key, index, 'id'], message: `duplicate ${kind} id "${row.id}"` });
      }
      seen.add(row.id);
    });
    return seen;
  };
  const itinerary = trip.itinerary ?? [];
  uniqueIds('day', 'itinerary', itinerary);
  // Steps are unique across the trip, not per day.
  const steps = new Set<string>();
  itinerary.forEach((day, dayIndex) => {
    day.events.forEach((event, eventIndex) => {
      if (steps.has(event.id)) {
        context.addIssue({
          code: 'custom',
          path: ['itinerary', dayIndex, 'events', eventIndex, 'id'],
          message: `duplicate step id "${event.id}"`,
        });
      }
      steps.add(event.id);
    });
  });
  const stays = uniqueIds('stay', 'stays', trip.stays ?? []);
  uniqueIds('meal', 'meals', trip.meals ?? []);
  const sums = uniqueIds('money', 'money', trip.money ?? []);
  // A budget row lists the sums it adds up: each must exist, and belong to
  // one row only, or the rows' sheets would count it twice.
  const rowOf = new Map<string, number>();
  (trip.budget ?? []).forEach((row, rowIndex) => {
    // The total opens nothing: a sum listed there would show nowhere.
    if (row.total && row.moneyIds) {
      context.addIssue({ code: 'custom', path: ['budget', rowIndex, 'moneyIds'], message: 'the total row lists no sums' });
    }
    (row.moneyIds ?? []).forEach((id, idIndex) => {
      const path = ['budget', rowIndex, 'moneyIds', idIndex];
      const other = rowOf.get(id);
      if (!sums.has(id)) context.addIssue({ code: 'custom', path, message: `unknown money id "${id}"` });
      else if (other === rowIndex) context.addIssue({ code: 'custom', path, message: `money "${id}" is listed twice in this row` });
      else if (other !== undefined) context.addIssue({ code: 'custom', path, message: `money "${id}" is already in budget row ${String(other)}` });
      else rowOf.set(id, rowIndex);
    });
  });
  uniqueIds('checklist', 'checklist', trip.checklist ?? []);
  uniqueIds('note', 'notes', trip.notes ?? []);
  uniqueIds('journal', 'journal', trip.journal ?? []);
  // A step binds a rule by id: the id must exist once, and the rule must
  // govern the step's day, or it would render on a day it does not list.
  const notes = new Map((trip.notes ?? []).map((note) => [note.id, note.days] as const));
  // A step that names a meal's pick carries that meal, so it may do so only on
  // a day the meal is eaten; on any other day the meal would silently vanish
  // from the step it was meant to sit in.
  const pickDays = new Map<string, Set<string>>();
  for (const meal of trip.meals ?? []) {
    const days = pickDays.get(meal.resourceId) ?? new Set<string>();
    for (const date of meal.days) days.add(date);
    pickDays.set(meal.resourceId, days);
  }
  (trip.itinerary ?? []).forEach((day, dayIndex) => {
    day.events.forEach((event, eventIndex) => {
      const at = ['itinerary', dayIndex, 'events', eventIndex];
      (event.noteIds ?? []).forEach((id, idIndex) => {
        const path = [...at, 'noteIds', idIndex];
        if (!notes.has(id)) {
          context.addIssue({ code: 'custom', path, message: `unknown note id "${id}"` });
        } else if (day.date && !(notes.get(id) ?? []).includes(day.date)) {
          context.addIssue({ code: 'custom', path, message: `note "${id}" does not list ${day.date} in its days` });
        }
      });
      (event.resourceIds ?? []).forEach((id, idIndex) => {
        const path = [...at, 'resourceIds', idIndex];
        if (!known.has(id)) {
          context.addIssue({ code: 'custom', path, message: `unknown resource id "${id}"` });
        }
        const days = pickDays.get(id);
        if (days && !(day.date && days.has(day.date))) {
          context.addIssue({
            code: 'custom',
            path,
            message: `"${id}" is a meal pick, but no meal with it lists ${day.date ?? 'this day'}`,
          });
        }
      });
    });
  });
  // A base's span is its first day plus its nights, and a stay's is its first
  // night to the morning after its last: both hold only while the days chain.
  // Day spans index into the inline line, so they stand only beside one.
  for (const [date, [first, last]] of Object.entries(trip.routeDaySpans ?? {})) {
    const length = trip.routeCoordinates?.length ?? 0;
    if (trip.routeKey !== undefined || first > last || last >= length) {
      context.addIssue({
        code: 'custom',
        path: ['routeDaySpans', date],
        message: `the span ${String(first)}-${String(last)} is outside the trip's inline line of ${String(length)} points`,
      });
    }
  }
  const bases = (trip.route ?? []).flatMap((id) => {
    const index = (trip.stops ?? []).findIndex((stop) => stop.id === id);
    const stop = trip.stops?.[index];
    return stop ? [{ stop, index }] : [];
  });
  bases.forEach(({ stop, index }, order) => {
    const next = bases[order + 1]?.stop;
    const left = isoPlusDays(stop.from, stop.nights);
    if (next && next.from !== left) {
      context.addIssue({
        code: 'custom',
        path: ['stops', index, 'from'],
        message: `"${stop.id}" is left on ${left}, but "${next.id}" is reached on ${next.from}`,
      });
    }
  });
  (trip.stays ?? []).forEach((stay, stayIndex) => {
    if (stay.days && stay.nights !== undefined && stay.nights !== stay.days.length) {
      context.addIssue({
        code: 'custom',
        path: ['stays', stayIndex, 'nights'],
        message: `${String(stay.nights)} nights, but ${String(stay.days.length)} days name the nights slept`,
      });
    }
    (stay.days ?? []).forEach((day, dayIndex) => {
      const previous = stay.days?.[dayIndex - 1];
      if (previous !== undefined && day !== isoPlusDays(previous, 1)) {
        context.addIssue({
          code: 'custom',
          path: ['stays', stayIndex, 'days', dayIndex],
          message: `${day} does not follow ${previous}: a stay's days are its nights, in a row`,
        });
      }
    });
  });
  (trip.money ?? []).forEach((item, itemIndex) => {
    if (item.stayId !== undefined && !stays.has(item.stayId)) {
      context.addIssue({ code: 'custom', path: ['money', itemIndex, 'stayId'], message: `unknown stay id "${item.stayId}"` });
    }
    if (item.resourceId !== undefined && !known.has(item.resourceId)) {
      context.addIssue({
        code: 'custom',
        path: ['money', itemIndex, 'resourceId'],
        message: `unknown resource id "${item.resourceId}"`,
      });
    }
  });
  (trip.meals ?? []).forEach((meal, mealIndex) => {
    [meal.resourceId, ...(meal.alternatives ?? [])].forEach((id, idIndex) => {
      if (known.has(id)) return;
      context.addIssue({
        code: 'custom',
        path: ['meals', mealIndex, idIndex === 0 ? 'resourceId' : 'alternatives'],
        message: `unknown resource id "${id}"`,
      });
    });
  });
});

export const tripsDocumentSchema = z.strictObject({
  schemaVersion: z.literal(SCHEMA_VERSION),
  trips: z.array(storedTripSchema).readonly(),
});

// Compile-time drift guard: the per-trip schema and the hand-written `StoredTrip`
// contract in `types.ts` must be mutually assignable. If either drifts, one of
// these aliases fails to satisfy its constraint and the build breaks. An
// optional field on one side only satisfies both, so every object is strict:
// a key in trips.json the schema does not name fails the load instead of
// vanishing from it. (The
// document wrapper is validated at runtime only, since `schemaVersion` is
// intentionally a literal in the schema but a plain `number` in the type.)
type AssertExtends<T extends U, U> = T;
export type _SchemaMatchesContract = AssertExtends<z.infer<typeof storedTripSchema>, StoredTrip>;
export type _ContractMatchesSchema = AssertExtends<StoredTrip, z.infer<typeof storedTripSchema>>;
