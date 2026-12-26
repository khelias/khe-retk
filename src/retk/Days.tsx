import { Suspense, lazy, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, ExternalLink, Navigation } from 'lucide-react';
import type { DayCard, DayEvent, MealCard, Trip } from '@/data/types';
import type { Locale, Text } from '@/lib/locale';
import { formatDateRange, longDate, mealSlotLabel, nightText, resourceKindLabel, t, tripDayText, weekdayDate } from '@/lib/i18n';
import { isFreeDay, stopById, tripLastDay, tripPhase } from '@/lib/trip-helpers';
import { dayRoute, hasDayMap, stepWays, tripLine } from '@/lib/trip-map';
import {
  baseStays,
  dayMark,
  dayTimeline,
  mealPlaces,
  mealWay,
  notesForDay,
  openerPhoto,
  dayResidue,
  resourceHref,
  stepOwnResources,
  stayForDay,
  timeLabel,
  timelineKey,
  timelineMarks,
  type RowMark,
  type TimelineItem,
} from '@/lib/trip-resources';
import { useMinutes } from '@/lib/use-now';
import { AtlasLink, type AtlasNav } from '@/components/AtlasLink';
import { TapPhoto } from './Photo';
import { StayName } from './StayName';
import { TripName } from './TripName';
import { tripPath } from './routes';
import { WeatherRow } from './Weather';

const TripMap = lazy(() => import('./TripMap').then((m) => ({ default: m.TripMap })));

const copy = {
  today: { et: 'Täna', en: 'Today' },
  spare: { et: 'Kui aega jääb', en: 'If there is time' },
  night: { et: 'Öö', en: 'Night' },
  now: { et: 'Praegu', en: 'Now' },
  next: { et: 'Järgmisena', en: 'Next' },
  days: { et: 'Päevad', en: 'Days' },
  dayMap: { et: 'Päeva kaart', en: 'The day’s map' },
  dayWay: { et: 'Päeva teekond', en: 'The day’s route' },
  dayDrive: { et: 'Päeva sõit Google Mapsis', en: 'The day’s drive in Google Maps' },
  foodAndNight: { et: 'Söök ja ööbimine', en: 'Food and the night' },
  beforeYouGo: { et: 'Enne minekut', en: 'Before you go' },
  previousDay: { et: 'Eelmine päev', en: 'Previous day' },
  nextDay: { et: 'Järgmine päev', en: 'Next day' },
} satisfies Record<string, Text>;

const kmText = (km: number | undefined) => (km === undefined ? '' : `${String(km)} km`);

/** Where a day stands against today: behind, today, or ahead. */
function dayState(trip: Trip, day: DayCard, today: string): 'past' | 'today' | 'ahead' {
  // A legacy day without a date stands where its trip does.
  if (!day.date) return tripPhase(trip, today) === 'past' ? 'past' : 'ahead';
  return day.date < today ? 'past' : day.date === today ? 'today' : 'ahead';
}

interface DaysProps {
  trip: Trip;
  locale: Locale;
  today: string;
  nav: AtlasNav;
  distances: ReadonlyMap<string, number>;
}

/** Päevad on a phone: the trip's band, under its photo when it has one, then
 *  one row per day, today marked in the trip colour and the days behind in
 *  grey. Where the days move to a base with a photo, the photo with the base's
 *  name and its stay comes first. */
