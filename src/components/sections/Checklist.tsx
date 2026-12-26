import { useState } from 'react';
import type { CheckItem } from '@/data/types';
import type { Locale } from '@/lib/locale';
import { loadChecked, pageStore, saveChecked } from '@/lib/check-storage';
import { t } from '@/lib/i18n';

interface ChecklistProps {
  tripId: string;
  items: readonly CheckItem[];
  locale: Locale;
}

/** Packing / reminder list whose ticks persist per trip in localStorage. The
 *  caller owns the heading; this renders only the list, so it can sit inside a
 *  section of the practical hub without introducing a second heading level. */
export function Checklist({ tripId, items, locale }: ChecklistProps) {
  const [checked, setChecked] = useState<Set<string>>(() => loadChecked(pageStore(), tripId, items));
  const [activeTripId, setActiveTripId] = useState<string>(tripId);

  // Reload persisted ticks when the trip changes (render-time, no effect).
  if (activeTripId !== tripId) {
    setActiveTripId(tripId);
    setChecked(loadChecked(pageStore(), tripId, items));
  }

  function toggle(id: string) {
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      saveChecked(pageStore(), tripId, next);
      return next;
    });
  }

  return (
    <ul className="checks" aria-label={t({ et: 'Meelespea', en: 'Checklist' }, locale)}>
      {items.map((item) => {
        const isChecked = checked.has(item.id);
        return (
          <li key={item.id}>
            <button
              type="button"
              role="checkbox"
              aria-checked={isChecked}
              className={`check-item ${isChecked ? 'is-checked' : ''}`}
              onClick={() => { toggle(item.id); }}
            >
              <span className={`box ${isChecked ? 'is-checked' : ''}`} aria-hidden="true" />
              <span className="check-text">
                {item.strong ? <b>{t(item.strong, locale)} </b> : null}
                {t(item.text, locale)}
                {item.note ? <span className="muted"> ({t(item.note, locale)})</span> : null}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
