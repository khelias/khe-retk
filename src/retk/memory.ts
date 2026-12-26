import type { BudgetRow, Coords, JournalEntry, Trip, TripStat } from '@/data/types';
import type { Text } from '@/lib/locale';
import { dayDistances, tripDrawing } from '@/lib/trip-map';
import { isoPlusDays, routeStops, tripLastDay } from '@/lib/trip-helpers';

/**
 * What the memory look-back (Mälestus, ADR-015) shows of a trip, framework free.
 * It reads only what the share filter keeps, and the budget total, which the
 * share filter drops: a share site and the demo show the same look-back without
 * it (`tests/memory.test.ts` asserts the pair).
 */
export interface Memory {
  title: Text;
  startDate: string;
  endDate: string;
  /** The trip's authored figures, as the stats band shows them. */
  stats: readonly TripStat[];
  /** A stamp per base, in the order driven. */
  stamps: readonly MemoryStamp[];
  /** The route as drawn, in pieces with a flight or a boat crossing between them: the
   *  road where one was driven, else the bases in order. */
  pieces: readonly (readonly Coords[])[];
  /** Each flight and boat crossing, from where it left to where it landed. */
  jumps: readonly (readonly Coords[])[];
  /** Whether `pieces` are the road driven or only the bases joined. */
  road: boolean;
  days: readonly MemoryDay[];
  /** The longest drive of the trip, where any day was driven. */
  longestDrive?: { dayId: string; date?: string; title: Text; km: number };
  /** The bases stayed at longest, where the trip had more than one. */
  longestStay?: { names: readonly Text[]; nights: number };
  /** The budget's total, the private atlas's only. */
  total?: BudgetRow;
}

export interface MemoryStamp {
  id: string;
  name: Text;
  from: string;
  /** The day the base is left. */
  to: string;
  nights: number;
  coords: Coords;
}

export interface MemoryDay {
  id: string;
  /** The day's number in the trip, from 1. */
  number: number;
  date?: string;
  km?: number;
  title: Text;
  subtitle?: Text;
  journal?: readonly JournalEntry[];
}

const ownEntries = (trip: Trip, date: string | undefined): readonly JournalEntry[] | undefined => {
  const entries = trip.journal?.filter((entry) => entry.date === date) ?? [];
  return entries.length > 0 ? entries : undefined;
};

export function tripMemory(trip: Trip): Memory {
  const distances = dayDistances(trip);
  const stops = routeStops(trip);
  const bases = stops.length > 0 ? stops : (trip.stops ?? []).filter((stop) => stop.nights > 0);
  const stamps = bases.map((stop) => ({
    id: stop.id,
    name: stop.shortName,
    from: stop.from,
    to: isoPlusDays(stop.from, stop.nights),
    nights: stop.nights,
    coords: stop.coords,
  }));
  const days = (trip.itinerary ?? []).map((day, index) => ({
    id: day.id,
    number: index + 1,
    date: day.date,
    km: distances.get(day.id),
    title: day.title,
    subtitle: day.subtitle,
    journal: ownEntries(trip, day.date),
  }));

  let longestDrive: Memory['longestDrive'];
  for (const day of days) {
    if (day.km !== undefined && day.km > 0 && (!longestDrive || day.km > longestDrive.km)) {
      longestDrive = { dayId: day.id, date: day.date, title: day.title, km: day.km };
    }
  }
  const most = Math.max(0, ...stamps.map((stamp) => stamp.nights));
  const longestStay =
    stamps.length > 1 && most > 1
      ? { names: stamps.filter((stamp) => stamp.nights === most).map((stamp) => stamp.name), nights: most }
      : undefined;

  const { pieces, jumps, road } = tripDrawing(trip);
  return {
    title: trip.title,
    startDate: trip.startDate,
    endDate: tripLastDay(trip),
    stats: trip.stats ?? [],
    stamps,
    // Without a road, through the stamps, which a trip without a `route` has too.
    pieces: road ? pieces : stamps.length > 0 ? [stamps.map((stamp) => stamp.coords)] : [],
    jumps: jumps.map((jump) => jump.line),
    road,
    days,
    longestDrive,
    longestStay,
    total: trip.budget?.find((row) => row.total),
  };
}

/** Marks nearer than this are one spot, named once. */
const ONE_SPOT = 16;
/** Two names that run towards each other from marks this near can meet. */
const NAME_REACH = 120;
/** How far apart in height two names stand clear of each other. */
const NAME_HEIGHT = 14;

/** Where each base's name stands beside its mark in the drawing: towards the
 *  middle, or away from a named base beside it across the middle, since the two
 *  would write over each other. Bases at one spot (the start and the end) are
 *  named once, by the longest stay, else the first. */
export function drawnNameSides(marks: readonly (readonly [number, number])[], nights: readonly number[], middle: number): ('left' | 'right' | undefined)[] {
  const nightsAt = (index: number) => nights[index] ?? 0;
  const named = marks.map(([x, y], index) => marks.every(([px, py], other) =>
    other === index || Math.hypot(px - x, py - y) > ONE_SPOT || nightsAt(index) > nightsAt(other) ||
    (nightsAt(index) === nightsAt(other) && index < other)));
  return marks.map(([x, y], index) => {
    if (!named[index]) return undefined;
    const facing = marks.find(([px, py], other) =>
      named[other] && (px > middle) !== (x > middle) && Math.abs(px - x) < NAME_REACH && Math.abs(py - y) < NAME_HEIGHT);
    if (facing) return x < facing[0] ? 'left' : 'right';
    return x > middle ? 'left' : 'right';
  });
}
