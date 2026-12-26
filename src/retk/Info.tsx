import { useContext, useId, useState, type ReactNode } from 'react';
import { ChevronRight, ExternalLink, Navigation, TriangleAlert } from 'lucide-react';
import type { BudgetRow, NoteCard, StayCard, Trip } from '@/data/types';
import type { PhotoCredit } from '@/data/demo-photos';
import type { Locale, Text } from '@/lib/locale';
import { formatDateRange, nightText, t } from '@/lib/i18n';
import { mapSearchUrl } from '@/lib/trip-helpers';
import { stayQuery } from '@/lib/trip-map';
import { datedTodo, moneyWith, resourceHref, rowMoney, stayDates, todoKey, tripWideNotes, tripWideResources } from '@/lib/trip-resources';
import { OfflineLine } from '@/components/OfflineLine';
import { Checklist } from '@/components/sections/Checklist';
import { MoneyList, TodoRow } from '@/components/trip/PracticalInfo';
import { Sheet } from './Sheet';
import { OpenStay } from './open-stay';

const copy = {
  info: { et: 'Info', en: 'Info' },
  nights: { et: 'Ööbimised', en: 'Nights' },
  tonight: { et: 'Täna öösel', en: 'Tonight' },
  money: { et: 'Raha', en: 'Money' },
  byRow: { et: 'Kulud eelarve ridade kaupa', en: 'Costs by budget row' },
  todo: { et: 'Maksta', en: 'To pay' },
  allPaid: { et: 'Kõik on makstud.', en: 'Everything is paid.' },
  go: { et: 'Juhata sinna', en: 'Take me there' },
  booking: { et: 'Ava Bookingus', en: 'Open in Booking' },
  airbnb: { et: 'Ava Airbnb-s', en: 'Open in Airbnb' },
  page: { et: 'Majutuse leht', en: 'The stay’s page' },
  checkIn: { et: 'sisse', en: 'check-in' },
  checkOut: { et: 'välja', en: 'check-out' },
  deposits: { et: 'Tagatisrahad', en: 'Deposits' },
  checklist: { et: 'Meelespea', en: 'Checklist' },
  notes: { et: 'Märkmed', en: 'Notes' },
  links: { et: 'Kasulikud lingid', en: 'Useful links' },
  photos: { et: 'Fotod', en: 'Photos' },
  resized: { et: 'suurust muudetud', en: 'resized' },
  source: { et: 'allikas', en: 'source' },
} satisfies Record<string, Text>;

/** Where a stay stands against tonight. */
function stayState(days: readonly string[], today: string): 'past' | 'tonight' | 'ahead' {
  if (days.includes(today)) return 'tonight';
  return days.every((day) => day < today) ? 'past' : 'ahead';
}

/**
 * The first number in an amount such as `1234 €`, `€1,200` or `1 234,50 €`,
 * for a bar's width only: a separator before three digits groups thousands.
 */
function amountOf(text: string): number {
  const first = /\d[\d\s.,]*/.exec(text)?.[0].trim() ?? '';
  return Number.parseFloat(first.replace(/[\s.,](?=\d{3}(?!\d))/g, '').replace(',', '.')) || 0;
}

function Panel({ title, head, children }: { title: string; head?: ReactNode; children: ReactNode }) {
  const id = useId();
  const heading = <h2 id={id}>{title}</h2>;
  return (
    <section className="retk-panel" aria-labelledby={id}>
      {head ? <div className="retk-panel__head">{heading}{head}</div> : heading}
      {children}
    </section>
  );
}

interface InfoProps {
  trip: Trip;
  locale: Locale;
  today: string;
  /** The page's heading: on a phone the view's, on a computer the bar's. */
  heading: boolean;
  /** Opens a budget row's sheet, by its place in `trip.budget`. */
  onOpenRow?: (index: number) => void;
  /** The demo photos' credits, once, at the end (ADR-018). */
  credits?: readonly PhotoCredit[];
}

/**
 * Info (ADR-015 point 1): the nights as a bar and the stays (each a row
 * of its name, nights and alert that opens its sheet as a step's
 * row does, tonight's raised), the money as a bar by
 * budget row with what is still to pay and the deposits, the checklist, the
 * trip-wide notes as chips that open, and the useful links. On a computer the
 * same, as panels.
 */
