import { Suspense, lazy } from 'react';
import type { Stop, Trip } from '@/data/types';
import type { Locale, Text } from '@/lib/locale';
import { formatDateRange, nightText, t } from '@/lib/i18n';
import { isoPlusDays } from '@/lib/trip-helpers';
import { tripLine } from '@/lib/trip-map';

// MapLibre is heavy and only some trips have a map; load it on demand so the
// pages without one never pay for it.
const MapSection = lazy(() =>
  import('@/components/sections/MapSection').then((m) => ({ default: m.MapSection })),
);

interface RouteOverviewProps {
  trip: Trip;
  bases: readonly Stop[];
  locale: Locale;
  isDark: boolean;
  activeStopId: string | null;
  onSelect: (stopId: string) => void;
  mapDate?: string | null;
  onSelectDate?: (date: string | null) => void;
}

/**
 * The route, directly under the hero before and after the trip, and after the
 * days on a trip day (ADR-005): where the fortnight actually goes. The bases are a numbered register beside the map
 * rather than a field of pills - they are a sequence, and a sequence reads as a
 * list.
 */
export function RouteOverview({
  trip,
  bases,
  locale,
  isDark,
  activeStopId,
  onSelect,
  mapDate = null,
  onSelectDate,
}: RouteOverviewProps) {
  const hasMap = tripLine(trip).coords.length > 0;
  if (!hasMap && bases.length === 0) return null;

  return (
    <section className="section route" id="route" aria-labelledby="route-heading">
      <h2 className="section__title" id="route-heading">
        {t({ et: 'Marsruut', en: 'Route' }, locale)}
      </h2>
      <div className="route__grid">
        {hasMap ? (
          <Suspense fallback={<div className="mapcard" style={{ minHeight: '384px' }} />}>
            <MapSection
              trip={trip}
              locale={locale}
              isDark={isDark}
              activeStopId={activeStopId}
              selectedDate={mapDate}
              onSelectDate={onSelectDate}
            />
          </Suspense>
        ) : null}
        {bases.length > 0 ? (
          <ol className="bases">
            {bases.map((base, i) => (
              <li key={base.id} className={`base ${activeStopId === base.id ? 'is-active' : ''}`}>
                <button
                  type="button"
                  className="base__pick"
                  onClick={() => { onSelect(base.id); }}
                  aria-pressed={activeStopId === base.id}
                >
                  <span className="base__num">{String(i + 1).padStart(2, '0')}</span>
                  <span className="base__body">
                    <span className="base__name">{t(base.shortName, locale)}</span>
                    <span className="base__dates">
                      {formatDateRange(base.from, isoPlusDays(base.from, base.nights), locale, { year: false })} ·{' '}
                      {nightText(base.nights, locale)}
                      {/* The one weather fact no day shows: the days carry the
                          base's averages and forecast link (ADR-005). */}
                      {base.weather?.elevation !== undefined && base.weather.elevation >= 1000
                        ? ` · ${String(base.weather.elevation)} m`
                        : ''}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ol>
        ) : null}
      </div>
      {bases.length > 0 ? <RouteCaveat bases={bases} locale={locale} /> : null}
    </section>
  );
}

/** Says where the numbers came from. A trip still ahead shows an average of
 *  past years; a trip already travelled shows what actually fell. */
function RouteCaveat({ bases, locale }: { bases: readonly Stop[]; locale: Locale }) {
  const measured = bases.flatMap((base) => base.weather ?? []);
  const normal = measured.find((weather) => weather.basis === 'normal');
  if (measured.length === 0) return null;
  const text: Text = normal
    ? {
        et: `Päevade temperatuurid on ${normal.years ?? 'varasemate aastate'} mõõdetud keskmised samadel kuupäevadel, mitte prognoos.`,
        en: `The days' temperatures are measured averages for the same dates across ${normal.years ?? 'past years'}, not a forecast.`,
      }
    : {
        et: 'Päevade temperatuurid on nendel kuupäevadel tegelikult mõõdetud ilm.',
        en: 'The days’ temperatures are what was actually measured on those dates.',
      };
  return <p className="route__caveat">{t(text, locale)}</p>;
}