export function TripDays({ trip, locale, today, nav, distances }: DaysProps) {
  const days = trip.itinerary ?? [];
  const total = [...distances.values()].reduce((sum, km) => sum + km, 0);
  const facts = [
    formatDateRange(trip.startDate, tripLastDay(trip), locale),
    nightText(trip.nights, locale),
    total > 0 ? kmText(total) : '',
  ].filter(Boolean);
  return (
    <>
      <header className={`retk-band${trip.heroImage ? ' retk-hero retk-hero--trip has-photo' : ''}`}>
        {trip.heroImage ? <TapPhoto className="retk-hero__photo" src={trip.heroImage} locale={locale} /> : null}
        <div className={trip.heroImage ? 'retk-hero__band' : undefined}>
          <h1 className="retk-band__title"><TripName trip={trip} locale={locale} /></h1>
          <p className="retk-band__facts">{facts.join(' · ')}</p>
        </div>
      </header>
      <ol className="retk-days">
        {days.map((day, i) => {
          const photo = openerPhoto(trip, day, i);
          const base = photo && day.stopId ? stopById(trip, day.stopId) : undefined;
          return (
            <li key={day.id}>
              {base && photo ? (
                <figure className="retk-base">
                  <TapPhoto className="retk-base__photo" src={photo} locale={locale} lazy />
                  <figcaption>
                    {t(base.shortName, locale)} · {nightText(base.nights, locale)}
                    {baseStays(trip, base.id).map((stay) => <span key={stay.id}><StayName stay={stay} locale={locale} /></span>)}
                  </figcaption>
                </figure>
              ) : null}
              <DayLink trip={trip} day={day} locale={locale} today={today} nav={nav} km={distances.get(day.id)} />
            </li>
          );
        })}
      </ol>
    </>
  );
}

function DayLink({
  trip,
  day,
  locale,
  today,
  nav,
  km,
  compact = false,
  current = false,
}: {
  trip: Trip;
  day: DayCard;
  locale: Locale;
  today: string;
  nav: AtlasNav;
  km?: number;
  compact?: boolean;
  current?: boolean;
}) {
  const state = dayState(trip, day, today);
  const mark = dayMark(day, locale);
  // A free day says in its row what there is to do.
  const free = isFreeDay(day)
    ? `${t(copy.spare, locale)}: ${day.events.map((event) => t(event.label, locale)).join(', ')}`
    : '';
  const sub = day.subtitle ? t(day.subtitle, locale) : free;
  return (
    <AtlasLink
      nav={nav}
      slug={tripPath(trip.id, 'day', day.id)}
      className={`retk-day is-${state} ${compact ? 'retk-day--compact' : ''}`}
      current={current}
    >
      <span className="retk-day__date" aria-hidden={state === 'today' ? undefined : true}>
        <span className="retk-day__dow">{state === 'today' ? t(copy.today, locale) : mark.dow}</span>
        <span className="retk-day__num">{mark.num}</span>
      </span>
      <span className="retk-day__body">
        <span className="retk-day__title">{t(day.title, locale)}</span>
        {!compact && sub ? <span className="retk-day__sub">{sub}</span> : null}
      </span>
      {compact ? null : <span className="retk-day__km">{kmText(km)}</span>}
    </AtlasLink>
  );
}

interface DayViewProps {
  trip: Trip;
  day: DayCard;
  locale: Locale;
  today: string;
  km?: number;
  /** The day's title is the page's heading on a phone, under the trip's on a
   *  computer. */
  heading: 'h1' | 'h2';
  onOpenStep?: (event: DayEvent) => void;
}

/** `kolmapäev, 9. detsember · päev 5/8 · 180 km`. */
function dayFacts(trip: Trip, day: DayCard, locale: Locale, km: number | undefined): string {
  const index = trip.itinerary?.indexOf(day) ?? -1;
  const count = trip.itinerary?.length ?? 0;
  return [
    day.date ? longDate(day.date, locale) : '',
    tripDayText(index + 1, count, locale),
    kmText(km),
  ]
    .filter(Boolean)
    .join(' · ');
}

/** One day: its own photo or its base's, its date line, title, weather, the timeline
 *  with now and next in the trip colour, the optional steps folded under "Kui
 *  aega jääb", and the meals and the night as chips. */
