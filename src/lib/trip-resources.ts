import type {
  BudgetRow,
  DayCard,
  DayEvent,
  MealCard,
  MealSlot,
  MoneyItem,
  MoneyStatus,
  NoteCard,
  StayCard,
  Stop,
  StopWeather,
  Trip,
  TripResource,
} from '@/data/types';
import { dayOfMonth, monthShortOf, nightWord, t, weekdayShort } from './i18n';
import type { Locale, Text } from './locale';
import { clockMinutes, eateryIds, hasEventRoles, isoPlusDays, localIsoDate, mapSearchUrl, mealResourceIds, stopById } from './trip-helpers';

/**
 * Day-scoped views of the trip's shared registries.
 *
 * A day is identified by its ISO `date`, and `TripResource.days`,
 * `StayCard.days` and `NoteCard.days` point at it. Everything here reads that
 * one link in both directions, so a ticket, a park notice or a hotel warning is
 * authored once and rendered both against its day and in the practical hub.
 *
 * A resource reaches a day by either of two bindings, and both are read here so
 * neither has to be repeated: `DayEvent.resourceIds` when it belongs to one step
 * of the day ("navigate, at 10:15, to the visitor centre"), and
 * `TripResource.days` when it belongs to the day as a whole with no step of its
 * own (a park alert you read before setting off).
 */

/** A day's stable key. `date` when the trip has real dates, otherwise its id,
 *  which a legacy day without a date has to offer. */
export function dayKey(day: DayCard): string {
  return day.date ?? day.id;
}

/** DOM id for a day, so the mobile nav and the map can scroll to it. */
export function dayAnchor(day: DayCard): string {
  return `day-${dayKey(day)}`;
}

/** A day's weekday, day number and month as the rail and the day index show
 *  them: from its ISO date, or what its author wrote on a reconstructed day,
 *  which has none. A part the day does not have is empty. */
export function dayMark(day: DayCard, locale: Locale): { dow: string; num: string; mon: string } {
  return day.date
    ? { dow: weekdayShort(day.date, locale), num: dayOfMonth(day.date), mon: monthShortOf(day.date, locale) }
    : { dow: t(day.dow, locale), num: t(day.dnum, locale), mon: t(day.mon, locale) };
}

/** Where a resource actually points: its own page, or a maps search built from
 *  `mapQuery`. The schema guarantees one of the two. */
export function resourceHref(resource: TripResource): string {
  return resource.url ?? mapSearchUrl(resource.mapQuery ?? '');
}

export function resourceById(trip: Trip, id: string): TripResource | undefined {
  return trip.resources?.find((resource) => resource.id === id);
}

/** The registry entries one step of the day carries, in the order the step
 *  names them. */
function resourcesByIds(trip: Trip, ids: readonly string[]): readonly TripResource[] {
  return ids.map((id) => resourceById(trip, id)).filter((resource): resource is TripResource => resource !== undefined);
}

export function stepResources(trip: Trip, event: DayEvent): readonly TripResource[] {
  return resourcesByIds(trip, event.resourceIds ?? []);
}

const eateriesOf = new WeakMap<Trip, ReadonlySet<string>>();

/** `eateryIds` of a trip, built once per trip rather than once per step. */
function tripEateries(trip: Trip): ReadonlySet<string> {
  const cached = eateriesOf.get(trip);
  if (cached) return cached;
  const fresh = eateryIds(trip.meals);
  eateriesOf.set(trip, fresh);
  return fresh;
}

/**
 * The links a step shows as its own: everything it names but an eatery. A step
 * names an eatery only to carry that meal, and the meal's line or row links it
 * already; in recap where we meant to eat is planning, and the share filter
 * drops it the same way (`share.ts`).
 */
export function stepOwnResources(trip: Trip, event: DayEvent): readonly TripResource[] {
  const eateries = tripEateries(trip);
  return stepResources(trip, event).filter((resource) => !eateries.has(resource.id));
}

/** Every resource that touches this day, however it got here. Registry order,
 *  deduplicated, so a resource named by two steps still appears once. */
