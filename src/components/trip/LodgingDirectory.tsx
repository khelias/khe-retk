import { Fragment } from 'react';
import { TriangleAlert } from 'lucide-react';
import type { MoneyItem, StayCard, Trip } from '@/data/types';
import type { Locale } from '@/lib/locale';
import { deadlineText, formatDateRange, moneyStatusLabel, nightText, t } from '@/lib/i18n';
import { mapSearchUrl } from '@/lib/trip-helpers';
import { cancelDeadline, stayDates, stayMoney } from '@/lib/trip-resources';
import { Emblem } from '@/components/Emblem';
import { Disclosure } from './Disclosure';
import { MoneyRow } from './MoneyRow';

interface LodgingDirectoryProps {
  trip: Trip;
  locale: Locale;
  planning: boolean;
  /** Today as an ISO date on the device, from the page's one clock. */
  today: string;
  /** A trip day in plan view (ADR-005): the stays already behind fold into
   *  one row, as the days do. */
  onTheRoad?: boolean;
}

/**
 * The bookings as a register, not a row of equal photo cards. On paper and on a
 * wide screen each stay is one row you can scan down a column of - dates,
 * price, check-in / check-out - with the photo demoted to a thumbnail, because
 * nobody picks a hotel from this list; they look up a detail about one they
 * already booked. A stay's sums live here, as rows of the money register, and
 * the practical hub does not repeat them on screen.
 */
export function LodgingDirectory({ trip, locale, planning, today, onTheRoad = false }: LodgingDirectoryProps) {
  if (!trip.stays) return null;
  const rows = trip.stays.map((stay) => (
    <StayRow
      key={stay.id}
      stay={stay}
      money={stayMoney(trip, stay)}
      locale={locale}
      planning={planning}
      today={today}
    />
  ));
  // A stay is behind once its last night is; stays are authored in order.
  const behind = onTheRoad ? trip.stays.filter((stay) => (stay.days?.at(-1) ?? today) < today).length : 0;
  return (
    <section className="section lodging" id="lodging" aria-labelledby="lodging-heading">
      <h2 className="section__title" id="lodging-heading">
        {t({ et: 'Majutus', en: 'Stays' }, locale)}
      </h2>
      {behind > 0 ? (
        <Disclosure
          className="stays__past"
          label={t({ et: 'Möödunud ööbimised', en: 'Past stays' }, locale)}
          count={behind}
        >
          <ul className="stays">{rows.slice(0, behind)}</ul>
        </Disclosure>
      ) : null}
      <ul className="stays">{rows.slice(behind)}</ul>
    </section>
  );
}

function StayRow({
  stay,
  money,
  locale,
  planning,
  today,
}: {
  stay: StayCard;
  /** The stay's rows of the money register; when there are any, they are its
   *  price line and `price` is not read. */
  money: readonly MoneyItem[];
  locale: Locale;
  planning: boolean;
  today: string;
}) {
  // A free cancellation that has run out is no longer an option to show; the
  // money view drops it the same way (`moneyTodo`).
  const deadline = stay.cancelBy ? cancelDeadline(stay.cancelBy) : undefined;
  const cancel = deadline && deadline.date >= today ? deadline : undefined;
  const dates = stayDates(stay);
  const span = dates ? formatDateRange(dates.checkin, dates.checkout, locale, { year: false }) : '';
  const period = [span, stay.nights === undefined ? '' : nightText(stay.nights, locale)]
    .filter(Boolean)
    .join(' · ');
  const times = [
    stay.checkIn ? `${t({ et: 'sisse', en: 'check-in' }, locale)} ${t(stay.checkIn, locale)}` : '',
    stay.checkOut ? `${t({ et: 'välja', en: 'check-out' }, locale)} ${t(stay.checkOut, locale)}` : '',
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <li className="stay">
      <div className="stay__grid">
        {stay.photo ? (
          <img className="stay__thumb" src={stay.photo} alt="" loading="lazy" />
        ) : stay.emblem ? (
          <div className="stay__thumb stay__thumb--art">
            <Emblem name={stay.emblem} />
          </div>
        ) : (
          <div className="stay__thumb stay__thumb--empty" aria-hidden="true" />
        )}

        <div className="stay__main">
          <p className="stay__name">
            {stay.href ? (
              <a href={stay.href} target="_blank" rel="noopener">{t(stay.name, locale)}</a>
            ) : (
              t(stay.name, locale)
            )}
          </p>
          <p className="stay__where">{t(stay.meta, locale)}</p>
        </div>

        <p className="stay__period">{period}</p>
        <p className="stay__times">{times}</p>
        {planning && money.length === 0 && stay.price ? <p className="stay__price">{t(stay.price, locale)}</p> : null}

        <p className="stay__links">
          {stay.mapQuery ? (
            <a className="lnk" href={mapSearchUrl(stay.mapQuery)} target="_blank" rel="noopener">
              {t({ et: 'Navigeeri', en: 'Navigate' }, locale)}
            </a>
          ) : null}
        </p>
      </div>

      {planning && money.length > 0 ? (
        <ul className="money__list stay__money">
          {money.map((item, j) => (
            <MoneyRow
              key={j}
              label={t(item.label, locale)}
              context={item.how ? t(item.how, locale) : undefined}
              amount={t(item.amount, locale)}
              // A deposit's label already says what it is.
              state={item.status === 'deposit' ? undefined : t(moneyStatusLabel[item.status], locale)}
            />
          ))}
        </ul>
      ) : null}
      {planning && cancel ? (
        <p className="stay__cancel">
          {t({ et: 'Tasuta tühistamine kuni', en: 'Free cancellation until' }, locale)}{' '}
          {deadlineText(cancel.date, cancel.time, locale)}
        </p>
      ) : null}

      {planning && stay.alert ? (
        <p className="stay__alert">
          <TriangleAlert className="icon" aria-hidden="true" />
          {t(stay.alert, locale)}
        </p>
      ) : null}

      {planning && stay.kv.length > 0 ? (
        <Disclosure
          label={t({ et: 'Majutuse detailid', en: 'Stay details' }, locale)}
          count={stay.kv.length}
        >
          <dl className="kv">
            {stay.kv.map((row, j) => (
              <Fragment key={j}>
                <dt>{t(row.k, locale)}</dt>
                <dd>{row.href ? <a className="lnk" href={row.href}>{t(row.v, locale)}</a> : t(row.v, locale)}</dd>
              </Fragment>
            ))}
          </dl>
        </Disclosure>
      ) : null}
    </li>
  );
}
