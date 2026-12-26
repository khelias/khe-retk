import { ExternalLink, MapPin, Navigation } from 'lucide-react';
import type { DayEvent, Trip } from '@/data/types';
import type { Locale, Text } from '@/lib/locale';
import { mealSlotLabel, resourceKindLabel, t } from '@/lib/i18n';
import { clockMinutes } from '@/lib/trip-helpers';
import { stepWays } from '@/lib/trip-map';
import { mealPlaces, resourceHref, startMinutes, stepNotes, stepOwnResources, timeLabel } from '@/lib/trip-resources';
import { Sheet } from './Sheet';

const copy = {
  go: { et: 'Juhata sinna', en: 'Take me there' },
} satisfies Record<string, Text>;

/** `45 min`, `1 h 30 min`: how long a step with an end lasts. */
function lengthText(event: DayEvent): string | undefined {
  const start = startMinutes(event);
  const end = event.end === undefined ? undefined : clockMinutes(event.end);
  if (start === undefined || end === undefined || end <= start) return undefined;
  const hours = Math.floor((end - start) / 60);
  const minutes = (end - start) % 60;
  return [hours > 0 ? `${String(hours)} h` : '', minutes > 0 ? `${String(minutes)} min` : ''].filter(Boolean).join(' ');
}

interface StepSheetProps {
  trip: Trip;
  event: DayEvent;
  locale: Locale;
  /** A sheet over the view on a phone, a panel beside the day on a computer. */
  modal: boolean;
  onClose: () => void;
}

/** One step, read-only (ADR-015 point 1): its time and length, title, detail,
 *  the place with the way there, its links and the rules bound to it. */
export function StepSheet({ trip, event, locale, modal, onClose }: StepSheetProps) {
  const resources = stepOwnResources(trip, event);
  const ways = stepWays(resources, event.place, t(copy.go, locale), locale);
  const links = resources.filter((resource) => resource.kind !== 'navigate');
  const notes = stepNotes(trip, event);
  // The meal the step carries, its picks linked: the row cannot, being a button.
  const meal = trip.meals?.find((card) => event.resourceIds?.includes(card.resourceId));
  const eateries = meal ? mealPlaces(trip, meal) : [];
  const length = lengthText(event);
  const when = [timeLabel(event, locale), length].filter(Boolean).join(' · ');

  return (
    <Sheet locale={locale} modal={modal} onClose={onClose} opener={`[data-step="${CSS.escape(event.id)}"]`} when={when} title={t(event.label, locale)}>
      {event.sub ? <p className="retk-sheet__detail">{t(event.sub, locale)}</p> : null}
      {event.place ? (
        <p className="retk-sheet__place">
          <MapPin className="retk-icon" aria-hidden="true" />
          {event.place.query}
        </p>
      ) : null}
      {meal && eateries.length > 0 ? (
        <p className="retk-sheet__meal">
          {t(mealSlotLabel[meal.slot], locale)}:{' '}
          {eateries.map((place, i) => (
            <span key={place.id}>
              {i > 0 ? ', ' : ''}
              <a href={resourceHref(place)} target="_blank" rel="noopener">{t(place.label, locale)}</a>
            </span>
          ))}
          {meal.note ? <> · {t(meal.note, locale)}</> : null}
        </p>
      ) : null}
      {notes.map((note) => (
        <div key={note.id} className="retk-sheet__note">
          <strong>{t(note.title, locale)}</strong>
          <p>{t(note.body, locale)}</p>
        </div>
      ))}
      <div className="retk-sheet__actions">
        {ways.map((way) => (
          <a key={way.key} className="retk-button retk-button--primary" href={way.href} target="_blank" rel="noopener">
            <Navigation className="retk-icon" aria-hidden="true" />
            {way.label}
          </a>
        ))}
        {links.map((resource) => (
          <a key={resource.id} className="retk-button" href={resourceHref(resource)} target="_blank" rel="noopener">
            {links.filter((other) => other.kind === resource.kind).length > 1
              ? t(resource.label, locale)
              : t(resourceKindLabel[resource.kind], locale)}
            <ExternalLink className="retk-icon" aria-hidden="true" />
          </a>
        ))}
      </div>
    </Sheet>
  );
}
