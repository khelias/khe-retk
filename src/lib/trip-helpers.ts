import type { ComponentType, CSSProperties } from 'react';
import type { DayCard, DayEvent, MealCard, PlaceType, Stop, Trip, TripPhase } from '@/data/types';
import { t } from './i18n';
import { type Locale, isLocale } from './locale';

export type LucideIcon = ComponentType<{
  size?: number | string;
  className?: string;
  strokeWidth?: number;
  style?: CSSProperties;
}>;

/** The light `--accent` of `styles.css`, for what a CSS variable cannot reach:
 *  MapLibre paint and the KML export. The maps keep it in both themes, as the
 *  marker CSS does. `tests/design-tokens.test.ts` keeps it equal to the token. */
export const ACCENT = '#b55231';

/** Map-marker fills, drawn from the roadbook palette: terracotta for what the
 *  trip is built around, sage for what it walks through, deep ink for bases. */
export const placeTypeColor: Record<PlaceType, string> = {
  base: '#1C211F',
  kids: ACCENT,
  logistics: '#7C8A86',
  nature: '#667067',
  optional: '#9AA69C',
  view: '#C98A4B',
  walk: '#667067',
};

/** A clock time in a label, `16:00` or `16.00`. */
const CLOCK = /(\d{1,2})[:.](\d{2})/;

/** Minutes past midnight for the first clock time in a label, or `undefined`
 *  when there is none to read - "16-20", "~11:00" and "öö" all occur. */
export function clockMinutes(label: string): number | undefined {
  const match = CLOCK.exec(label);
  return match ? Number(match[1]) * 60 + Number(match[2]) : undefined;
}

/** A clock time to another with a dash between: a range, which belongs in
 *  `time` and `end`, so a step's start still sorts and a row can be past. */
export const CLOCK_RANGE = /\d{1,2}[:.]\d{2}\s*[–-]\s*\d{1,2}[:.]\d{2}/;

/** A focused day: its steps carry roles (`kind`), with exactly one primary,
 *  or none on a free day (`isFreeDay`). A legacy day has no roles and keeps its
 *  authored list: its times are not all parseable, so there is no role or clock
 *  to filter or sort on. */
export function hasEventRoles(day: Pick<DayCard, 'events'>): boolean {
  return day.events.some((event) => event.kind !== undefined);
}

/** A day with nothing planned, only things to do if there is time. */
export function isFreeDay(day: Pick<DayCard, 'events'>): boolean {
  return day.events.length > 0 && day.events.every((event) => event.kind === 'optional');
}

/** What recap keeps of a day: the lead row and the highlights on a focused
 *  day, the whole authored list on a legacy one. `events` is the day's own list or an ordering of it. */
export function recapEvents(day: DayCard, events: readonly DayEvent[] = day.events): readonly DayEvent[] {
  return hasEventRoles(day) ? events.filter(isRemembered) : events;
}

/** What a day keeps once it is travelled: its main experience and the other
 *  things marked as worth remembering. The share filter keeps the same. */
export function isRemembered(event: DayEvent): boolean {
  return event.kind === 'primary' || event.highlight === true;
}

/** The registry ids a meal names, pick first. */
export function mealResourceIds(meal: MealCard): readonly string[] {
  return [meal.resourceId, ...(meal.alternatives ?? [])];
}

/** Every place the meal register names: where we meant to eat, which is
 *  planning wherever it shows up, even on a step. */
export function eateryIds(meals: readonly MealCard[] | undefined): ReadonlySet<string> {
  return new Set((meals ?? []).flatMap(mealResourceIds));
}

/** Whether the practical hub has anything to show. */
export function hasPracticalInfo(trip: Trip): boolean {
  return Boolean(trip.checklist ?? trip.notes ?? trip.budget ?? trip.money) || Boolean(trip.resources?.length);
}

export function stopById(trip: Trip, stopId: string): Stop | undefined {
  return trip.stops?.find((stop) => stop.id === stopId);
}

export function routeStops(trip: Trip): Stop[] {
  return (trip.route ?? [])
    .map((stopId) => stopById(trip, stopId))
    .filter((stop): stop is Stop => stop !== undefined);
}

/** What says when a trip is: its start, its nights and its dated days. */
type TripDates = Pick<Trip, 'startDate' | 'nights' | 'itinerary'>;

/** The last day of the trip: `startDate` plus `nights`, or its last dated
 *  itinerary day when that is later. The two differ when the way home takes a
 *  night of its own, so the flight lands the day after the last bed. A day plan dated only part of the way never ends the
 *  trip early. */
export function tripLastDay(trip: TripDates): string {
  const lastNight = isoPlusDays(trip.startDate, trip.nights);
  return (trip.itinerary ?? []).reduce((last, day) => (day.date && day.date > last ? day.date : last), lastNight);
}

/** Whole days from `from` to `to`, on the calendar. */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

/** An ISO date moved by whole days, on the calendar rather than the clock. */
export function isoPlusDays(iso: string, days: number): string {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** Today as an ISO date in the device's own time zone. `toISOString()` is UTC,
 *  which in America is already tomorrow from the evening. */
export function localIsoDate(date = new Date()): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${String(date.getFullYear())}-${month}-${day}`;
}

/** Where a trip stands against today. The stored `status` is the reader's,
 *  from the dates on the day it read TREK; the page reads the dates. */
export function tripPhase(trip: TripDates, today = localIsoDate()): TripPhase {
  if (today < trip.startDate) return 'upcoming';
  return tripLastDay(trip) < today ? 'past' : 'live';
}

/** True once the trip is over, so the page can open in recap mode. */
export function isTripOver(trip: TripDates, today = localIsoDate()): boolean {
  return tripPhase(trip, today) === 'past';
}

export function mapSearchUrl(query: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

/** The path below the build's base ('' for the atlas home page), so the same
 *  bundle routes at `/` and under a sub-path such as `/trips/`. The caller
 *  validates it against the loaded trips. */
export function routeSlug(pathname = window.location.pathname, base = import.meta.env.BASE_URL): string {
  const root = base.replace(/\/+$/, '');
  const inside = pathname === root || pathname.startsWith(`${root}/`);
  return (inside ? pathname.slice(root.length) : pathname).replace(/^\/+|\/+$/g, '');
}

/** The pathname a slug is served at. Vite's base always ends in `/`. */
export function routePath(slug: string, base = import.meta.env.BASE_URL): string {
  return `${base}${slug}`;
}

export function routeLocale(): Locale {
  const requested = new URLSearchParams(window.location.search).get('lang');
  if (isLocale(requested)) return requested;
  const stored = window.localStorage.getItem('khe-trips-locale');
  if (isLocale(stored)) return stored;
  return 'et';
}

/** The places a trip's title names after its country (`Horvaatia: Split` gives
 *  `Split`), or `undefined` when the title is one known place. */
export function tripPlaces(trip: Pick<Trip, 'title' | 'shortTitle'>, locale: Locale): string | undefined {
  const prefix = `${t(trip.shortTitle, locale)}: `;
  const title = t(trip.title, locale);
  return title.startsWith(prefix) ? title.slice(prefix.length) : undefined;
}