export function DayView({ trip, day, locale, today, km, heading: Heading, onOpenStep }: DayViewProps) {
  const facts = dayFacts(trip, day, locale, km);
  const state = dayState(trip, day, today);
  const photo = day.photo ?? (day.stopId ? stopById(trip, day.stopId)?.photo : undefined);
  return (
    <article className="retk-dayview">
      {photo ? <TapPhoto key={photo} className="retk-dayview__photo" src={photo} locale={locale} /> : null}
      <p className="retk-dayview__facts">{facts}</p>
      <Heading className="retk-dayview__title">{t(day.title, locale)}</Heading>
      {day.subtitle ? <p className="retk-dayview__sub">{t(day.subtitle, locale)}</p> : null}
      <WeatherRow trip={trip} day={day} locale={locale} today={today} />
      {state === 'today' ? (
        <TodayTimeline trip={trip} day={day} locale={locale} onOpenStep={onOpenStep} />
      ) : (
        <OtherDayTimeline trip={trip} day={day} locale={locale} past={state === 'past'} onOpenStep={onOpenStep} />
      )}
    </article>
  );
}

/** Today's rows and their marks against the minute. */
function useTodayRows(trip: Trip, day: DayCard) {
  const minutes = useMinutes();
  const items = useMemo(() => dayTimeline(trip, day), [trip, day]);
  return { items, marks: timelineMarks(items, minutes) };
}

/** Today's timeline reads the minute, so the clock re-renders it and not the page. */
export function TodayTimeline({
  trip,
  day,
  locale,
  onOpenStep,
}: {
  trip: Trip;
  day: DayCard;
  locale: Locale;
  onOpenStep?: (event: DayEvent) => void;
}) {
  const { items, marks } = useTodayRows(trip, day);
  return <Timeline trip={trip} day={day} locale={locale} items={items} marks={marks} onOpenStep={onOpenStep} />;
}

interface TodayProps {
  trip: Trip;
  day: DayCard;
  locale: Locale;
  today: string;
  km?: number;
  onOpenStep?: (event: DayEvent) => void;
}

/**
 * Täna on a trip day (ADR-015 point 1): where the day is spent over its
 * photo, the date, km and weather, the next step on a dark card with the way
 * there, then the day's timeline with its meals, the night and what to do if
 * there is time. The minute re-renders this view, not the page.
 */
export function Today({ trip, day, locale, today, km, onOpenStep }: TodayProps) {
  const { items, marks } = useTodayRows(trip, day);
  const base = day.stopId ? stopById(trip, day.stopId) : undefined;
  const photo = day.photo ?? base?.photo;
  const next = items[marks.indexOf('next')];
  return (
    <article className="retk-today">
      <header className={`retk-band retk-hero ${photo ? 'has-photo' : ''}`}>
        {photo ? <TapPhoto key={photo} className="retk-hero__photo" src={photo} locale={locale} /> : null}
        <div className="retk-hero__band">
          <span className="retk-today__word">{t(copy.today, locale)}</span>
          <h1 className="retk-band__title retk-today__where">{base ? t(base.shortName, locale) : t(day.title, locale)}</h1>
        </div>
      </header>
      <p className="retk-dayview__facts">{dayFacts(trip, day, locale, km)}</p>
      {base ? <h2 className="retk-today__title">{t(day.title, locale)}</h2> : null}
      <WeatherRow trip={trip} day={day} locale={locale} today={today} />
      {next ? <NextCard trip={trip} item={next} locale={locale} onOpenStep={onOpenStep} /> : null}
      <Timeline trip={trip} day={day} locale={locale} items={items} marks={marks} onOpenStep={onOpenStep} carded />
    </article>
  );
}

