import { useSyncExternalStore } from 'react';
import { trekRead } from '@/data/trek-read';
import { buildMode } from '@/lib/build-mode';
import { dayTimeLabel, t } from '@/lib/i18n';
import type { Locale } from '@/lib/locale';
import { SAVED_ATTRIBUTE } from '@/lib/offline';
import { signInOffered } from '@/lib/sign-in';

function subscribe(listener: () => void): () => void {
  window.addEventListener('online', listener);
  window.addEventListener('offline', listener);
  return () => {
    window.removeEventListener('online', listener);
    window.removeEventListener('offline', listener);
  };
}
const isOnline = () => navigator.onLine;

/** Whether the worker answered this page from the saved copy. It does not change while the page lives. */
const answeredFromSaved = () => document.documentElement.hasAttribute(SAVED_ATTRIBUTE);

/**
 * One quiet line on the atlas home and Info when the trips on screen are the copy kept on this
 * device: the worker answered from it (the page, or TREK's trips alone), or the phone has no network now. The moment is TREK's last read,
 * or, for bundled trips alone, when they were last changed, since that copy is a whole build. The sign-in line says the same thing when Access turned the page
 * away, so that one is not repeated. Atlas only: the only build with a worker.
 */
export function OfflineLine({ locale }: { locale: Locale }) {
  const online = useSyncExternalStore(subscribe, isOnline, () => true);
  const read = trekRead();
  if (buildMode !== 'atlas' || signInOffered() || (online && !answeredFromSaved() && !read?.saved)) return null;
  const when = dayTimeLabel(new Date(read?.at ?? __SAVED_AT__), locale);
  return (
    <p className="offline-line" role="status">
      {t({ et: `Ühenduseta · reisid seisuga ${when}`, en: `Offline · trips as of ${when}` }, locale)}
    </p>
  );
}