export function resourcesForDay(trip: Trip, day: DayCard): readonly TripResource[] {
  if (!trip.resources) return [];
  const stepIds = new Set(day.events.flatMap((event) => event.resourceIds ?? []));
  const date = day.date;
  return trip.resources.filter(
    (resource) => stepIds.has(resource.id) || (date !== undefined && resource.days?.includes(date)),
  );
}

/** What is left once the day's steps have taken theirs: the reading a day needs
 *  that belongs to no particular hour. Rendered as one quiet line, not a list of
 *  rows - if this grows past a couple of entries, the entries want steps. */
export function dayResidue(trip: Trip, day: DayCard): readonly TripResource[] {
  const stepIds = new Set(day.events.flatMap((event) => event.resourceIds ?? []));
  return resourcesForDay(trip, day).filter((resource) => !stepIds.has(resource.id));
}

/** The reverse join: which days a resource shows up on, counting every binding.
 *  The practical hub cites these dates, so it has to see step-carried and
 *  meal-carried ones too - otherwise moving a binding would silently blank the
 *  citation, and a place the register eats at would look trip-wide. */
export function daysForResource(trip: Trip, resource: TripResource): readonly string[] {
  const dates = new Set(resource.days ?? []);
  for (const day of trip.itinerary ?? []) {
    if (!day.date) continue;
    if (day.events.some((event) => event.resourceIds?.includes(resource.id))) dates.add(day.date);
  }
  for (const meal of trip.meals ?? []) {
    if (!mealResourceIds(meal).includes(resource.id)) continue;
    for (const date of meal.days) dates.add(date);
  }
  return [...dates].sort();
}

/** Rules that govern the day as a whole: the notes listing its date that no
 *  step of the day binds. A bound note renders under its step instead. */
export function notesForDay(trip: Trip, day: DayCard): readonly NoteCard[] {
  const date = day.date;
  if (!date || !trip.notes) return [];
  const bound = new Set(day.events.flatMap((event) => event.noteIds ?? []));
  return trip.notes.filter((note) => note.days?.includes(date) && !(note.id && bound.has(note.id)));
}

/** The rules one step binds, in the step's order. */
export function stepNotes(trip: Trip, event: DayEvent): readonly NoteCard[] {
  if (!event.noteIds || !trip.notes) return [];
  return event.noteIds
    .map((id) => trip.notes?.find((note) => note.id === id))
    .filter((note): note is NoteCard => note !== undefined);
}

const mealOrder: readonly MealSlot[] = ['breakfast', 'lunch', 'dinner', 'supplies'];

/** What this day eats, in slot order rather than authoring order. Joined by
 *  ISO date exactly as stays and notes are, so a meal that governs three days
 *  is written once. `dayTimeline` places them among the steps. */
export function mealsForDay(trip: Trip, day: DayCard): readonly MealCard[] {
  const date = day.date;
  if (!date || !trip.meals) return [];
  return trip.meals
    .filter((meal) => meal.days.includes(date))
    .toSorted((a, b) => mealOrder.indexOf(a.slot) - mealOrder.indexOf(b.slot));
}

/** The registry rows a meal names, pick first. */
export function mealPlaces(trip: Trip, meal: MealCard): readonly TripResource[] {
  return resourcesByIds(trip, mealResourceIds(meal));
}

/** The way to a meal: its first place, when that is a map query. An eatery's
 *  own website is a link, not a way there. */
export function mealWay(trip: Trip, meal: MealCard): TripResource | undefined {
  const [pick] = mealPlaces(trip, meal);
  return pick?.kind === 'navigate' ? pick : undefined;
}

/** A stay's check-in and check-out dates: the first night slept and the
 *  morning after the last. */
export function stayDates(stay: Pick<StayCard, 'days'>): { checkin: string; checkout: string } | undefined {
  const days = stay.days;
  if (!days?.length) return undefined;
  return { checkin: days[0]!, checkout: isoPlusDays(days.at(-1)!, 1) };
}

/** A stay's booking page on its own nights and for the trip's party, so the
 *  page does not open on dates and guests of its own. Booking.com and Airbnb
 *  read these; any other page gets its URL as it is. Resolved once at load
 *  into `StayCard.href`. */
