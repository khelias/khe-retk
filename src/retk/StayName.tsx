import { useContext } from 'react';
import type { StayCard } from '@/data/types';
import { t } from '@/lib/i18n';
import type { Locale } from '@/lib/locale';
import { OpenStay } from './open-stay';

/** A stay by name, on a day's night line and at its base: it opens the stay's
 *  sheet, or where none opens its own page. */
export function StayName({ stay, locale }: { stay: StayCard; locale: Locale }) {
  const open = useContext(OpenStay);
  const name = t(stay.name, locale);
  if (open) return <button type="button" className="retk-chip__link" data-stay={stay.id} onClick={() => { open(stay); }}>{name}</button>;
  return stay.href ? <a href={stay.href} target="_blank" rel="noopener">{name}</a> : <>{name}</>;
}
