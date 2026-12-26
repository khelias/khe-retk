import type { ReactNode } from 'react';
import type { MoneyItem, NoteCard, ResourceKind, Trip, TripResource } from '@/data/types';
import type { Locale } from '@/lib/locale';
import { deadlineText, resourceShelfLabel, shortDate, t } from '@/lib/i18n';
import { Checklist } from '@/components/sections/Checklist';
import { eateryIds, hasPracticalInfo } from '@/lib/trip-helpers';
import {
  daysForResource,
  moneyTodo,
  moneyWith,
  resourceById,
  resourceHref,
  tripWideLinks,
  todoKey,
  tripWideNotes,
  type MoneyTodo,
} from '@/lib/trip-resources';
import { downloadTripKml, hasDayPlaces, tripRouteUrl } from '@/lib/trip-map';
import { Download, Navigation } from 'lucide-react';
import { Disclosure } from './Disclosure';
import { MoneyRow } from './MoneyRow';
import { ResourceLinks } from './ResourceLinks';

interface PracticalInfoProps {
  trip: Trip;
  locale: Locale;
  /** Today as an ISO date on the device, from the page's one clock. */
  today: string;
}

function dayRefs(days: readonly string[] | undefined, locale: Locale): string {
  if (!days?.length) return '';
  return days.map((day) => shortDate(day, locale)).join(', ');
}

/**
 * Everything that is true of the whole trip, on one surface with rules between
 * its parts. On screen it holds only what no day carries: a link, a rule or an
 * eatery that belongs to a day is on that day, and showing it here again is
 * what made the page say everything twice. Print keeps the full lists as the
 * plan's index, because paper has no links to follow and the hub is where the
 * addresses are spelled out (ADR-001).
 */
export function PracticalInfo({ trip, locale, today }: PracticalInfoProps) {
  const resources = trip.resources ?? [];
  const bookings = resources.filter((resource) => resource.kind === 'ticket');
  // In the printed index where we eat has its own shelf: every eatery
  // dumped in with the sights is a list nobody reads.
  const eaten = eateryIds(trip.meals);
  const food = resources.filter((resource) => eaten.has(resource.id));
  const reference = resources.filter(
    (resource) => resource.kind !== 'ticket' && !eaten.has(resource.id),
  );
  const wideNotes = tripWideNotes(trip);
  const wideLinks = tripWideLinks(trip);
  if (!hasPracticalInfo(trip)) return null;
  const todo = moneyTodo(trip, today);

  return (
    <section className="section practical" id="practical" aria-labelledby="practical-heading">
      <h2 className="section__title" id="practical-heading">
        {t({ et: 'Reisil vajalik', en: 'What you need on the road' }, locale)}
      </h2>

      <div className="practical__body">
        {trip.checklist ? (
          <Disclosure
            label={t({ et: 'Enne reisi', en: 'Before the trip' }, locale)}
            count={trip.checklist.length}
            // Open while there is still a departure to prepare for.
            defaultOpen={today < trip.startDate}
          >
            <Checklist tripId={trip.id} items={trip.checklist} locale={locale} />
          </Disclosure>
        ) : null}

        {trip.money ? (
          <Disclosure
            label={t({ et: 'Raha', en: 'Money' }, locale)}
            count={todo.length}
            defaultOpen
          >
            <MoneyPanel trip={trip} todo={todo} locale={locale} />
          </Disclosure>
        ) : null}

        {/* With a money register the tickets are its rows; the list stays as
            the printed booking index, where their addresses are spelled out. */}
        {bookings.length > 0 ? (
          <Disclosure
            className={trip.money ? 'print-only' : undefined}
            label={t({ et: 'Broneeringud ja tähtajad', en: 'Bookings and deadlines' }, locale)}
            count={bookings.length}
            defaultOpen
          >
            <BookingList trip={trip} bookings={bookings} locale={locale} />
          </Disclosure>
        ) : null}

        {/* On screen only the trip-wide rules: the rest sit on their days.
            Print keeps the full list as the plan's index (ADR-001). */}
        {wideNotes.length > 0 ? (
          <Disclosure
            className="screen-only"
            label={t({ et: 'Reeglid ja ohutus', en: 'Rules and safety' }, locale)}
            count={wideNotes.length}
          >
            <NoteList notes={wideNotes} locale={locale} />
          </Disclosure>
        ) : null}
        {trip.notes ? (
          <Disclosure
            className="print-only"
            label={t({ et: 'Reeglid ja ohutus', en: 'Rules and safety' }, locale)}
            count={trip.notes.length}
          >
            <NoteList notes={trip.notes} locale={locale} />
          </Disclosure>
        ) : null}

        {trip.budget ? (
          <Disclosure
            label={t({ et: 'Eelarve', en: 'Budget' }, locale)}
            count={trip.budget.length}
          >
            <Budget trip={trip} locale={locale} />
          </Disclosure>
        ) : null}

        {wideLinks.length > 0 ? (
          <Disclosure
            className="screen-only"
            label={t({ et: 'Kasulikud lingid', en: 'Useful links' }, locale)}
            count={wideLinks.length}
          >
            <ReferenceShelf resources={wideLinks} locale={locale} />
          </Disclosure>
        ) : null}
        {reference.length > 0 ? (
          <Disclosure
            className="print-only"
            label={t({ et: 'Kasulikud lingid', en: 'Useful links' }, locale)}
            count={reference.length}
          >
            <ReferenceShelf resources={reference} locale={locale} />
          </Disclosure>
        ) : null}
        {food.length > 0 ? (
          <Disclosure
            className="print-only"
            label={t({ et: 'Söögikohad', en: 'Where to eat' }, locale)}
            count={food.length}
          >
            <ResourceLinks
              resources={food}
              locale={locale}
              label={t({ et: 'Söögikohad', en: 'Where to eat' }, locale)}
            />
          </Disclosure>
        ) : null}

        {hasDayPlaces(trip) ? (
          <Disclosure label={t({ et: 'Google Mapsis', en: 'In Google Maps' }, locale)} className="practical__gmaps">
            <GoogleMapsSetup trip={trip} locale={locale} />
          </Disclosure>
        ) : null}
      </div>
    </section>
  );
}