export function stayHref(party: Trip['party'], stay: Pick<StayCard, 'url' | 'days'>): string | undefined {
  if (!stay.url) return undefined;
  const dates = stayDates(stay);
  if (!dates) return stay.url;
  let url: URL;
  try {
    url = new URL(stay.url);
  } catch {
    return stay.url;
  }
  const { checkin, checkout } = dates;
  const host = url.hostname.replace(/^www\./, '');
  if (host === 'booking.com' || host.endsWith('.booking.com')) {
    url.searchParams.set('checkin', checkin);
    url.searchParams.set('checkout', checkout);
    url.searchParams.set('no_rooms', '1');
    if (party) {
      url.searchParams.set('group_adults', String(party.adults));
      url.searchParams.set('group_children', String(party.childAges.length));
      url.searchParams.delete('age');
      for (const age of party.childAges) url.searchParams.append('age', String(age));
    }
  } else if (host === 'airbnb.com' || /^airbnb\.[a-z.]+$/.test(host)) {
    url.searchParams.set('check_in', checkin);
    url.searchParams.set('check_out', checkout);
    if (party) {
      url.searchParams.set('adults', String(party.adults));
      url.searchParams.set('children', String(party.childAges.length));
    }
  } else {
    return stay.url;
  }
  return url.toString();
}

export function stayForDay(trip: Trip, day: DayCard): StayCard | undefined {
  const date = day.date;
  if (!date) return undefined;
  return trip.stays?.find((stay) => stay.days?.includes(date));
}

/** The stays slept in from a base, in order: two where the hotel changed there. */
export function baseStays(trip: Trip, stopId: string): readonly StayCard[] {
  const stop = stopById(trip, stopId);
  if (!stop?.from) return [];
  const end = isoPlusDays(stop.from, stop.nights);
  return (trip.stays ?? []).filter((stay) => stay.days?.some((night) => stop.from <= night && night < end));
}

/** By ISO date, undated last. */
function byDate(a: { date?: string }, b: { date?: string }): number {
  return (a.date ?? '\uffff').localeCompare(b.date ?? '\uffff');
}

/** The money register's rows with one status, by date, undated last. */
export function moneyWith(trip: Trip, status: MoneyStatus): readonly MoneyItem[] {
  return (trip.money ?? []).filter((item) => item.status === status).toSorted(byDate);
}

/** The sums that belong to one stay, in register order. */
export function stayMoney(trip: Trip, stay: StayCard): readonly MoneyItem[] {
  if (!stay.id) return [];
  return (trip.money ?? []).filter((item) => item.stayId === stay.id);
}

/** A `cancelBy` split into its day and, when given, its clock time. */
export function cancelDeadline(cancelBy: string): { date: string; time?: string } {
  const [date = cancelBy, time] = cancelBy.split('T');
  return { date, time };
}

/** One line of what is still ahead: a sum to pay or a thing to do, or the
 *  last moment a stay can be cancelled free of charge. */
export type MoneyTodo =
  | { kind: 'due'; date?: string; item: MoneyItem; overdue: boolean }
  | { kind: 'cancel'; date: string; time?: string; stay: StayCard };

/**
 * Everything still to pay or do, by date: every `due` item, whatever its date
 * (one dated in the past was never marked paid, which is worth seeing), and
 * every stay whose free cancellation has not run out by `today`. Undated
 * items come last.
 */
export function moneyTodo(trip: Trip, today: string): readonly MoneyTodo[] {
  const due: MoneyTodo[] = moneyWith(trip, 'due').map((item) => ({
    kind: 'due',
    date: item.date,
    item,
    // The page cannot know it was paid: it says the date has gone.
    overdue: item.date !== undefined && item.date < today,
  }));
  const cancels: MoneyTodo[] = (trip.stays ?? []).flatMap((stay) => {
    if (!stay.cancelBy) return [];
    const deadline = cancelDeadline(stay.cancelBy);
    return deadline.date >= today ? [{ kind: 'cancel' as const, ...deadline, stay }] : [];
  });
  return [...due, ...cancels].toSorted(byDate);
}

/** The sums a budget row adds up, in the row's order. */
export function rowMoney(trip: Trip, row: BudgetRow): readonly MoneyItem[] {
  return (row.moneyIds ?? []).flatMap((id) => trip.money?.filter((item) => item.id === id) ?? []);
}

