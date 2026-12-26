import { useEffect, useState, useSyncExternalStore } from 'react';

/** A media query as an external store, its list made once. */
function mediaStore(query: string) {
  let list: MediaQueryList | undefined;
  const get = () => (list ??= window.matchMedia(query));
  return {
    subscribe: (listener: () => void) => {
      get().addEventListener('change', listener);
      return () => { get().removeEventListener('change', listener); };
    },
    matches: () => get().matches,
  };
}

/** From this width the trip page is the computer layout: Kava and Info. */
const wide = mediaStore('(min-width: 1024px)');

/** Whether the trip page lays out for a computer (ADR-015 point 1). */
export function useWide(): boolean {
  return useSyncExternalStore(wide.subscribe, wide.matches, () => false);
}

/** A browser's print dialog fires `beforeprint`; print emulation (Playwright,
 *  the capture script) only flips the media query. Either one prints. */
const print = (() => {
  const query = mediaStore('print');
  let dialog = false;
  return {
    subscribe: (listener: () => void) => {
      const before = () => { dialog = true; listener(); };
      const after = () => { dialog = false; listener(); };
      window.addEventListener('beforeprint', before);
      window.addEventListener('afterprint', after);
      const unsubscribe = query.subscribe(listener);
      return () => {
        window.removeEventListener('beforeprint', before);
        window.removeEventListener('afterprint', after);
        unsubscribe();
      };
    },
    printing: () => dialog || query.matches(),
  };
})();

/** Whether the page is being printed, so the print plan renders then. */
export function usePrinting(): boolean {
  return useSyncExternalStore(print.subscribe, print.printing, () => false);
}

/** True once the page has loaded and gone quiet, for work that can wait;
 *  never while `enabled` is false. */
export function useIdle(enabled: boolean): boolean {
  const [idle, setIdle] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(() => { setIdle(true); }, { timeout: 3000 });
      return () => { window.cancelIdleCallback(id); };
    }
    const id = window.setTimeout(() => { setIdle(true); }, 1000);
    return () => { window.clearTimeout(id); };
  }, [enabled]);
  return enabled && idle;
}
