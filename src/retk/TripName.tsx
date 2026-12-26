import type { Trip } from '@/data/types';
import { t } from '@/lib/i18n';
import type { Locale } from '@/lib/locale';
import { tripPlaces } from '@/lib/trip-helpers';

/** A trip's name as a heading or a cover draws it: the country large and the
 *  places on a line under it, or a known place alone. Read aloud and copied it
 *  is the title itself, `Horvaatia: Split`. */
export function TripName({ trip, locale }: { trip: Trip; locale: Locale }) {
  const places = tripPlaces(trip, locale);
  if (places === undefined) return <>{t(trip.title, locale)}</>;
  return (
    <>
      {t(trip.shortTitle, locale)}
      <span className="retk-places__colon">:</span>
      <span className="retk-places">{places}</span>
    </>
  );
}