/** The next step on a dark card: its time and title, and the way there. */
function NextCard({
  trip,
  item,
  locale,
  onOpenStep,
}: {
  trip: Trip;
  item: TimelineItem;
  locale: Locale;
  onOpenStep?: (event: DayEvent) => void;
}) {
  const go = t(resourceKindLabel.navigate, locale);
  let event: DayEvent | undefined;
  let time: string;
  let label: string;
  let way: { href: string; label: string } | undefined;
  const meal = item.meal;
  if (item.kind === 'event') {
    event = item.event;
    time = timeLabel(event, locale);
    label = t(event.label, locale);
    way = stepWays(stepOwnResources(trip, event), event.place, go, locale)[0];
  } else {
    time = item.meal.time ?? '';
    label = mealWhat(trip, item.meal, locale);
    const pick = mealWay(trip, item.meal);
    way = pick ? { href: resourceHref(pick), label: go } : undefined;
  }
  const id = useId();
  return (
    <section className="retk-next" aria-labelledby={id}>
      <p className="retk-next__word">{t(copy.next, locale)}{time ? ` · ${time}` : ''}</p>
      <h2 className="retk-next__title" id={id}>
        {event && onOpenStep && hasMore(event, meal) ? (
          <button type="button" onClick={() => { onOpenStep(event); }}>{label}</button>
        ) : (
          label
        )}
      </h2>
      {event?.sub ? <p className="retk-next__sub">{t(event.sub, locale)}</p> : null}
      {way ? (
        <a className="retk-button retk-button--primary" href={way.href} target="_blank" rel="noopener">
          <Navigation className="retk-icon" aria-hidden="true" />
          {way.label}
        </a>
      ) : null}
    </section>
  );
}

/** A day behind, every row in grey, or a day ahead, none marked. */
function OtherDayTimeline({
  trip,
  day,
  locale,
  past,
  onOpenStep,
}: {
  trip: Trip;
  day: DayCard;
  locale: Locale;
  past: boolean;
  onOpenStep?: (event: DayEvent) => void;
}) {
  const items = dayTimeline(trip, day);
  const marks = items.map(() => (past ? ('past' as const) : undefined));
  return <Timeline trip={trip} day={day} locale={locale} items={items} marks={marks} onOpenStep={onOpenStep} />;
}

interface TimelineProps {
  trip: Trip;
  day: DayCard;
  locale: Locale;
  items: readonly TimelineItem[];
  /** Each row's mark: today's from the clock, all `past` on a day behind,
   *  none on a day ahead. */
  marks: readonly RowMark[];
  onOpenStep?: (event: DayEvent) => void;
  /** The next step stands on its own card above, so its row does not repeat the detail. */
  carded?: boolean;
}

function Timeline({ trip, day, locale, items, marks, onOpenStep, carded }: TimelineProps) {
  const entries = items.map((item, i) => ({ item, mark: marks[i] }));
  const steps = entries.filter(
    (entry): entry is { item: Extract<TimelineItem, { kind: 'event' }>; mark: RowMark } =>
      entry.item.kind === 'event' && entry.item.event.kind !== 'optional',
  );
  const spare = entries.filter(
    (entry): entry is { item: Extract<TimelineItem, { kind: 'event' }>; mark: RowMark } =>
      entry.item.kind === 'event' && entry.item.event.kind === 'optional',
  );
  const meals = entries.filter(
    (entry): entry is { item: Extract<TimelineItem, { kind: 'meal' }>; mark: RowMark } => entry.item.kind === 'meal',
  );
  const stay = stayForDay(trip, day);
  return (
    <>
      <ol className="retk-line">
        {steps.map(({ item, mark }) => (
          <StepRow key={timelineKey(item)} trip={trip} event={item.event} meal={item.meal} locale={locale} mark={mark} onOpen={onOpenStep} carded={carded} />
        ))}
      </ol>
      {meals.length > 0 || stay ? (
        <ul className="retk-chips" aria-label={t(copy.foodAndNight, locale)}>
          {meals.map(({ item, mark }) => (
            <li
              key={timelineKey(item)}
              className={`retk-chip ${mark === 'next' ? 'is-next' : ''}`}
              aria-current={mark === 'next' ? 'step' : undefined}
            >
              <MealChip trip={trip} meal={item.meal} locale={locale} />
            </li>
          ))}
          {stay ? (
            <li className="retk-chip">
              {t(copy.night, locale)}: <StayName stay={stay} locale={locale} />
            </li>
          ) : null}
        </ul>
      ) : null}
      {/* Keyed by the day, so a list closed on one day does not stay closed on the next. */}
      {spare.length > 0 ? <Spare key={day.id} trip={trip} items={spare} locale={locale} onOpenStep={onOpenStep} alone={steps.length === 0} carded={carded} /> : null}
      <DayOwn trip={trip} day={day} locale={locale} />
    </>
  );
}