export function Info({ trip, locale, today, heading, onOpenRow, credits = [] }: InfoProps) {
  const stays = (trip.stays ?? []).flatMap((stay) =>
    stay.days?.length ? [{ stay, days: stay.days, state: stayState(stay.days, today) }] : []);
  // A night on a train or a ferry is a night too, as the shelf counts it (`trip.nights`).
  const spans = [
    ...stays.map(({ stay, days, state }) => ({ key: stay.id, first: days[0] ?? '', nights: days.length, state })),
    ...(trip.itinerary ?? []).flatMap((day) =>
      day.date && day.events.some((event) => event.night)
        ? [{ key: `aboard-${day.date}`, first: day.date, nights: 1, state: stayState([day.date], today) }]
        : []),
  ].sort((a, b) => a.first.localeCompare(b.first));
  const notes = tripWideNotes(trip);
  // Tickets stay among the links: Info lists only the sums still ahead, so a
  // paid ticket's page has no other home here.
  const links = tripWideResources(trip);
  return (
    <div className="retk-info">
      {heading ? <h1 className="retk-title">{t(copy.info, locale)}</h1> : null}
      <OfflineLine locale={locale} />
      {stays.length > 0 ? <Nights stays={stays} spans={spans} locale={locale} /> : null}
      {trip.budget || trip.money ? <Money trip={trip} locale={locale} today={today} onOpenRow={onOpenRow} /> : null}
      {trip.checklist?.length ? (
        <Panel title={t(copy.checklist, locale)}>
          <Checklist tripId={trip.id} items={trip.checklist} locale={locale} />
        </Panel>
      ) : null}
      {notes.length > 0 ? <Notes notes={notes} locale={locale} /> : null}
      {links.length > 0 ? (
        <Panel title={t(copy.links, locale)}>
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
        </Panel>
      ) : null}
      {credits.length > 0 ? (
        <Panel title={t(copy.photos, locale)}>
          <ul className="retk-credits">
            {credits.map((credit, i) => (
              <li key={`${String(i)} ${credit.source}`}>
                {credit.author}, <a href={credit.licenseUrl} target="_blank" rel="noopener license">{credit.license}</a>
                {', '}
                <a href={credit.source} target="_blank" rel="noopener">{t(copy.source, locale)}</a>, {t(copy.resized, locale)}
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}
    </div>
  );
}

interface StayLine {
  stay: StayCard;
  days: readonly string[];
  state: ReturnType<typeof stayState>;
}

interface NightSpan {
  key: string;
  nights: number;
  state: ReturnType<typeof stayState>;
}

/** The nights as a bar in date order, a stay's span and a night aboard alike, and the stays
 *  under it; a night aboard has no row, its day says where it was spent. */
function Nights({ stays, spans, locale }: { stays: readonly StayLine[]; spans: readonly NightSpan[]; locale: Locale }) {
  const total = spans.reduce((sum, { nights }) => sum + nights, 0);
  return (
    <Panel title={t(copy.nights, locale)}>
      <div className="retk-bar-chart" aria-hidden="true">
        {spans.map(({ key, nights, state }) => (
          <span key={key} className={`is-${state}`} style={{ flexGrow: nights }} />
        ))}
      </div>
      <p className="retk-panel__note">{nightText(total, locale)}</p>
      <ul className="retk-stays">
        {stays.map(({ stay, days, state }) => (
          <StayRow key={stay.id} stay={stay} days={days} state={state} locale={locale} />
        ))}
      </ul>
    </Panel>
  );
}

/** `6.–8. dets · 2 ööd`: a stay's nights, on its row and its sheet. */
function stayWhen(days: readonly string[], locale: Locale): string {
  const dates = stayDates({ days });
  return [
    dates ? formatDateRange(dates.checkin, dates.checkout, locale, { year: false }) : '',
    nightText(days.length, locale),
  ].filter(Boolean).join(' · ');
}

function StayRow({ stay, days, state, locale }: StayLine & { locale: Locale }) {
  const onOpen = useContext(OpenStay);
  const body = (
    <>
      {state === 'tonight' ? <span className="retk-stays__tonight">{t(copy.tonight, locale)}</span> : null}
      <span className="retk-stays__name">{t(stay.name, locale)}</span>
      <span className="retk-stays__when">{stayWhen(days, locale)}</span>
    </>
  );
  return (
    <li className={`is-${state}`}>
      {onOpen ? (
        <button type="button" className="retk-stays__main retk-stays__main--opens" data-stay={stay.id} onClick={() => { onOpen(stay); }}>
          {body}
          <ChevronRight className="retk-icon retk-stays__more" aria-hidden="true" />
        </button>
      ) : (
        <div className="retk-stays__main">{body}</div>
      )}
      {stay.alert && state !== 'past' ? (
        <p className="retk-stays__alert">
          <TriangleAlert className="retk-icon" aria-hidden="true" />
          {t(stay.alert, locale)}
        </p>
      ) : null}
    </li>
  );
}

/** The link to a stay's own page, named by where it is booked. */
function pageLabel(href: string): Text {
  let host: string;
  try {
    host = new URL(href).hostname.replace(/^www\./, '');
  } catch {
    return copy.page;
  }
  const on = (site: string) => host === site || host.endsWith(`.${site}`);
  if (on('booking.com')) return copy.booking;
  if (on('airbnb.com')) return copy.airbnb;
  return copy.page;
}

interface StaySheetProps {
  stay: StayCard;
  locale: Locale;
  modal: boolean;
  onClose: () => void;
}

/** One stay, read-only: its nights, where it is and when in and out, its
 *  alert and details, the way there and its own page. */
export function StaySheet({ stay, locale, modal, onClose }: StaySheetProps) {
  const times = [
    stay.checkIn ? `${t(copy.checkIn, locale)} ${t(stay.checkIn, locale)}` : '',
    stay.checkOut ? `${t(copy.checkOut, locale)} ${t(stay.checkOut, locale)}` : '',
  ].filter(Boolean);
  const query = stayQuery(stay);
  return (
    <Sheet
      locale={locale}
      modal={modal}
      onClose={onClose}
      opener={`[data-stay="${CSS.escape(stay.id)}"]`}
      when={stay.days?.length ? stayWhen(stay.days, locale) : undefined}
      title={t(stay.name, locale)}
    >
      <p className="retk-sheet__detail">{[t(stay.meta, locale), ...times].filter(Boolean).join(' · ')}</p>
      {stay.alert ? (
        <p className="retk-sheet__place">
          <TriangleAlert className="retk-icon" aria-hidden="true" />
          {t(stay.alert, locale)}
        </p>
      ) : null}
      {stay.kv.length > 0 ? (
        <dl className="retk-sheet__facts">
          {stay.kv.map((row, i) => (
            <div key={i}>
              <dt>{t(row.k, locale)}</dt>
              <dd>{row.href ? <a href={row.href} target="_blank" rel="noopener">{t(row.v, locale)}</a> : t(row.v, locale)}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      <div className="retk-sheet__actions">
        {query ? (
          <a className="retk-button retk-button--primary" href={mapSearchUrl(query)} target="_blank" rel="noopener">
            <Navigation className="retk-icon" aria-hidden="true" />
            {t(copy.go, locale)}
          </a>
        ) : null}
        {stay.href ? (
          <a className="retk-button" href={stay.href} target="_blank" rel="noopener">
            {t(pageLabel(stay.href), locale)}
            <ExternalLink className="retk-icon" aria-hidden="true" />
          </a>
        ) : null}
      </div>
    </Sheet>
  );
}

function Money({ trip, locale, today, onOpenRow }: { trip: Trip; locale: Locale; today: string; onOpenRow?: (index: number) => void }) {
  // Each row keeps its place in `trip.budget`, which is what opens its sheet.
  const rows = (trip.budget ?? []).flatMap((row, index) => (row.total ? [] : [{ row, index }]));
  const total = trip.budget?.find((row) => row.total);
  const todo = datedTodo(trip, today);
  const deposits = moneyWith(trip, 'deposit');
  // From full ink on the first row to the lightest on the last, however many.
  const share = (i: number) => String(rows.length > 1 ? i / (rows.length - 1) : 0);
  return (
    <Panel
      title={t(copy.money, locale)}
      head={total ? <span className="retk-panel__total">{t(total.amount, locale)}</span> : undefined}
    >
      {rows.length > 0 ? (
        <>
          <div className="retk-bar-chart retk-bar-chart--money" role="img" aria-label={t(copy.byRow, locale)}>
            {rows.map(({ row }, i) => (
              <span key={i} style={{ flexGrow: amountOf(t(row.amount, locale)) || 1, ['--share' as string]: share(i) }} />
            ))}
          </div>
          <ul className="retk-legend">
            {rows.map(({ row, index }, i) => {
              const body = (
                <>
                  <span className="retk-legend__label">
                    <span className="retk-legend__dot" style={{ ['--share' as string]: share(i) }} aria-hidden="true" />
                    {t(row.label, locale)}
                  </span>
                  <span className="retk-legend__amount">{t(row.amount, locale)}</span>
                </>
              );
              // A row opens when it has more to say than its line: its sums or its note.
              const opens = onOpenRow && (row.moneyIds?.length || row.sub);
              return (
                <li key={index}>
                  {opens ? (
                    <button type="button" className="retk-legend__row retk-legend__row--opens" data-budget={index} onClick={() => { onOpenRow(index); }}>
                      {body}
                      <ChevronRight className="retk-icon retk-legend__more" aria-hidden="true" />
                    </button>
                  ) : (
                    <div className="retk-legend__row">{body}</div>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      ) : null}
      {todo.length > 0 ? (
        <>
          <h3>{t(copy.todo, locale)}</h3>
          <ul className="money__list">
            {todo.map((entry) => (
              <TodoRow key={todoKey(entry)} trip={trip} entry={entry} locale={locale} />
            ))}
          </ul>
        </>
      ) : trip.money?.length && moneyWith(trip, 'due').length === 0 ? (
        <p className="retk-panel__note">{t(copy.allPaid, locale)}</p>
      ) : null}
      {deposits.length > 0 ? (
        <>
          <h3>{t(copy.deposits, locale)}</h3>
          <MoneyList trip={trip} items={deposits} locale={locale} />
        </>
      ) : null}
    </Panel>
  );
}

interface BudgetSheetProps {
  trip: Trip;
  row: BudgetRow;
  index: number;
  locale: Locale;
  today: string;
  onClose: () => void;
}

/** One budget row: what it counts, then the sums it adds up, each with its
 *  date and how it is paid, the paid ones and those past their date marked. */
export function BudgetSheet({ trip, row, index, locale, today, onClose }: BudgetSheetProps) {
  const sums = rowMoney(trip, row);
  return (
    <Sheet locale={locale} modal onClose={onClose} opener={`[data-budget="${String(index)}"]`} when={t(row.amount, locale)} title={t(row.label, locale)}>
      {row.sub ? <p className="retk-sheet__detail">{t(row.sub, locale)}</p> : null}
      {sums.length > 0 ? <MoneyList trip={trip} items={sums} locale={locale} paid today={today} /> : null}
    </Sheet>
  );
}

function Notes({ notes, locale }: { notes: readonly NoteCard[]; locale: Locale }) {
  const [open, setOpen] = useState<string | null>(null);
  const noteId = useId();
  const shown = notes.find((note) => note.id === open);
  return (
    <Panel title={t(copy.notes, locale)}>
      <div className="retk-note-chips">
        {notes.map((note) => (
          <button
            key={note.id}
            type="button"
            className="retk-chip"
            aria-expanded={open === note.id}
            aria-controls={noteId}
            onClick={() => { setOpen(open === note.id ? null : note.id); }}
          >
            {t(note.title, locale)}
          </button>
        ))}
      </div>
      <div className="retk-note" id={noteId} hidden={!shown}>
        {shown ? (
          <>
            <h3>{t(shown.title, locale)}</h3>
            <p>{t(shown.body, locale)}</p>
          </>
        ) : null}
      </div>
    </Panel>
  );
}
