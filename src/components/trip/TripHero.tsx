import type { Trip, TripPhase } from '@/data/types';
import type { Locale } from '@/lib/locale';
import { formatDateRange, monthYear, phaseLabel, t } from '@/lib/i18n';
import { tripLastDay } from '@/lib/trip-helpers';
import { ArrowLeft } from 'lucide-react';
import { HeroArt } from '@/components/HeroArt';
import { AtlasLink, type AtlasNav } from '@/components/AtlasLink';
import { PickedPhoto } from '@/retk/Cover';

interface TripHeroProps {
  trip: Trip;
  locale: Locale;
  /** Upcoming, under way or travelled, from the page's one clock. */
  phase: TripPhase;
  /** On a trip day the hero gives the first screen to today (ADR-005): on
   *  screen a lower photo, and no summary or facts, which are for reading
   *  ahead. */
  compact?: boolean;
  /** The way back to the atlas; a share build has none. */
  atlas?: AtlasNav;
}

/**
 * The way back to the atlas, the photograph, the status line, the title, one sentence, and one quiet row
 * of facts. The row replaces the chips-plus-stat-strip pair the page used to
 * carry: travellers, nights, countries and the flight spine are all static
 * metadata, and none of them is a control, so none of them should look like a
 * button.
 */
export function TripHero({ trip, locale, phase, compact = false, atlas }: TripHeroProps) {
  // A trip with a day plan knows its days; one without is a month on the map.
  const when = trip.itinerary
    ? formatDateRange(trip.startDate, tripLastDay(trip), locale)
    : monthYear(trip.startDate, locale);
  const meta: string[] = [];
  if (trip.travelers) meta.push(t(trip.travelers, locale));
  trip.stats?.forEach((stat) => { meta.push(`${stat.value} ${t(stat.label, locale)}`); });
  if (trip.transportChip) meta.push(t(trip.transportChip, locale));

  return (
    <header
      className={`trip-hero ${trip.heroImage ? 'trip-hero--photo' : 'trip-hero--art'} ${compact ? 'trip-hero--compact' : ''}`}
    >
      {trip.heroImage ? (
        <PickedPhoto className="trip-hero__media" src={trip.heroImage} alt="" />
      ) : trip.heroArt ? (
        <div className="trip-hero__art">
          <HeroArt kind={trip.heroArt} />
        </div>
      ) : null}
      <div className="trip-hero__scrim" aria-hidden="true" />
      <div className="trip-hero__content">
        {atlas ? (
          <AtlasLink nav={atlas} slug="" className="trip-hero__back">
            <ArrowLeft className="icon" aria-hidden="true" />
            {t({ et: 'Kõik reisid', en: 'All trips' }, locale)}
          </AtlasLink>
        ) : null}
        <p className="trip-hero__status">
          {t(phaseLabel[phase], locale)}
          <span aria-hidden="true">·</span>
          {when}
        </p>
        <h1>{t(trip.title, locale)}</h1>
        <p className="trip-hero__lede">{t(trip.summary, locale)}</p>
        {meta.length > 0 ? (
          <p className="trip-hero__meta">
            {meta.map((entry, i) => (
              <span key={i}>{entry}</span>
            ))}
          </p>
        ) : null}
      </div>
    </header>
  );
}
