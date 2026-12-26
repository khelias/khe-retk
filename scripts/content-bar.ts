/*
 * The mechanical half of the bar a restored past trip must clear ("Restoring a
 * past trip" in docs/trek.md). Truth is the operator's reading on a phone; this
 * checks what a reading would miss: a missing day, a night without a bed, an
 * estimate left in a sum.
 */
import { z } from 'zod';
import { clock, isoDate } from '../src/data/schema';
import type { StoredTrip, StoredTripsDocument } from '../src/data/types';
import { isoPlusDays, tripLastDay } from '../src/lib/trip-helpers';
import { texts } from './site-check';

export const RULES = ['days', 'date', 'primary', 'primary-place', 'time', 'amount', 'night', 'road'] as const;
export type Rule = (typeof RULES)[number];
/** Rules found on the trip as a whole, so an exemption for one names no date. */
const TRIP_WIDE: readonly Rule[] = ['amount', 'road'];

export const contentStatusSchema = z.strictObject({
  scope: z.array(z.string()).readonly(),
  done: z.array(z.string()).readonly(),
  exempt: z
    .array(
      z.strictObject({
        trip: z.string(),
        rule: z.enum(RULES),
        /** Scopes the exemption to one day's findings; without it, the whole trip's. */
        date: isoDate.optional(),
        reason: z.string().trim().min(1),
      })
      .refine((entry) => entry.date === undefined || !TRIP_WIDE.includes(entry.rule), {
        message: 'a trip-wide rule is exempted without a date',
      }),
    )
    .readonly(),
});
export type ContentStatus = z.infer<typeof contentStatusSchema>;

export interface Finding {
  trip: string;
  rule: Rule;
  date?: string;
  message: string;
}

/** A trace shorter than this is a placeholder line, not a road. */
export const MIN_TRACE_POINTS = 20;

/** What keeps one trip below the bar. */
export function tripFindings(trip: StoredTrip): Finding[] {
  const found: Finding[] = [];
  const add = (rule: Rule, message: string, date?: string) => found.push({ trip: trip.id, rule, date, message });
  const days = trip.itinerary ?? [];
  const last = tripLastDay(trip);
  const dates: string[] = [];
  for (let date = trip.startDate; date <= last; date = isoPlusDays(date, 1)) dates.push(date);

  for (const date of dates) {
    const cards = days.filter((day) => day.date === date).length;
    if (cards === 0) add('days', `no day for ${date}`, date);
    if (cards > 1) add('days', `${cards} days for ${date}`, date);
  }
  for (const day of days) {
    const date = day.date;
    if (date === undefined) add('date', `day ${day.id} has no date`);
    else if (date < trip.startDate) add('date', `day ${day.id} on ${date} is before the trip`, date);

    const primaries = day.events.filter((event) => event.kind === 'primary');
    if (primaries.length !== 1) add('primary', `day ${day.id} has ${primaries.length} primary steps, not 1`, date);
    for (const event of primaries) {
      if (!event.place) add('primary-place', `primary step ${event.id} has no place`, date);
    }
    // A step's time is a clock or absent; a night row's word comes from `night`.
    for (const event of day.events) {
      const labels = event.time === undefined ? [] : texts(event.time);
      const [first = ''] = labels;
      if (labels.some((label) => label !== first) || (first !== '' && !clock.safeParse(first).success)) {
        add('time', `step ${event.id} time "${labels.join(' / ')}" is not one clock time`, date);
      }
    }
  }

  const amounts = [
    ...(trip.budget ?? []).map((row) => row.amount),
    ...(trip.budgetNote === undefined ? [] : [trip.budgetNote]),
    ...(trip.money ?? []).map((item) => item.amount),
    ...(trip.stays ?? []).flatMap((stay) => (stay.price === undefined ? [] : [stay.price])),
    ...(trip.resources ?? []).flatMap((resource) => (resource.price === undefined ? [] : [resource.price])),
  ];
  for (const amount of amounts.flatMap(texts)) {
    if (amount.includes('~')) add('amount', `amount "${amount}" is an estimate`);
  }

  for (const date of dates.slice(0, -1)) {
    const bed = (trip.stays ?? []).some(
      (stay) => stay.days?.includes(date) && stay.coords !== undefined && texts(stay.name).every((name) => name.trim() !== ''),
    );
    const aboard = days.some((day) => day.date === date && day.events.some((event) => event.night));
    if (!bed && !aboard) add('night', `the night of ${date} has no named stay with coordinates and no night step`, date);
  }

  // A `routeKey` is resolved against the route registry when the trips load.
  const trace = trip.routeCoordinates?.length ?? 0;
  if (!trip.routeKey && trace < MIN_TRACE_POINTS) {
    add('road', `no registered road and a trace of ${trace} points, fewer than ${MIN_TRACE_POINTS}`);
  }
  return found;
}

/** Status entries naming a trip that is not there, or twice, which would
 *  hide a trip or miscount the progress. `elsewhere` holds the ids TREK has. */
export function statusProblems(status: ContentStatus, document: StoredTripsDocument, elsewhere: readonly string[] = []): string[] {
  const ids = new Set([...document.trips.map((trip) => trip.id), ...elsewhere]);
  const scope = new Set(status.scope);
  const twice = (list: readonly string[]) => list.filter((id, index) => list.indexOf(id) !== index);
  return [
    ...twice(status.scope).map((id) => `scope: ${id} is listed twice`),
    ...twice(status.done).map((id) => `done: ${id} is listed twice`),
    ...status.scope.filter((id) => !ids.has(id)).map((id) => `scope: no trip ${id}`),
    ...status.done.filter((id) => !scope.has(id)).map((id) => `done: ${id} is not in scope`),
    ...status.exempt.filter((entry) => !scope.has(entry.trip)).map((entry) => `exempt: ${entry.trip} is not in scope`),
  ];
}

export function auditContent(
  document: StoredTripsDocument,
  status: ContentStatus,
  elsewhere: readonly string[] = [],
): { problems: string[]; progress: string } {
  const problems = statusProblems(status, document, elsewhere);
  const done = new Set(status.done);
  const used = new Set<ContentStatus['exempt'][number]>();
  const audited = new Set<string>();
  for (const trip of document.trips.filter((candidate) => done.has(candidate.id))) {
    audited.add(trip.id);
    for (const finding of tripFindings(trip)) {
      const exemption = status.exempt.find(
        (entry) =>
          entry.trip === finding.trip && entry.rule === finding.rule && (entry.date === undefined || entry.date === finding.date),
      );
      if (exemption) used.add(exemption);
      else problems.push(`${finding.trip} [${finding.rule}] ${finding.message}`);
    }
  }
  // An exemption on a done trip that excuses nothing has outlived its reason.
  for (const entry of status.exempt.filter((candidate) => audited.has(candidate.trip) && !used.has(candidate))) {
    problems.push(`exempt: ${entry.trip} ${entry.rule}${entry.date ? ` ${entry.date}` : ''} excuses nothing`);
  }
  return { problems, progress: `${done.size}/${new Set(status.scope).size} done` };
}