/** What is ahead by date: a sum with no date stays only while no budget row
 *  lists it, since the row's sheet already does. */
export function datedTodo(trip: Trip, today: string): readonly MoneyTodo[] {
  const inRows = new Set((trip.budget ?? []).flatMap((row) => row.moneyIds ?? []));
  return moneyTodo(trip, today).filter((entry) => entry.date !== undefined || (entry.kind === 'due' && !inRows.has(entry.item.id)));
}

/** A row's key in a list of what is to pay: sums and cancellations apart. */
export function todoKey(entry: MoneyTodo): string {
  return entry.kind === 'due' ? `due-${entry.item.id}` : `cancel-${entry.stay.id}`;
}

/** Measured weather for a day: the base it spends the day at, which is not
 *  always the base it sleeps at. Never a forecast - the UI says which of the
 *  two bases of measurement it is. */
export function weatherForDay(trip: Trip, day: DayCard): StopWeather | undefined {
  return weatherStopForDay(trip, day)?.weather;
}

/** The day's forecast link, from today to nine days ahead: by then a forecast
 *  says more than twenty years of averages, and further out there is none. */
export function forecastForDay(trip: Trip, day: DayCard, today: string): string | undefined {
  const near = day.date && day.date >= today && day.date <= isoPlusDays(today, 9);
  return near ? weatherForDay(trip, day)?.forecastUrl : undefined;
}

/** The base whose weather governs a day: where it is spent, which is not
 *  always where it sleeps. */
export function weatherStopForDay(trip: Trip, day: DayCard): Stop | undefined {
  const stopId = day.weatherStopId ?? day.stopId;
  return stopId ? stopById(trip, stopId) : undefined;
}

/** The notes bound to no day: the trip's own, read before it starts. */
export function tripWideNotes(trip: Trip): readonly NoteCard[] {
  return (trip.notes ?? []).filter((note) => !note.days?.length);
}

/** The trip-wide links worth a list: tickets ride with their sums instead. */
export function tripWideLinks(trip: Trip): readonly TripResource[] {
  return tripWideResources(trip).filter((resource) => resource.kind !== 'ticket');
}

/** Resources that belong to no single day: the trip-wide reference shelf. */
export function tripWideResources(trip: Trip): readonly TripResource[] {
  // One pass over the bindings, not `daysForResource` per resource: the same
  // rule (a step, a meal or `days` binds it to a day), at a ninetieth the work.
  const bound = new Set<string>(eateryIds(trip.meals));
  for (const day of trip.itinerary ?? []) {
    if (!day.date) continue;
    for (const event of day.events) for (const id of event.resourceIds ?? []) bound.add(id);
  }
  return (trip.resources ?? []).filter((resource) => !resource.days?.length && !bound.has(resource.id));
}

/** Minutes past midnight for the first clock time in a label, or `undefined`
 *  when there is none to read - "16-20", "~11:00" and "öö" all occur. */
export function startMinutes(event: DayEvent, locale: 'et' | 'en' = 'et'): number | undefined {
  return clockMinutes(t(event.time, locale));
}

/** A step's time as the page prints it: the start, and `–end` when it has one.
 *  A step without a time prints none, but a night step prints the night word.
 *  Takes a map pin as well, which carries the same fields. */
export function timeLabel(step: { time?: Text; end?: string; night?: boolean }, locale: Locale): string {
  const start = step.time === undefined && step.night ? t(nightWord, locale) : t(step.time, locale);
  return step.end === undefined ? start : `${start}–${step.end}`;
}

/**
 * The day as one sequence, by the clock.
 *
 * Only for days that carry event roles. A legacy day keeps its authored order:
 * its times are not all parseable and the schema never promised they would be,
 * so sorting them would shuffle a list that is already chronological. Night
 * rows sort last whatever their time says, and a step with no readable start
 * stays behind the one it was authored after.
 */
