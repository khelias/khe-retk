import { useMemo, useRef, useState } from 'react';
import { ExternalLink, Navigation } from 'lucide-react';
import type { DayCard, DayEvent, Trip } from '@/data/types';
import type { Locale, Text } from '@/lib/locale';
import { formatDateRange, nightText, resourceKindLabel, t } from '@/lib/i18n';
import { isoPlusDays, routeStops } from '@/lib/trip-helpers';
import { StayName } from './StayName';
import { baseStays, dayProgress, dayTimeline, stepOwnResources, timeLabel, type TimelineItem } from '@/lib/trip-resources';
import { hasDayPlaces, journeyLegs, routeParts, stepWays, tripLine, tripRouteUrl, type MapScope } from '@/lib/trip-map';
import { useMinutes } from '@/lib/use-now';
import { TripMap } from './TripMap';

const copy = {
  map: { et: 'Kogu reisi teekond', en: 'The whole trip’s route' },
  scope: { et: 'Kaardi ulatus', en: 'Map scope' },
  today: { et: 'Täna', en: 'Today' },
  whole: { et: 'Kogu reis', en: 'Whole trip' },
  // On a trip with a way there, the whole trip is two views: what is done
  // there, and the way from home and back.
  there: { et: 'Kohapeal', en: 'There' },
  journey: { et: 'Kogu teekond', en: 'Whole journey' },
  left: { et: 'Täna veel', en: 'Still today' },
  noMap: { et: 'Selle reisi teed pole kaardile kantud.', en: 'This trip’s road is not on the map.' },
  bases: { et: 'Ööbimiskohad', en: 'Bases' },
  inGoogle: { et: 'Kogu reis Google Mapsis', en: 'Whole trip in Google Maps' },
} satisfies Record<string, Text>;

type View = 'today' | 'whole' | 'journey';

/** How far down the map the toggle between views reaches, in px. */
const TOGGLE_PX = 56;

interface RetkMapProps {
  trip: Trip;
  locale: Locale;
  isDark: boolean;
  today: string;
  /** Today's day on a trip day. */
  todayCard?: DayCard;
  /** A step's mark opens its sheet, as its row does. */
  onOpenStep?: (event: DayEvent) => void;
}

/**
 * Kaart (ADR-015 point 1), keyed by today in the shell so a new day opens on
 * its own stretch: the trip's map (`TripMap`), over it a toggle where the trip
 * has more than one view (today on a trip day; the whole way from home on a
 * trip whose days say its ports or flights), under it the steps left today,
 * each with its way there, the bases in order, each framing its own steps,
 * and the whole trip as one route in Google Maps.
 */
export function RetkMap({ trip, locale, isDark, today, todayCard, onOpenStep }: RetkMapProps) {
  const page = useRef<HTMLDivElement | null>(null);
  const parts = useMemo(() => routeParts(trip, today), [trip, today]);
  const journey = useMemo(() => journeyLegs(trip).length > 0, [trip]);
  // Today can be framed only on a day with a stretch of road of its own.
  const hasStretch = Boolean(todayCard) && parts.today.some((piece) => piece.length > 1);
  const [view, setView] = useState<View>(hasStretch ? 'today' : 'whole');
  // A base picked below the map frames it and its steps, until a view is picked again.
  const [focus, setFocus] = useState<string | null>(null);
  const hasMap = tripLine(trip).coords.length > 0;
  const views: readonly { id: View; label: Text }[] = [
    ...(hasStretch ? [{ id: 'today' as const, label: copy.today }] : []),
    { id: 'whole', label: journey ? copy.there : copy.whole },
    ...(journey ? [{ id: 'journey' as const, label: copy.journey }] : []),
  ];
  const scope: MapScope = focus ? { kind: 'base', stopId: focus } : { kind: view };
  const tripUrl = hasDayPlaces(trip) ? tripRouteUrl(trip) : undefined;

  return (
    <div className="retk-kaart" ref={page}>
      {hasMap ? (
        <TripMap
          className="retk-kaart__map"
          trip={trip}
          locale={locale}
          isDark={isDark}
          today={today}
          scope={scope}
          label={t(copy.map, locale)}
          covered={views.length > 1 ? TOGGLE_PX : 0}
          onOpenStep={onOpenStep}
        />
      ) : (
        <p className="retk-empty">{t(copy.noMap, locale)}</p>
      )}
      {hasMap && views.length > 1 ? (
        <div className="retk-toggle retk-kaart__scope" role="group" aria-label={t(copy.scope, locale)}>
          {views.map(({ id, label }) => (
            <button key={id} type="button" aria-pressed={!focus && view === id} onClick={() => { setView(id); setFocus(null); }}>
              {t(label, locale)}
            </button>
          ))}
        </div>
      ) : null}
      {todayCard ? <StepsLeft trip={trip} day={todayCard} locale={locale} /> : null}
      {hasMap ? (
        <Bases
          trip={trip}
          locale={locale}
          focus={focus}
          tripUrl={tripUrl}
          onFocus={(id) => {
            setFocus(id);
            page.current?.querySelector('.retk-kaart__map')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
          }}
        />
      ) : null}
    </div>
  );
}