/** What the day needs that belongs to no step: its notes, its links and its
 *  ferry or flight. */
function DayOwn({ trip, day, locale }: { trip: Trip; day: DayCard; locale: Locale }) {
  const notes = notesForDay(trip, day);
  const links = dayResidue(trip, day);
  const transport = day.transport;
  if (notes.length === 0 && links.length === 0 && !transport) return null;
  return (
    <div className="retk-dayown">
      {notes.map((note) => (
        <div key={note.id} className="retk-note">
          <strong>{t(note.title, locale)}</strong>
          <p>{t(note.body, locale)}</p>
        </div>
      ))}
      {transport ? (
        <div className="retk-note">
          <strong>{t(transport.title, locale)}</strong>
          <dl>
            {transport.rows.map((row, i) => (
              <div key={i}>
                <dt>{t(row.k, locale)}</dt>
                <dd>{t(row.v, locale)}</dd>
              </div>
            ))}
          </dl>
        </div>
      ) : null}
      {links.length > 0 ? (
        <div>
          <h3 className="retk-dayown__title">{t(copy.beforeYouGo, locale)}</h3>
          <ul className="retk-links">
            {links.map((resource) => (
              <li key={resource.id}>
                <a href={resourceHref(resource)} target="_blank" rel="noopener">
                  {t(resource.label, locale)}
                  <ExternalLink className="retk-icon" aria-hidden="true" />
                </a>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

/** `Õhtusöök: Giolitti`. */
function mealWhat(trip: Trip, meal: MealCard, locale: Locale): string {
  const pick = mealPlaces(trip, meal)[0];
  return `${t(mealSlotLabel[meal.slot], locale)}${pick ? `: ${t(pick.label, locale)}` : ''}`;
}

/** The same, with its time when it has one. */
function mealText(trip: Trip, meal: MealCard, locale: Locale): string {
  const what = mealWhat(trip, meal, locale);
  return meal.time ? `${meal.time} ${what}` : what;
}

/** A step with nothing more than its label opens nothing, so it is no button. */
function hasMore(event: DayEvent, meal?: MealCard): boolean {
  return Boolean(event.sub || event.place || event.resourceIds?.length || event.noteIds?.length || meal);
}

function StepRow({
  trip,
  event,
  meal,
  locale,
  mark,
  onOpen,
  carded,
}: {
  trip: Trip;
  event: DayEvent;
  meal?: MealCard;
  locale: Locale;
  mark: RowMark;
  onOpen?: (event: DayEvent) => void;
  carded?: boolean;
}) {
  const body = (
    <>
      {mark === 'now' ? <span className="retk-step__word">{t(copy.now, locale)}</span> : null}
      {mark === 'next' ? <span className="retk-step__word">{t(copy.next, locale)}</span> : null}
      <span className="retk-step__label">{t(event.label, locale)}</span>
      {event.sub && !(carded && mark === 'next') ? <span className="retk-step__sub">{t(event.sub, locale)}</span> : null}
      {meal ? <span className="retk-step__sub">{mealText(trip, meal, locale)}</span> : null}
    </>
  );
  const opens = onOpen && hasMore(event, meal);
  return (
    <li
      className={`retk-step ${event.kind === 'primary' ? 'retk-step--lead' : ''} ${event.night ? 'retk-step--night' : ''} ${mark ? `is-${mark}` : ''}`}
      aria-current={mark === 'next' ? 'step' : undefined}
    >
      <span className="retk-step__time">{timeLabel(event, locale)}</span>
      <span className="retk-step__rail" aria-hidden="true" />
      {opens ? (
        <button type="button" className="retk-step__body retk-step__body--opens" data-step={event.id} onClick={() => { onOpen(event); }}>
          {body}
          <ChevronRight className="retk-icon retk-step__more" aria-hidden="true" />
        </button>
      ) : (
        <span className="retk-step__body">{body}</span>
      )}
    </li>
  );
}

/** The optional steps, folded: what to do if there is time, not the plan. */
function Spare({
  trip,
  items,
  locale,
  onOpenStep,
  alone,
  carded,
}: {
  trip: Trip;
  items: readonly { item: Extract<TimelineItem, { kind: 'event' }>; mark: RowMark }[];
  locale: Locale;
  onOpenStep?: (event: DayEvent) => void;
  /** The day has no other step. */
  alone: boolean;
  carded?: boolean;
}) {
  // Open while it is all the day has, or the step at hand is one of them, or
  // the day's next step would be out of sight, until the reader opens or
  // closes it.
  const [chosen, setChosen] = useState<boolean | null>(null);
  const open = chosen ?? (alone || items.some(({ mark }) => mark === 'now' || mark === 'next'));
  const id = useId();
  return (
    <div className="retk-spare">
      <button type="button" className="retk-spare__toggle" aria-expanded={open} aria-controls={id} onClick={() => { setChosen(!open); }}>
        {t(copy.spare, locale)}: {items.length}
        <ChevronDown className="retk-icon" aria-hidden="true" />
      </button>
      <ol className="retk-line retk-spare__list" id={id} hidden={!open}>
        {items.map(({ item, mark }) => (
          <StepRow key={timelineKey(item)} trip={trip} event={item.event} meal={item.meal} locale={locale} mark={mark} onOpen={onOpenStep} carded={carded} />
        ))}
      </ol>
    </div>
  );
}

interface KavaProps extends DaysProps {
  day: DayCard;
  isDark: boolean;
  onOpenStep?: (event: DayEvent) => void;
  /** An open step, as a panel over the map beside the day. */
  panel?: ReactNode;
}

interface DayMapProps {
  trip: Trip;
  day: DayCard;
  locale: Locale;
  today: string;
  isDark: boolean;
  onOpenStep?: (event: DayEvent) => void;
}

/** The trip's map on one day, and under it the day's drive in Google Maps,
 *  which nothing else here gives. */
function DayMap({ trip, day, locale, today, isDark, onOpenStep }: DayMapProps) {
  const route = dayRoute(trip, day, trip.itinerary?.indexOf(day) ?? -1);
  return (
    <>
      <Suspense fallback={<div className="retk-map-wait" />}>
        <TripMap
          className="retk-daymap__map"
          trip={trip}
          locale={locale}
          isDark={isDark}
          today={today}
          scope={day.date ? { kind: 'day', date: day.date } : { kind: 'whole' }}
          label={t(copy.dayWay, locale)}
          onOpenStep={onOpenStep}
        />
      </Suspense>
      {route ? (
        <a className="retk-maplink" href={route.url} target="_blank" rel="noopener">
          {t(copy.dayDrive, locale)}
          <ExternalLink className="retk-icon" aria-hidden="true" />
        </a>
      ) : null}
    </>
  );
}

/** Kava on a computer: the days, the day, and its map. */
export function Kava({ trip, locale, today, nav, distances, day, isDark, onOpenStep, panel }: KavaProps) {
  const hasMap = tripLine(trip).coords.length > 0;
  return (
    <div className="retk-kava">
      <nav className="retk-kava__days" aria-label={t(copy.days, locale)}>
        <ol>
          {(trip.itinerary ?? []).map((card) => (
            <li key={card.id}>
              <DayLink trip={trip} day={card} locale={locale} today={today} nav={nav} compact current={card === day} />
            </li>
          ))}
        </ol>
      </nav>
      <DayView trip={trip} day={day} locale={locale} today={today} km={distances.get(day.id)} heading="h2" onOpenStep={onOpenStep} />
      {hasMap ? (
        <aside className="retk-kava__map" aria-label={t(copy.dayMap, locale)}>
          <DayMap trip={trip} day={day} locale={locale} today={today} isDark={isDark} onOpenStep={onOpenStep} />
          {panel}
        </aside>
      ) : (
        <aside className="retk-kava__map">{panel}</aside>
      )}
    </div>
  );
}

/** `Õhtusöök: Giolitti`, the pick a way there when it is a map place. */
function MealChip({ trip, meal, locale }: { trip: Trip; meal: MealCard; locale: Locale }) {
  const way = mealWay(trip, meal);
  const pick = mealPlaces(trip, meal)[0];
  if (!way || !pick) return <>{mealText(trip, meal, locale)}</>;
  return (
    <>
      {meal.time ? `${meal.time} ` : ''}
      {t(mealSlotLabel[meal.slot], locale)}:{' '}
      <a href={resourceHref(way)} target="_blank" rel="noopener">{t(pick.label, locale)}</a>
    </>
  );
}

/** A phone's day ends on the day's map, when the day has places or ports, and
 *  a way to the day before and after, since the day list is a view away. */
export function DayEnd({ trip, day, locale, today, isDark, nav, onOpenStep }: DayMapProps & { nav: AtlasNav }) {
  const days = trip.itinerary ?? [];
  const index = days.indexOf(day);
  const before = index > 0 ? days[index - 1] : undefined;
  const after = index >= 0 ? days[index + 1] : undefined;
  return (
    <>
      {hasDayMap(day) ? (
        <section className="retk-daymap" aria-label={t(copy.dayMap, locale)}>
          <DayMap trip={trip} day={day} locale={locale} today={today} isDark={isDark} onOpenStep={onOpenStep} />
        </section>
      ) : null}
      <nav className="retk-pager" aria-label={t(copy.days, locale)}>
        {before ? (
          <AtlasLink nav={nav} slug={tripPath(trip.id, 'day', before.id)} className="retk-pager__link">
            <ChevronLeft className="retk-icon" aria-hidden="true" />
            <span>
              <span className="retk-pager__word">{t(copy.previousDay, locale)}</span>
              <span className="retk-pager__title">{before.date ? weekdayDate(before.date, locale) : t(before.title, locale)}</span>
            </span>
          </AtlasLink>
        ) : <span />}
        {after ? (
          <AtlasLink nav={nav} slug={tripPath(trip.id, 'day', after.id)} className="retk-pager__link retk-pager__link--next">
            <span>
              <span className="retk-pager__word">{t(copy.nextDay, locale)}</span>
              <span className="retk-pager__title">{after.date ? weekdayDate(after.date, locale) : t(after.title, locale)}</span>
            </span>
            <ChevronRight className="retk-icon" aria-hidden="true" />
          </AtlasLink>
        ) : null}
      </nav>
    </>
  );
}

/** A phone's day view turns to the day before or after on a sideways swipe,
 *  as its pager does; a swipe that starts on the map moves the map. */
export function DaySwipe({ trip, day, nav, children }: { trip: Trip; day: DayCard; nav: AtlasNav; children: ReactNode }) {
  const start = useRef<{ x: number; y: number } | null>(null);
  const days = trip.itinerary ?? [];
  const index = days.indexOf(day);
  return (
    <div
      onTouchStart={(touch) => {
        const point = touch.touches[0];
        const onMap = touch.target instanceof Element && touch.target.closest('.retk-daymap, dialog');
        start.current = point && touch.touches.length === 1 && !onMap ? { x: point.clientX, y: point.clientY } : null;
      }}
      onTouchEnd={(touch) => {
        const from = start.current;
        const point = touch.changedTouches[0];
        start.current = null;
        if (!from || !point) return;
        const dx = point.clientX - from.x;
        const dy = point.clientY - from.y;
        if (Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
        const target = days[dx < 0 ? index + 1 : index - 1];
        if (index >= 0 && target) nav.go(tripPath(trip.id, 'day', target.id));
      }}
    >
      {children}
    </div>
  );
}