export function orderedEvents(day: DayCard): readonly DayEvent[] {
  if (!hasEventRoles(day)) return day.events;
  // The hour a step without one is sorted by: the step's before it, the night's apart.
  const last = [Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY];
  return day.events
    .map((event, index) => {
      const night = Number(event.night ?? false);
      const at = startMinutes(event) ?? last[night] ?? Number.NEGATIVE_INFINITY;
      last[night] = at;
      return { event, index, night, at };
    })
    // Not a subtraction: two steps before the day's first hour are both -Infinity.
    .sort((a, b) => a.night - b.night || (a.at === b.at ? a.index - b.index : a.at < b.at ? -1 : 1))
    .map((row) => row.event);
}

/** A planned step's start, or `undefined` when it is no moment to head for:
 *  an optional row is an alternative, not the plan, and a night row or a time
 *  that cannot be read has no hour. */
function plannedMinutes(event: DayEvent): number | undefined {
  if (event.kind === 'optional' || event.night) return undefined;
  return startMinutes(event);
}

/** One row of a day's timeline: a step, with the meal it carries when it
 *  names that meal's pick, or a meal of its own. */
export type TimelineItem =
  | { kind: 'event'; event: DayEvent; meal?: MealCard }
  | { kind: 'meal'; meal: MealCard };

/** What a row is keyed by: its step's or meal's id, so a row keeps its state
 *  when the rows around it change. */
export function timelineKey(item: TimelineItem): string {
  return item.kind === 'event' ? `step-${item.event.id}` : `meal-${item.meal.id}`;
}

/** Where an untimed meal sits: breakfast before the day's first step, lunch at
 *  noon, dinner at six, the shop run after the last timed step. A place in the
 *  order, never a time shown on the page. */
const slotPlace: Record<MealSlot, number> = { breakfast: -1, lunch: 12 * 60, dinner: 18 * 60, supplies: 24 * 60 };

function mealMinutes(meal: MealCard): number | undefined {
  return meal.time === undefined ? undefined : clockMinutes(meal.time);
}

/**
 * The day as it is lived: its steps in clock order with its meals among them.
 *
 * A meal whose pick a step names rides inside that step (each step carries at
 * most one, the earliest slot first), because the step already says where the
 * car stops. Every other meal becomes a row of its own at its `time`, or at its
 * slot's place when it has none, after any step that starts at the same
 * minute. Night rows stay last. Meals are merged here, at render time, so they
 * never become pins or route waypoints.
 */
export function dayTimeline(trip: Trip, day: DayCard): readonly TimelineItem[] {
  const events = orderedEvents(day);
  const carried = new Map<DayEvent, MealCard>();
  const own: { meal: MealCard; at: number }[] = [];
  for (const meal of mealsForDay(trip, day)) {
    const host = events.find((event) => !carried.has(event) && event.resourceIds?.includes(meal.resourceId));
    if (host) carried.set(host, meal);
    else own.push({ meal, at: mealMinutes(meal) ?? slotPlace[meal.slot] });
  }
  own.sort((a, b) => a.at - b.at);

  // A focused day opens at its first clock, also where a step with none was written before it.
  let opening = hasEventRoles(day) ? events.map((event) => startMinutes(event)).find((at) => at !== undefined) : undefined;

  const items: TimelineItem[] = [];
  let pending = own.shift();
  for (const event of events) {
    const clock = startMinutes(event);
    const at = clock ?? opening;
    if (clock !== undefined) opening = undefined;
    // A time that cannot be read says nothing about the meals around it: only a
    // later step, or the night, puts them ahead of it.
    while (pending && (event.night || (at !== undefined && at > pending.at))) {
      items.push({ kind: 'meal', meal: pending.meal });
      pending = own.shift();
    }
    items.push({ kind: 'event', event, meal: carried.get(event) });
  }
  while (pending) {
    items.push({ kind: 'meal', meal: pending.meal });
    pending = own.shift();
  }
  return items;
}

/** How long after its start a row with no end of its own is still current. */
const GRACE = 15;

/** The last minute a row is still current: a step's `end`, or a quarter of an
 *  hour after its start when it has none; a meal's time or its slot's place
 *  plus the same. `undefined` for a night row or a time that cannot be read. */
