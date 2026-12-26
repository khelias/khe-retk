import { ArrowUpRight, Compass, Info, Landmark, Navigation, Ticket } from 'lucide-react';
import type { EventPlace, ResourceKind, TripResource } from '@/data/types';
import type { Locale } from '@/lib/locale';
import { costLabel, resourceKindLabel, t } from '@/lib/i18n';
import type { LucideIcon } from '@/lib/trip-helpers';
import { resourceHref } from '@/lib/trip-resources';
import { stepWays } from '@/lib/trip-map';

const kindIcon: Record<ResourceKind, LucideIcon> = {
  navigate: Compass,
  ticket: Ticket,
  official: Landmark,
  info: Info,
};

interface ResourceLinksProps {
  resources: readonly TripResource[];
  locale: Locale;
  /** Aria label for the list, since the rows carry no heading of their own. */
  label: string;
}

/**
 * The one way a practical link is rendered anywhere on the page: on a day, in
 * the bookings list, in the reference shelf. Each row states the verb (navigate
 * / ticket / official info), the place, and only then the extras that apply -
 * price, cost band, deadline, whether it was picked for the kids.
 */
export function ResourceLinks({ resources, locale, label }: ResourceLinksProps) {
  if (resources.length === 0) return null;
  return (
    <ul className="reslinks" aria-label={label}>
      {resources.map((resource) => {
        const Icon = kindIcon[resource.kind];
        return (
          <li className="reslink" key={resource.id}>
            <a href={resourceHref(resource)} target="_blank" rel="noopener">
              <Icon className="reslink__icon" aria-hidden="true" />
              <span className="reslink__kind">{t(resourceKindLabel[resource.kind], locale)}</span>
              <span className="reslink__label">{t(resource.label, locale)}</span>
              <ArrowUpRight className="reslink__arrow" aria-hidden="true" />
            </a>
            <span className="reslink__tags">
              {resource.price ? <b>{t(resource.price, locale)}</b> : null}
              {resource.cost ? <span>{t(costLabel[resource.cost], locale)}</span> : null}
              {resource.kids ? (
                <span className="reslink__kids">{t({ et: 'Lastele', en: 'For the kids' }, locale)}</span>
              ) : null}
            </span>
            {resource.detail ? <p className="reslink__detail">{t(resource.detail, locale)}</p> : null}
            {resource.deadline ? (
              <p className="reslink__deadline">{t(resource.deadline, locale)}</p>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

interface StepLinksProps {
  resources: readonly TripResource[];
  /** Where the step happens. Its navigate link is built from this, the query
   *  the day map and its Google Maps route use, so a step never carries a
   *  second, differently worded search for the same spot. */
  place?: EventPlace;
  locale: Locale;
  planning: boolean;
}

/**
 * The same registry entry, rendered on the step of the day that carries it.
 *
 * Only the verb and, where it helps at the gate, the price. Not the label:
 * the step above already names the place, and repeating it under itself is what
 * made the day read as two overlapping lists. The one exception is two links of
 * the same kind on one step, which are named, since two identical verbs side by
 * side say nothing. Deadlines and cost bands stay in
 * the practical hub, where you are deciding and buying rather than walking.
 *
 * The way there is the step's one control, outlined, with its icon and the
 * word; everything else is a quiet text link. On today's next step that
 * control is the day's one filled button (ADR-005).
 *
 * In recap the tickets and the navigation go - both are pure planning and go
 * stale - while the official pages stay, because those are where the thing is.
 */
export function StepLinks({ resources, place, locale, planning }: StepLinksProps) {
  // The ways there: the step's place, or else what it names as one (a step
  // on foot or by rideshare carries a map search). Planning only. Two ways on
  // one step are named, like any two links of a kind.
  const ways = planning ? stepWays(resources, place, t(resourceKindLabel.navigate, locale), locale) : [];
  const others = resources.filter((resource) =>
    planning ? resource.kind !== 'navigate' : resource.kind === 'official' || resource.kind === 'info',
  );
  if (ways.length === 0 && others.length === 0) return null;
  return (
    <span className="steplinks">
      {ways.map((way) => (
        <a className="steplink steplink--go" key={way.key} href={way.href} target="_blank" rel="noopener">
          <Navigation className="steplink__icon" aria-hidden="true" />
          {way.label}
        </a>
      ))}
      {others.map((resource) => {
        const Icon = kindIcon[resource.kind];
        // Two of the same verb side by side say nothing; name them instead.
        const twice = others.filter((other) => other.kind === resource.kind).length > 1;
        return (
          <a className="steplink" key={resource.id} href={resourceHref(resource)} target="_blank" rel="noopener">
            <Icon className="steplink__icon" aria-hidden="true" />
            {twice ? t(resource.label, locale) : t(resourceKindLabel[resource.kind], locale)}
            {resource.price ? <b>{t(resource.price, locale)}</b> : null}
          </a>
        );
      })}
    </span>
  );
}