/** A sum the stay's own row shows: paid or optional and bound to a stay. The
 *  hub leaves it out on screen and prints it, so the paper register is whole.
 *  A deposit still out and a sum still to pay stay in the hub either way. */
function onStay(item: MoneyItem): boolean {
  return Boolean(item.stayId) && (item.status === 'paid' || item.status === 'optional');
}

/**
 * One status of the register: the sums the hub shows, and after them, for
 * print only, the ones a stay carries. `frame` wraps the two lists with the
 * heading or toggle of the status, and is told how many sums show on screen;
 * with none, the whole of it is for print.
 */
function MoneyGroup({
  trip,
  items,
  locale,
  frame,
}: {
  trip: Trip;
  items: readonly MoneyItem[];
  locale: Locale;
  frame: (lists: ReactNode, shown: number) => ReactNode;
}) {
  if (items.length === 0) return null;
  const shown = items.filter((item) => !onStay(item));
  const carried = items.filter(onStay);
  const lists = (
    <>
      {shown.length > 0 ? <MoneyList trip={trip} items={shown} locale={locale} /> : null}
      {carried.length > 0 ? (
        <div className="print-only">
          <MoneyList trip={trip} items={carried} locale={locale} />
        </div>
      ) : null}
    </>
  );
  return shown.length > 0 ? frame(lists, shown.length) : <div className="print-only">{frame(lists, 0)}</div>;
}

/**
 * What the trip costs and what is still ahead, from the one money register:
 * first everything still to pay or do and every free cancellation still open,
 * by date; then what is held as a deposit, what is optional, and, closed, what
 * is paid. A stay's paid and optional sums are on the stay, so on screen the
 * register lists what no stay carries; print has every row. The checklist
 * stays its own list: its ticks are stored by id.
 */
