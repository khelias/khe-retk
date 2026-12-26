import type { Trip } from '@/data/types';
import { dayDistances } from '@/lib/trip-map';
import { daysBetween, tripLastDay, tripPhase } from '@/lib/trip-helpers';
import { currentDayIndex } from '@/lib/trip-resources';

/** The atlas home's shelf (ADR-016), framework-free: which trips sit on top,
 *  which years are open and which are folded. A trip further ahead than the
 *  next one sits in its year. */

export interface ShelfYear {
  year: string;
  trips: readonly Trip[];
  /** The year's nights away. */
  nights: number;
}

/** A folded row: the fourth latest year alone, or every earlier year as one range. */
export interface ShelfFold {
  /** `2023`, or `2015–2022`. */
  label: string;
  years: readonly ShelfYear[];
}

export interface Shelf {
  /** The trip under way and the next trip ahead. */
  top: readonly Trip[];
  /** The three latest years, newest first. */
  open: readonly ShelfYear[];
  folded: readonly ShelfFold[];
}

const OPEN_YEARS = 3;

export function buildShelf(trips: readonly Trip[], today: string): Shelf {
  const live: Trip[] = [];
  const ahead: Trip[] = [];
  const past: Trip[] = [];
  for (const trip of trips) {
    const phase = tripPhase(trip, today);
    if (phase === 'live') live.push(trip);
    else if (phase === 'upcoming') ahead.push(trip);
    else past.push(trip);
  }
  ahead.sort((a, b) => a.startDate.localeCompare(b.startDate));
  // A trip further ahead than the next waits in its year.
  const [next, ...later] = ahead;
  past.push(...later);
  const top = [...live.sort((a, b) => a.startDate.localeCompare(b.startDate)), ...(next ? [next] : [])];
  // Newest first, within a year too: the year's latest trip leads it, and a
  // year ahead comes before the ones behind.
  past.sort((a, b) => b.startDate.localeCompare(a.startDate));
  const years: { year: string; trips: Trip[]; nights: number }[] = [];
  for (const trip of past) {
    const year = trip.startDate.slice(0, 4);
    const last = years.at(-1);
    if (last?.year === year) {
      last.trips.push(trip);
      last.nights += trip.nights;
    } else years.push({ year, trips: [trip], nights: trip.nights });
  }
  const folded: ShelfFold[] = [];
  const fourth = years[OPEN_YEARS];
  if (fourth) folded.push({ label: fourth.year, years: [fourth] });
  const older = years.slice(OPEN_YEARS + 1);
  if (older.length > 0) {
    const range = older.length === 1 ? older[0]!.year : `${older.at(-1)!.year}–${older[0]!.year}`;
    folded.push({ label: range, years: older });
  }
  return { top, open: years.slice(0, OPEN_YEARS), folded };
}

/** How many trips the years hold, and their nights. */
export function yearCounts(years: readonly ShelfYear[]): { trips: number; nights: number } {
  let trips = 0;
  let nights = 0;
  for (const year of years) {
    trips += year.trips.length;
    nights += year.nights;
  }
  return { trips, nights };
}

/** The road the trip drove, in km, where it has a routed road line; else undefined. */
export function tripKm(trip: Trip): number | undefined {
  let km = 0;
  for (const day of dayDistances(trip).values()) km += day;
  return km > 0 ? km : undefined;
}

/** Whole days from `today` until `iso`, on the calendar. */
export function daysUntil(iso: string, today: string): number {
  return daysBetween(today, iso);
}

/** The day of a trip under way: its place among the itinerary's days when
 *  today is one of them, else counted on the calendar from the start. */
export function tripDayOf(trip: Trip, today: string): { day: number; of: number } {
  const index = currentDayIndex(trip, today);
  if (index >= 0) return { day: index + 1, of: trip.itinerary?.length ?? 0 };
  return { day: daysUntil(today, trip.startDate) + 1, of: daysUntil(tripLastDay(trip), trip.startDate) + 1 };
}
