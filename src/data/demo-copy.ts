/**
 * The public demo's copy and its frozen clock (ADR-018). No `@/` imports,
 * because `vite.config.ts` reads it too.
 */
import { APP_NAME } from '../lib/app-name.ts';

/** The demo's today, a wall-clock date in every time zone: mid-Lapland, so Täna is alive. */
export const DEMO_TODAY = '2026-12-09';

/** The demo's minute of that day, 11:40. */
export const DEMO_MINUTE = 11 * 60 + 40;

export const DEMO_TITLE = `${APP_NAME} · KHE`;

/** Under the app's name in the header (estate ADR-035 point 11): whose trips these are. */
export const DEMO_NOTE = { et: 'Väljamõeldud pere', en: 'Made-up family' };

/** Said to an English reader only: the invented trips are written in Estonian (ADR-018). */
export const DEMO_LANGUAGE_NOTE = 'The trips are in Estonian.';

/** The frozen date, at the end of the shelf. */
export const DEMO_DATE_LINE = {
  et: 'Demos on täna 9. detsember 2026.',
  en: 'In this demo, today is 9 December 2026.',
};

/** The static head is Estonian, as the share head is. */
export const DEMO_DESCRIPTION = `${DEMO_NOTE.et}, päris kohad. ${DEMO_DATE_LINE.et}`;

/** This app's own code, linked by the demo's header and the end of its shelf (estate ADR-035 point 6). */
export const DEMO_CODE_HREF = 'https://github.com/khelias/khe-retk';

/** Where the menu's family link leads (khe-ui ADR-006). The atlas reads `?lang`, so it opens in the demo's language. */
export const demoLinkHref = (locale: 'et' | 'en') => `https://trips.khe.ee/?lang=${locale}`;