function MoneyPanel({ trip, todo, locale }: { trip: Trip; todo: readonly MoneyTodo[]; locale: Locale }) {
  const deposits = moneyWith(trip, 'deposit');
  return (
    <div className="money">
      <h4 className="shelf__title">{t({ et: 'Maksta ja tähtajad', en: 'To pay and deadlines' }, locale)}</h4>
      {todo.length > 0 ? (
        <ul className="money__list">
          {todo.map((entry) => (
            <TodoRow key={todoKey(entry)} trip={trip} entry={entry} locale={locale} />
          ))}
        </ul>
      ) : (
        <p className="money__none">{t({ et: 'Kõik on makstud.', en: 'Everything is paid.' }, locale)}</p>
      )}
      {deposits.length > 0 ? (
        <>
          <h4 className="shelf__title">{t({ et: 'Tagatisrahad', en: 'Deposits' }, locale)}</h4>
          <MoneyList trip={trip} items={deposits} locale={locale} />
        </>
      ) : null}
      <MoneyGroup
        trip={trip}
        items={moneyWith(trip, 'optional')}
        locale={locale}
        frame={(lists) => (
          <>
            <h4 className="shelf__title">{t({ et: 'Valikulised', en: 'Optional' }, locale)}</h4>
            {lists}
          </>
        )}
      />
      <MoneyGroup
        trip={trip}
        items={moneyWith(trip, 'paid')}
        locale={locale}
        frame={(lists, shown) => (
          <Disclosure className="money__paid" label={t({ et: 'Makstud', en: 'Paid' }, locale)} count={shown}>
            {lists}
          </Disclosure>
        )}
      />
    </div>
  );
}

export function TodoRow({ trip, entry, locale }: { trip: Trip; entry: MoneyTodo; locale: Locale }) {
  if (entry.kind === 'due') return <RegisterRow trip={trip} item={entry.item} locale={locale} overdue={entry.overdue} />;
  return (
    <MoneyRow
      date={deadlineText(entry.date, entry.time, locale)}
      label={t({ et: 'Viimane tasuta tühistamine', en: 'Last free cancellation' }, locale)}
      context={t(entry.stay.name, locale)}
      amount=""
    />
  );
}

export function MoneyList({
  trip,
  items,
  locale,
  paid = false,
  today,
}: {
  trip: Trip;
  items: readonly MoneyItem[];
  locale: Locale;
  /** Say which sums are paid: in a list that mixes paid and unpaid ones. */
  paid?: boolean;
  /** Say which sums still to pay are past their date. */
  today?: string;
}) {
  return (
    <ul className="money__list">
      {items.map((item) => (
        <RegisterRow
          key={item.id}
          trip={trip}
          item={item}
          locale={locale}
          paid={paid && item.status === 'paid'}
          overdue={today !== undefined && item.status === 'due' && item.date !== undefined && item.date < today}
        />
      ))}
    </ul>
  );
}

/** One sum of the register: its date, what it is (with the page that sells
 *  it, if any), the stay it belongs to and how it is paid, and the amount. */
function RegisterRow({
  trip,
  item,
  locale,
  overdue,
  paid,
}: {
  trip: Trip;
  item: MoneyItem;
  locale: Locale;
  paid?: boolean;
  /** Still to pay, and its date has gone: only the list of what is to pay says so. */
  overdue?: boolean;
}) {
  const resource = item.resourceId ? resourceById(trip, item.resourceId) : undefined;
  const stay = item.stayId ? trip.stays?.find((candidate) => candidate.id === item.stayId) : undefined;
  // The ticket's own rule (until when it can be cancelled) rides with its sum,
  // since the ticket list is only the printed index once there is a register.
  const context = [stay?.name, item.how, resource?.deadline]
    .flatMap((text) => (text ? [t(text, locale)] : []))
    .join(' · ');
  return (
    <MoneyRow
      date={item.date ? shortDate(item.date, locale) : ''}
      label={
        resource ? (
          <a className="lnk" href={resourceHref(resource)} target="_blank" rel="noopener">
            {t(item.label, locale)}
          </a>
        ) : (
          t(item.label, locale)
        )
      }
      context={context || undefined}
      amount={t(item.amount, locale)}
      state={
        overdue
          ? t({ et: 'tähtaeg möödas', en: 'past its date' }, locale)
          : paid
            ? t({ et: 'makstud', en: 'paid' }, locale)
            : undefined
      }
    />
  );
}