function currentUntil(item: TimelineItem): number | undefined {
  if (item.kind === 'meal') return (mealMinutes(item.meal) ?? slotPlace[item.meal.slot]) + GRACE;
  if (item.event.night) return undefined;
  const start = startMinutes(item.event);
  if (start === undefined) return undefined;
  return (item.event.end === undefined ? undefined : clockMinutes(item.event.end)) ?? start + GRACE;
}

/** Where a row of today stands: behind (`past`), happening (`now`), the row to
 *  head for (`next`), or still ahead (`undefined`). Each row is behind on its
 *  own: once its end, or a quarter of an hour after its start without one (an
 *  untimed meal's slot counts as its start), has gone, even while a longer step
 *  before it is still running. A planned step with an `end` is `now` from its
 *  start to its end, and `next` is the first row not behind that is not `now`:
 *  without an `end` the page cannot know a step is still going, so such a step
 *  stays `next` for its quarter of an hour. An untimed dinner or the night
 *  after the day's last step stays ahead. */
export type RowMark = 'past' | 'now' | 'next' | undefined;

/** A planned row, or a meal with a time of its own, that is not behind yet. */
function isAhead(item: TimelineItem, nowMinutes: number): boolean {
  const planned = item.kind === 'event' ? plannedMinutes(item.event) : mealMinutes(item.meal);
  const until = currentUntil(item);
  return planned !== undefined && until !== undefined && until >= nowMinutes;
}

/** A planned step that has an end and has begun, and has not ended. */
function isNow(item: TimelineItem, nowMinutes: number): boolean {
  if (item.kind !== 'event' || item.event.end === undefined) return false;
  const start = plannedMinutes(item.event);
  const end = clockMinutes(item.event.end);
  return start !== undefined && end !== undefined && start <= nowMinutes && nowMinutes <= end;
}

export function timelineMarks(items: readonly TimelineItem[], nowMinutes: number): readonly RowMark[] {
  const running = items.map((item) => isNow(item, nowMinutes));
  const next = items.findIndex((item, i) => !running[i] && isAhead(item, nowMinutes));
  return items.map((item, i) => {
    if (running[i]) return 'now';
    if (i === next) return 'next';
    const until = currentUntil(item);
    return until !== undefined && until < nowMinutes ? 'past' : undefined;
  });
}

/** Today's rows as the page shows them: each row's mark, and the last row
 *  already behind that folds away (-1 for none). A row with no time of its
 *  own is behind once a later row is: it sat between two that are done. A
 *  step still running is never behind, though a shorter row after it has
 *  ended: the fold stops before the first row that is happening or next. */
export function dayProgress(
  items: readonly TimelineItem[],
  nowMinutes: number,
): { marks: readonly RowMark[]; lastDone: number } {
  const marks = timelineMarks(items, nowMinutes);
  const live = marks.findIndex((mark) => mark === 'now' || mark === 'next');
  const lastDone = marks.findLastIndex((mark, i) => mark === 'past' && (live < 0 || i < live));
  return { marks, lastDone };
}

/** The first row that is not behind: a planned step, or meal with a time of
 *  its own. A step that is running counts, so the day is not done while its
 *  last step is. -1 when the day is done. */
export function nextItemIndex(items: readonly TimelineItem[], nowMinutes: number): number {
  return items.findIndex((item) => isAhead(item, nowMinutes));
}

/** Today's index in the itinerary, or -1 when today falls outside the trip.
 *  Driven by the days' own ISO dates, never by counting from `startDate`. */
export function currentDayIndex(
  trip: Trip,
  today = localIsoDate(),
): number {
  return trip.itinerary?.findIndex((day) => day.date === today) ?? -1;
}

/**
 * The first day at a base opens its chapter: in a list of days, Päevad and the
 * print plan, that is where the base's photo goes, and nowhere else, so a
 * fortnight carries as many photographs as it has beds, not as many as it has
 * days. A day without a base, or one that only continues the base it woke up
 * at, opens nothing.
 */
export function openerPhoto(trip: Trip, day: DayCard, index: number): string | undefined {
  if (!day.stopId || !trip.itinerary) return undefined;
  const previous = index > 0 ? trip.itinerary[index - 1] : undefined;
  if (previous?.stopId === day.stopId) return undefined;
  return trip.stops?.find((stop) => stop.id === day.stopId)?.photo;
}