/** The bases in order with the stays slept in, each a button that frames it and its steps on the map. */
function Bases({
  trip,
  locale,
  focus,
  onFocus,
  tripUrl,
}: {
  trip: Trip;
  locale: Locale;
  focus: string | null;
  onFocus: (id: string | null) => void;
  tripUrl?: string;
}) {
  return (
    <section className="retk-kaart__bases" aria-labelledby="retk-bases">
      <h2 id="retk-bases">{t(copy.bases, locale)}</h2>
      <ol>
        {routeStops(trip).map((stop) => (
          <li key={stop.id}>
            <button type="button" aria-pressed={focus === stop.id} onClick={() => { onFocus(focus === stop.id ? null : stop.id); }}>
              <span className="retk-kaart__label">{t(stop.shortName, locale)}</span>
              <span className="retk-kaart__when">
                {stop.from ? `${formatDateRange(stop.from, isoPlusDays(stop.from, stop.nights), locale, { year: false })} · ` : ''}
                {nightText(stop.nights, locale)}
              </span>
            </button>
            {baseStays(trip, stop.id).map((stay) => (
              <p key={stay.id} className="retk-kaart__stay"><StayName stay={stay} locale={locale} /></p>
            ))}
          </li>
        ))}
      </ol>
      {tripUrl ? (
        <a className="retk-maplink" href={tripUrl} target="_blank" rel="noopener">
          {t(copy.inGoogle, locale)}
          <ExternalLink className="retk-icon" aria-hidden="true" />
        </a>
      ) : null}
    </section>
  );
}

/** Today's steps not yet behind, each with its way there. */
function StepsLeft({ trip, day, locale }: { trip: Trip; day: DayCard; locale: Locale }) {
  const minutes = useMinutes();
  const items = useMemo(() => dayTimeline(trip, day), [trip, day]);
  // What Täna folds as behind is behind here too.
  const { marks, lastDone } = dayProgress(items, minutes);
  const left = items
    .map((item, i) => ({ item, mark: marks[i], behind: i <= lastDone }))
    .filter((entry): entry is { item: Extract<TimelineItem, { kind: 'event' }>; mark: (typeof marks)[number]; behind: false } =>
      entry.item.kind === 'event' && entry.item.event.kind !== 'optional' && !entry.behind && entry.mark !== 'past');
  if (left.length === 0) return null;
  const go = t(resourceKindLabel.navigate, locale);
  return (
    <section className="retk-kaart__left" aria-labelledby="retk-left">
      <h2 id="retk-left">{t(copy.left, locale)}</h2>
      <ol>
        {left.map(({ item, mark }) => {
          const way = stepWays(stepOwnResources(trip, item.event), item.event.place, go, locale)[0];
          const label = t(item.event.label, locale);
          return (
            <li key={item.event.id} className={mark ? `is-${mark}` : ''}>
              <span className="retk-kaart__time">{timeLabel(item.event, locale)}</span>
              <span className="retk-kaart__label">{label}</span>
              {way ? (
                <a className="retk-round" href={way.href} target="_blank" rel="noopener" aria-label={`${way.label}: ${label}`}>
                  <Navigation className="retk-icon" aria-hidden="true" />
                </a>
              ) : null}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