function BookingList({
  trip,
  bookings,
  locale,
}: {
  trip: Trip;
  bookings: readonly TripResource[];
  locale: Locale;
}) {
  return (
    <ul className="bookings">
      {bookings.map((booking) => (
        <li key={booking.id}>
          <div className="bookings__head">
            <a
              className="bookings__name"
              href={booking.url ?? '#'}
              target="_blank"
              rel="noopener"
            >
              {t(booking.label, locale)}
            </a>
            {booking.price ? <span className="bookings__price">{t(booking.price, locale)}</span> : null}
          </div>
          {booking.detail ? <p className="bookings__detail">{t(booking.detail, locale)}</p> : null}
          <p className="bookings__meta">
            {booking.deadline ? <span>{t(booking.deadline, locale)}</span> : null}
            <BookingDays trip={trip} booking={booking} locale={locale} />
          </p>
        </li>
      ))}
    </ul>
  );
}

/** A booking reaches its day either by `days` or by the step that carries it,
 *  so the citation has to read both - otherwise moving a binding onto a step
 *  would silently blank the date here. */
function BookingDays({
  trip,
  booking,
  locale,
}: {
  trip: Trip;
  booking: TripResource;
  locale: Locale;
}) {
  const days = daysForResource(trip, booking);
  if (days.length === 0) return null;
  return <span>{dayRefs(days, locale)}</span>;
}

function NoteList({ notes, locale }: { notes: readonly NoteCard[]; locale: Locale }) {
  return (
    <ul className="notes">
      {notes.map((note) => (
        <li key={note.id}>
          <p className="notes__title">
            {t(note.title, locale)}
            {note.days?.length ? <span>{dayRefs(note.days, locale)}</span> : null}
          </p>
          <p className="notes__body">{t(note.body, locale)}</p>
        </li>
      ))}
    </ul>
  );
}

const referenceOrder: readonly ResourceKind[] = ['official', 'info', 'navigate'];

/**
 * The trip taken into Google's own app, done once before leaving. It lives
 * here rather than under the map because it is setup, not something the map
 * is read for, and it is the one place a phone can reach it.
 */
function GoogleMapsSetup({ trip, locale }: { trip: Trip; locale: Locale }) {
  const route = tripRouteUrl(trip);
  return (
    <div className="gmaps">
      <p>
        {t(
          {
            et: 'Kogu kaart Google Mapsi äppi: lae fail alla, impordi see arvutis aadressil mymaps.google.com ja kaart ongi telefonis salvestatud kaartide all.',
            en: 'The whole map in the Google Maps app: download the file, import it on a computer at mymaps.google.com, and the map shows up among saved maps on the phone.',
          },
          locale,
        )}
      </p>
      <div className="gmaps__actions">
        <button type="button" className="textbtn" onClick={() => { downloadTripKml(trip, locale); }}>
          <Download className="icon" aria-hidden="true" />
          {t({ et: 'Lae kaardifail alla', en: 'Download the map file' }, locale)}
        </button>
        {route ? (
          <a className="textbtn" href={route} target="_blank" rel="noopener">
            <Navigation className="icon" aria-hidden="true" />
            {t({ et: 'Kogu reis ühe marsruudina', en: 'The whole trip as one route' }, locale)}
          </a>
        ) : null}
      </div>
    </div>
  );
}

function ReferenceShelf({ resources, locale }: { resources: readonly TripResource[]; locale: Locale }) {
  return (
    <>
      {referenceOrder.map((kind) => {
        const group = resources.filter((resource) => resource.kind === kind);
        if (group.length === 0) return null;
        const label = t(resourceShelfLabel[kind], locale);
        return (
          <div className="shelf" key={kind}>
            <h4 className="shelf__title">{label}</h4>
            <ResourceLinks resources={group} locale={locale} label={label} />
          </div>
        );
      })}
    </>
  );
}

/** What the trip costs by heading, as a plain table: the sums down one
 *  column, the authored total under a rule. No bars: the amounts are ranges
 *  in two currencies, and a bar drawn from them claimed a scale they lack. */
function Budget({ trip, locale }: { trip: Trip; locale: Locale }) {
  if (!trip.budget) return null;
  return (
    <>
      <table className="budget">
        <tbody>
          {trip.budget.map((row, i) => (
            <tr className={row.total ? 'budget__total' : undefined} key={i}>
              <th scope="row">
                {t(row.label, locale)}
                {row.sub ? <small>{t(row.sub, locale)}</small> : null}
              </th>
              <td>{t(row.amount, locale)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {trip.budgetNote ? <p className="budget__note">{t(trip.budgetNote, locale)}</p> : null}
    </>
  );
}
