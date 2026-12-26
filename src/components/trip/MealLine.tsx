import { ShoppingBasket, UtensilsCrossed } from 'lucide-react';
import type { MealCard, Trip } from '@/data/types';
import type { Locale } from '@/lib/locale';
import { mealSlotLabel, t } from '@/lib/i18n';
import { mealPlaces, resourceHref } from '@/lib/trip-resources';

/** A meal in one line: the pocket of the day, the pick, and what to eat
 *  instead on the same line, because it is one choice and not two outings. */
export function MealLine({ trip, meal, locale }: { trip: Trip; meal: MealCard; locale: Locale }) {
  const [pick, ...alternatives] = mealPlaces(trip, meal);
  if (!pick) return null;
  const Icon = meal.slot === 'supplies' ? ShoppingBasket : UtensilsCrossed;
  return (
    <span className="mealline">
      <Icon className="mealline__icon" aria-hidden="true" />
      <span className="mealline__slot">{t(mealSlotLabel[meal.slot], locale)}</span>
      <a className="lnk" href={resourceHref(pick)} target="_blank" rel="noopener">
        {t(pick.label, locale)}
      </a>
      {alternatives.map((alternative) => (
        <span className="mealline__alt" key={alternative.id}>
          {t({ et: 'või', en: 'or' }, locale)}{' '}
          <a className="lnk" href={resourceHref(alternative)} target="_blank" rel="noopener">
            {t(alternative.label, locale)}
          </a>
        </span>
      ))}
    </span>
  );
}
