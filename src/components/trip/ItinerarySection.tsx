import { Fragment, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { BedDouble, ChevronDown, MapPin, Navigation, Plane, Ship, TriangleAlert, Wallet } from 'lucide-react';
import type {
  DayCard,
  DayEvent,
  MealCard,
  NoteCard,
  StayCard,
  StopWeather,
  Trip,
  TripResource,
} from '@/data/types';
import type { Locale, Text } from '@/lib/locale';
import {
  loadLabel,
  mealSlotLabel,
  formatDateRange,
  t,
  weatherText,
} from '@/lib/i18n';
import { hasEventRoles, mapSearchUrl, recapEvents, stopById } from '@/lib/trip-helpers';
import {
  currentDayIndex,
  dayAnchor,
  dayMark,
  dayResidue,
  dayTimeline,
  mealWay,
  moneyWith,
  nextItemIndex,
  notesForDay,
  openerPhoto,
  orderedEvents,
  resourceHref,
  stayForDay,
  stepNotes,
  stepOwnResources,
  timeLabel,
  timelineKey,
  dayProgress,
  weatherForDay,
  forecastForDay,
  type RowMark,
  type TimelineItem,
} from '@/lib/trip-resources';
import { useMinutes } from '@/lib/use-now';
import { Emblem } from '@/components/Emblem';
import { dayMapDate, dayRoute } from '@/lib/trip-map';
import { Disclosure } from './Disclosure';
import { MealLine } from './MealLine';
import { StepLinks } from './ResourceLinks';
import { PickedPhoto } from '@/retk/Cover';

interface ItineraryProps {
  trip: Trip;
  locale: Locale;
  planning: boolean;
  /** Today as an ISO date on the device, from the page's one clock. */
  today: string;
  activeStopId: string | null;
  onShowDay?: (date: string) => void;
  /** A trip day in plan view (ADR-005): today's card marks its next step
   *  and folds the rows behind it. */
  onTheRoad?: boolean;
  /** How many days at the start fold into one row: the days already behind
   *  on a trip day in plan view. The page owns the fold, because its day
   *  index opens it too (ADR-003). */
  folded?: number;
  pastOpen?: boolean;
  onTogglePast?: (open: boolean) => void;
}

/**
 * The fortnight as one continuous editorial timeline: a shared rule down the
 * page, the date in the margin, and one dominant line per day. A day is not a
 * card, and its main event is set in type rather than boxed: a card inside a
 * card reads as a component gallery.
 *
 * On a trip day the days already behind fold into one row at the top, so the
 * plan starts at today (ADR-005); the fold prints open, like every disclosure.
 */
export function ItinerarySection({
  trip,
  locale,
  planning,
  today,
  activeStopId,
  onShowDay,
  onTheRoad = false,
  folded = 0,
  pastOpen = false,
  onTogglePast,
}: ItineraryProps) {
  const section = useRef<HTMLElement | null>(null);
  useEffect(() => (section.current ? watchClamps(section.current) : undefined), []);
  if (!trip.itinerary) return null;
  const todayIndex = currentDayIndex(trip, today);
  const days = trip.itinerary.map((day, index) => (
    <ItineraryDay
      key={dayAnchor(day)}
      trip={trip}
      day={day}
      index={index}
      locale={locale}
      planning={planning}
      today={today}
      isToday={index === todayIndex}
      live={onTheRoad && index === todayIndex}
      activeStopId={activeStopId}
      onShowDay={onShowDay}
    />
  ));
  const first = trip.itinerary[0]?.date;
  const last = trip.itinerary[folded - 1]?.date;

  return (
    <section className="section itinerary" id="itinerary" aria-labelledby="itinerary-heading" ref={section}>
      <h2 className="section__title" id="itinerary-heading">
        {t({ et: 'Päevakava', en: 'Day by day' }, locale)}
      </h2>
      {folded > 0 ? (
        <Disclosure
          open={pastOpen}
          onToggle={onTogglePast}
          className="days__past"
          label={`${t({ et: 'Möödunud päevad', en: 'Past days' }, locale)}${
            first && last ? ` · ${formatDateRange(first, last, locale, { year: false })}` : ''
          }`}
          count={folded}
        >
          <ol className="days">{days.slice(0, folded)}</ol>
        </Disclosure>
      ) : null}
      <ol className="days">{days.slice(folded)}</ol>
    </section>
  );
}

interface DayProps {
  trip: Trip;
  day: DayCard;
  index: number;
  locale: Locale;
  planning: boolean;
  today: string;
  isToday: boolean;
  /** Today on a trip day in plan view: the next step marked where it
   *  stands, the rows behind it folded. */
  live: boolean;
  activeStopId: string | null;
  onShowDay?: (date: string) => void;
}

function ItineraryDay({
  trip,
  day,
  index,
  locale,
  planning,
  today,
  isToday,
  live,
  activeStopId,
  onShowDay,
}: DayProps) {
  const base = day.stopId ? stopById(trip, day.stopId) : undefined;
  const active = Boolean(activeStopId && day.stopId === activeStopId);
  // Recap keeps the record of the day, not its schedule, and no meals: the
  // main experience and the day's other highlights, in the order they came.
  const rows: readonly TimelineItem[] = planning
    ? dayTimeline(trip, day)
    : recapEvents(day, orderedEvents(day)).map((event) => ({ kind: 'event', event }));
  // A record has no clock. A day without roles keeps its part-of-day words,
  // which are all the order it has.
  const record = !planning && hasEventRoles(day);
  const weather = weatherForDay(trip, day);
  // Say whose weather this is when the day is spent away from its own bed.
  const weatherBase = day.weatherStopId ? stopById(trip, day.weatherStopId) : undefined;
  const weatherPlace = weatherBase ? t(weatherBase.shortName, locale) : undefined;
  const forecastUrl = forecastForDay(trip, day, today);
  const stay = stayForDay(trip, day);
  const residue = planning ? dayResidue(trip, day) : [];
  const notes = planning ? notesForDay(trip, day) : [];
  // The stay's own paperwork belongs to the day you actually arrive.
  const arriving = Boolean(stay?.days && day.date && stay.days[0] === day.date);
  const opener = openerPhoto(trip, day, index);
  const drive = dayRoute(trip, day, index);
  const date = day.date;
  // A day with pins of its own opens its own map.
  const mapDate = dayMapDate(day);
  const showDayMap = onShowDay && mapDate ? () => { onShowDay(mapDate); } : undefined;
  const mark = dayMark(day, locale);

  return (
    <li
      className={`day ${active ? 'is-active' : ''} ${isToday ? 'is-today' : ''} ${live ? 'is-live' : ''}`}
      id={dayAnchor(day)}
    >
      <div className="day__mark" aria-hidden={day.date ? undefined : true}>
        {mark.dow ? <span className="day__dow">{mark.dow}</span> : null}
        <span className="day__num">{mark.num}</span>
        {mark.mon ? <span className="day__mon">{mark.mon}</span> : null}
      </div>

      <div className="day__body">
        {opener ? (
          <figure className="day__opener">
            <PickedPhoto src={opener} alt="" lazy />
            {base ? <figcaption>{t(base.shortName, locale)}</figcaption> : null}
          </figure>
        ) : null}
        <div className="day__head">
          <h3 className="day__title">{t(day.title, locale)}</h3>
          {day.emblem ? <Emblem name={day.emblem} /> : null}
        </div>
        {day.subtitle ? <p className="day__sub">{t(day.subtitle, locale)}</p> : null}
        {live && date ? (
          <TodayLine trip={trip} locale={locale} date={date} items={rows} tomorrowIndex={index + 1} />
        ) : null}

        {/* One line of facts, none of them a control, and at its end the
            day's two ways onto a map. */}
        <p className="day__meta">
          {isToday ? <b className="day__today">{t({ et: 'Täna', en: 'Today' }, locale)}</b> : null}
          {base ? <span>{t(base.shortName, locale)}</span> : null}
          {day.load ? <span>{t(loadLabel[day.load], locale)}</span> : null}
          {weather ? (
            <DayWeather weather={weather} place={weatherPlace} forecastUrl={forecastUrl} locale={locale} />
          ) : null}
          {showDayMap ? (
            <span className="day__acts">
              <button type="button" className="textbtn" onClick={showDayMap}>
                <MapPin className="icon" aria-hidden="true" />
                {t({ et: 'Kaardil', en: 'On the map' }, locale)}
              </button>
              {drive ? (
                <a
                  className="textbtn"
                  href={drive.url}
                  target="_blank"
                  rel="noopener"
                  aria-label={t({ et: 'Päeva sõit Google Mapsis', en: 'The day’s drive in Google Maps' }, locale)}
                >
                  <Navigation className="icon" aria-hidden="true" />
                  {t({ et: 'Päeva sõit', en: 'The day’s drive' }, locale)}
                </a>
              ) : null}
            </span>
          ) : null}
        </p>

        {notes.map((note) => (
          <DayNote key={note.id} note={note} locale={locale} />
        ))}

        {live ? (
          <TodayTimeline trip={trip} items={rows} locale={locale} />
        ) : (
          <DayTimeline trip={trip} items={rows} locale={locale} planning={planning} record={record} />
        )}

        {residue.length > 0 ? <DayResidue resources={residue} locale={locale} /> : null}

        {stay ? <DayLodging stay={stay} locale={locale} arriving={arriving && planning} /> : null}

        {planning && day.transport ? (
          <div className="transport">
            <p className="transport__title">
              {day.transport.icon === 'plane' ? <Plane className="icon" /> : <Ship className="icon" />}
              {t(day.transport.title, locale)}
            </p>
            <dl>
              {day.transport.rows.map((row, k) => (
                <Fragment key={k}>
                  <dt>{t(row.k, locale)}</dt>
                  <dd>{t(row.v, locale)}</dd>
                </Fragment>
              ))}
            </dl>
          </div>
        ) : null}
      </div>
    </li>
  );
}

/** The day's two numbers and what they feel like. Within ten days of today
 *  the screen shows the stop's forecast link instead: the normals are an
 *  average of twenty years and read as a forecast they are not. Print keeps
 *  the normals, because paper outlives the forecast. */
function DayWeather({
  weather,
  place,
  forecastUrl,
  locale,
}: {
  weather: StopWeather;
  place?: string;
  forecastUrl?: string;
  locale: Locale;
}) {
  return (
    <span className={`day__weather ${forecastUrl ? 'is-near' : ''}`}>
      {place ? <b>{place}: </b> : null}
      <span className="day__normals">{t(weatherText(weather), locale)}</span>
      {forecastUrl ? (
        <a className="day__forecast lnk" href={forecastUrl} target="_blank" rel="noopener">
          {t({ et: 'Ilmaprognoos', en: 'Forecast' }, locale)}
        </a>
      ) : null}
    </span>
  );
}

function DayLodging({ stay, locale, arriving }: { stay: StayCard; locale: Locale; arriving: boolean }) {
  return (
    <div className="daystay">
      <p className="daystay__line">
        <BedDouble className="icon" aria-hidden="true" />
        <span className="visually-hidden">{t({ et: 'Öö', en: 'Night' }, locale)}</span>
        {stay.href ? (
          <a className="lnk" href={stay.href} target="_blank" rel="noopener">{t(stay.name, locale)}</a>
        ) : (
          <span>{t(stay.name, locale)}</span>
        )}
        {arriving && stay.checkIn ? (
          <span className="daystay__in">
            {t({ et: 'sisse', en: 'check-in' }, locale)} {t(stay.checkIn, locale)}
          </span>
        ) : null}
        {arriving && stay.mapQuery ? (
          <a className="lnk" href={mapSearchUrl(stay.mapQuery)} target="_blank" rel="noopener">
            {t({ et: 'Navigeeri', en: 'Navigate' }, locale)}
          </a>
        ) : null}
      </p>
      {arriving && stay.alert ? <p className="daystay__alert">{t(stay.alert, locale)}</p> : null}
    </div>
  );
}

/** A rule that governs the whole day, set at its top. The title is always
 *  visible - that is the flag you want to catch while skimming - and the
 *  paragraph behind it opens on a tap, because the same few notes apply across
 *  several days and printing them all inline turned the phone view into a wall
 *  of prose. Print opens every one of them. A rule for one step renders under
 *  that step instead (`RowDetail`). */
function DayNote({ note, locale }: { note: NoteCard; locale: Locale }) {
  return (
    <Disclosure
      className="daynote"
      label={t(note.title, locale)}
      icon={<TriangleAlert className="daynote__icon" aria-hidden="true" />}
    >
      <p>{t(note.body, locale)}</p>
    </Disclosure>
  );
}

/**
 * The day, in one sequence, by the clock.
 *
 * There is no separate main-event block and no logistics drawer. The day's one
 * dominant thing is a row like any other, set larger and holding the only
 * accent in the list; an optional row is marked by a dotted gutter and the
 * word "Valikuline" over its label rather than by being filed somewhere else:
 * a label like "Basseini asemel: …" alone reads as a change of plan. Splitting them is what put the same outing on
 * the page twice and left an alternative reading as an extra outing. Meals are
 * rows too (`dayTimeline`), or ride inside the step that stops for them.
 */
function DayTimeline({
  trip,
  items,
  locale,
  planning,
  record,
}: {
  trip: Trip;
  items: readonly TimelineItem[];
  locale: Locale;
  planning: boolean;
  /** Recap of a day with roles: what the day held, without times. */
  record: boolean;
}) {
  if (items.length === 0) return null;
  return (
    <ol className="dayline">
      {items.map((item) => (
        <TimelineRow key={timelineKey(item)} trip={trip} item={item} locale={locale} planning={planning} record={record} />
      ))}
    </ol>
  );
}

/** One row of a day: a meal of its own, or a step with the meal it carries. */
function TimelineRow({
  trip,
  item,
  locale,
  planning,
  record,
  mark,
}: {
  trip: Trip;
  item: TimelineItem;
  locale: Locale;
  planning: boolean;
  record?: boolean;
  /** Today only: whether the row is behind or is the next one. */
  mark?: RowMark;
}) {
  return item.kind === 'meal' ? (
    <MealRow trip={trip} meal={item.meal} locale={locale} mark={mark} />
  ) : (
    <StepRow
      trip={trip}
      event={item.event}
      meal={item.meal}
      locale={locale}
      planning={planning}
      record={record}
      mark={mark}
    />
  );
}

/** First timed row of a day that is a plan rather than an alternative. */
function firstPlanned(trip: Trip, day: DayCard | undefined): TimelineItem | undefined {
  if (!day) return undefined;
  const items = dayTimeline(trip, day);
  return items[nextItemIndex(items, Number.NEGATIVE_INFINITY)];
}

/**
 * Under today's subtitle (ADR-005): what has to be paid today, and once the
 * day's plan is done, tomorrow's first step with a link to its day. Only what
 * is paid or done today: a stay's last free cancellation is a deadline for a
 * booking kept, and the money view and the stay show it. Screen only, and with
 * today's rows the one part of the page that reads the minute.
 */
function TodayLine({
  trip,
  locale,
  date,
  items,
  tomorrowIndex,
}: {
  trip: Trip;
  locale: Locale;
  date: string;
  items: readonly TimelineItem[];
  tomorrowIndex: number;
}) {
  const minutes = useMinutes();
  const done = nextItemIndex(items, minutes) < 0;
  const due = moneyWith(trip, 'due').filter((item) => item.date === date);
  if (due.length === 0 && !done) return null;
  const tomorrow = trip.itinerary?.[tomorrowIndex];
  const first = done ? firstPlanned(trip, tomorrow) : undefined;
  return (
    <div className="day__due">
      {due.length > 0 ? (
        <p className={`day__pay ${due.length > 1 ? 'day__pay--many' : ''}`}>
          <Wallet className="icon" aria-hidden="true" />
          <span>
            <b>{t({ et: 'Täna maksta', en: 'To pay today' }, locale)}</b>{' '}
            {due.map((item) => (
              <span className="day__payitem" key={item.id}>
                {t(item.label, locale)} · {t(item.amount, locale)}
                {item.how ? <span className="day__muted"> · {t(item.how, locale)}</span> : null}{' '}
              </span>
            ))}
          </span>
        </p>
      ) : null}
      {done ? (
        <p className="day__done">
          {t({ et: 'Tänane kava on tehtud.', en: 'Today’s plan is done.' }, locale)}
          {tomorrow && first ? (
            <>
              {' '}
              {t({ et: 'Homme esimesena', en: 'First thing tomorrow' }, locale)}:{' '}
              <a className="lnk" href={`#${dayAnchor(tomorrow)}`}>
                {first.kind === 'event'
                  ? `${timeLabel(first.event, locale)} ${t(first.event.label, locale)}`
                  : `${first.meal.time ?? ''} ${t(mealSlotLabel[first.meal.slot], locale)}`.trim()}
              </a>
            </>
          ) : null}
        </p>
      ) : null}
    </div>
  );
}

/**
 * Today's rows, which show where in the day you are (ADR-005): the rows
 * already behind fold into one line that says how many are done, and the next
 * one stands out where it is. It and the line under the subtitle are the only
 * parts that read the minute, so the clock re-renders them and not the page.
 */
function TodayTimeline({ trip, items, locale }: { trip: Trip; items: readonly TimelineItem[]; locale: Locale }) {
  const minutes = useMinutes();
  const { marks, lastDone } = dayProgress(items, minutes);
  // Keyed by its place in the whole day, so the rows left in a list keep
  // their state when the clock takes one out of it.
  const rows = items.map((item, i) => ({
    behind: i <= lastDone,
    row: <TimelineRow key={timelineKey(item)} trip={trip} item={item} locale={locale} planning mark={marks[i]} />,
  }));
  const behind = rows.filter((entry) => entry.behind).map((entry) => entry.row);
  return (
    <>
      {behind.length > 0 ? (
        <Disclosure className="dayline__done" label={t({ et: 'Tehtud', en: 'Done' }, locale)} count={behind.length}>
          <ol className="dayline">{behind}</ol>
        </Disclosure>
      ) : null}
      <ol className="dayline">{rows.filter((entry) => !entry.behind).map((entry) => entry.row)}</ol>
    </>
  );
}

function markClass(mark: RowMark): string {
  return mark ? `is-${mark}` : '';
}

function StepRow({
  trip,
  event,
  meal,
  locale,
  planning,
  record,
  mark,
}: {
  trip: Trip;
  event: DayEvent;
  meal?: MealCard;
  locale: Locale;
  planning: boolean;
  record?: boolean;
  mark?: RowMark;
}) {
  const resources = stepOwnResources(trip, event);
  const texts = planning ? [event.sub, meal?.note] : [];
  const notes = planning ? stepNotes(trip, event) : [];
  const label = t(event.label, locale);
  const detail = useRowDetail(texts, notes, label, locale);
  const next = mark === 'next';
  const now = mark === 'now';
  // "Optional" is a word of the plan: in recap the row is there because it
  // was done.
  const optional = planning && event.kind === 'optional';
  // The next step always has a way there when anything it names has one: the
  // eatery of a meal it carries, if the step has neither a place nor a way of
  // its own.
  const way =
    next && meal && !event.place && !resources.some((resource) => resource.kind === 'navigate')
      ? mealWay(trip, meal)
      : undefined;
  const links = (
    <StepLinks
      resources={way ? [way, ...resources] : resources}
      place={event.place}
      locale={locale}
      planning={planning}
    />
  );
  return (
    <li
      className={`dayrow ${event.kind === 'primary' ? 'dayrow--lead' : ''} ${optional ? 'dayrow--opt' : ''} ${
        record ? 'dayrow--record' : ''
      } ${markClass(mark)}`}
      aria-current={next ? 'step' : undefined}
    >
      {record ? null : (
        <span className={`dayrow__time ${event.night ? 'is-night' : ''}`}>{timeLabel(event, locale)}</span>
      )}
      <span className="dayrow__body">
        {next ? <NextWord locale={locale} /> : null}
        {now ? <NowWord locale={locale} /> : null}
        {optional ? (
          <span className="dayrow__opt">{t({ et: 'Valikuline', en: 'Optional' }, locale)}</span>
        ) : null}
        <span className="dayrow__label">{event.strong ? <b>{label}</b> : label}</span>
        {meal ? <MealLine trip={trip} meal={meal} locale={locale} /> : null}
        {/* On the next step the way there comes straight under the label, so
            it is on the first screen whatever the step goes on to say. */}
        {next ? links : null}
        {detail.body}
        {next ? null : links}
      </span>
      {detail.toggle}
    </li>
  );
}

/** Over the label of today's next row: the one word that says why it stands out. */
function NextWord({ locale }: { locale: Locale }) {
  return <span className="dayrow__next">{t({ et: 'Järgmisena', en: 'Next' }, locale)}</span>;
}

/** Over the label of the step that is happening: where the day stands now. */
function NowWord({ locale }: { locale: Locale }) {
  return <span className="dayrow__now">{t({ et: 'Praegu', en: 'Now' }, locale)}</span>;
}

/** A meal with no step to ride in: its time, or none rather than an invented
 *  one, and the same one-line register as inside a step. */
function MealRow({ trip, meal, locale, mark }: { trip: Trip; meal: MealCard; locale: Locale; mark?: RowMark }) {
  const detail = useRowDetail([meal.note], [], t(mealSlotLabel[meal.slot], locale), locale);
  const next = mark === 'next';
  const way = next ? mealWay(trip, meal) : undefined;
  return (
    <li
      className={`dayrow dayrow--meal ${markClass(mark)}`}
      aria-current={mark === 'next' ? 'step' : undefined}
    >
      <span className="dayrow__time">{meal.time ?? ''}</span>
      <span className="dayrow__body">
        {next ? <NextWord locale={locale} /> : null}
        <MealLine trip={trip} meal={meal} locale={locale} />
        {way ? <StepLinks resources={[way]} locale={locale} planning /> : null}
        {detail.body}
      </span>
      {detail.toggle}
    </li>
  );
}

/**
 * What a row says beyond its label, kept to two lines until asked.
 *
 * On the road a day is skimmed for times and names; the paragraph behind a
 * step is read once, when it is the step at hand. So the detail clamps to two
 * lines and a toggle at the row's end opens the rest, together with the body
 * of any rule bound to the step - whose title stays visible, because a warning
 * you have to tap to notice is no warning. The toggle is in the row only when
 * it opens something: a rule's body (the stylesheet looks for `.stepnote`), or
 * text the clamp hides, which the section measures (`data-clipped`, see
 * `watchClamps`). Print unclamps everything and drops the toggle.
 */
function useRowDetail(
  texts: readonly (Text | undefined)[],
  notes: readonly NoteCard[],
  label: string,
  locale: Locale,
): { body: ReactNode; toggle: ReactNode } {
  const [open, setOpen] = useState(false);
  const id = useId();
  const lines = texts.filter((text): text is Text => text !== undefined);
  if (lines.length === 0 && notes.length === 0) return { body: null, toggle: null };
  return {
    body: (
      <span className={`dayrow__detail ${open ? 'is-open' : ''}`} id={id}>
        {lines.length > 0 ? (
          <span className="dayrow__clamp">
            {lines.map((text, i) => (
              <small className="dayrow__sub" key={i}>{t(text, locale)}</small>
            ))}
          </span>
        ) : null}
        {notes.map((note) => (
          <span className="stepnote" key={note.id}>
            <span className="stepnote__title">
              <TriangleAlert className="stepnote__icon" aria-hidden="true" />
              {t(note.title, locale)}
            </span>
            <small className="stepnote__body">{t(note.body, locale)}</small>
          </span>
        ))}
      </span>
    ),
    toggle: (
      <button
        type="button"
        className="iconbtn dayrow__more"
        aria-expanded={open}
        aria-controls={id}
        aria-label={`${t(open ? { et: 'Vähem', en: 'Less' } : { et: 'Rohkem', en: 'More' }, locale)}: ${label}`}
        onClick={() => { setOpen(!open); }}
      >
        <ChevronDown className="icon" aria-hidden="true" />
      </button>
    ),
  };
}

/**
 * Marks the rows whose clamped detail hides text (`data-clipped`), so only
 * those show a toggle. One pass over the section, run again when its size
 * changes (a narrower column wraps more) and when its rows or their text
 * change (a view toggle, a language switch, today's rows moving with the
 * clock). An open row and a row inside a closed fold keep what was measured.
 */
function watchClamps(section: HTMLElement): () => void {
  let frame = 0;
  const measure = () => {
    frame = 0;
    // Read every row, then write: a write between two reads would lay the
    // page out again for each row.
    const found: [Element, boolean][] = [];
    for (const clamp of section.querySelectorAll<HTMLElement>('.dayrow__detail:not(.is-open) > .dayrow__clamp')) {
      const row = clamp.closest('.dayrow');
      if (row && clamp.clientHeight > 0) found.push([row, clamp.scrollHeight > clamp.clientHeight + 1]);
    }
    for (const [row, clipped] of found) row.toggleAttribute('data-clipped', clipped);
  };
  const schedule = () => { frame ||= requestAnimationFrame(measure); };
  const resized = new ResizeObserver(schedule);
  resized.observe(section);
  const changed = new MutationObserver(schedule);
  changed.observe(section, { childList: true, characterData: true, subtree: true });
  return () => {
    cancelAnimationFrame(frame);
    resized.disconnect();
    changed.disconnect();
  };
}

/** The reading a day needs that belongs to no hour of it: a road closed, a ticket
 *  to buy before setting off. One run-in line, deliberately not rows - the
 *  moment this needs rows, the entries want steps of their own. */
function DayResidue({ resources, locale }: { resources: readonly TripResource[]; locale: Locale }) {
  return (
    <p className="dayrefs">
      <span className="dayrefs__label">{t({ et: 'Enne minekut', en: 'Before you go' }, locale)}</span>
      {resources.map((resource) => (
        <a key={resource.id} className="lnk" href={resourceHref(resource)} target="_blank" rel="noopener">
          {t(resource.label, locale)}
        </a>
      ))}
    </p>
  );
}
