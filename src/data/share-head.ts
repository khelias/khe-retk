import type { StoredTrip } from '@/data/types';
// Relative, not `@/`: `vite.config.ts` imports this module, and the config
// bundler does not apply the app's alias.
import { APP_NAME } from '../lib/app-name.ts';
import { t } from '../lib/i18n.ts';
import { escapeMarkup } from '../lib/markup.ts';
import { DEMO_DESCRIPTION, DEMO_TITLE } from './demo-copy.ts';

/**
 * The static `<head>` of a share build. Link-preview scrapers read the HTML as
 * served and never run the app, so the title, summary and hero photo have to be
 * in the file itself. Estonian, because the page defaults to it and the HTML
 * can only carry one language.
 */
export function shareHead(
  trip: StoredTrip,
  imageUrl: string | undefined,
): { title: string; tags: string } {
  // Same shape as the runtime `document.title` in `App.tsx`.
  return staticHead(`${t(trip.title, 'et')} · ${APP_NAME}`, t(trip.summary, 'et'), imageUrl);
}

/** The demo's static `<head>`, with the picture khe-sites keeps for it. */
export function demoHead(): { title: string; tags: string } {
  return staticHead(DEMO_TITLE, DEMO_DESCRIPTION, 'https://khe.ee/share/trips.jpg');
}

function staticHead(
  rawTitle: string,
  rawDescription: string,
  imageUrl: string | undefined,
): { title: string; tags: string } {
  const title = escapeMarkup(rawTitle);
  const description = escapeMarkup(rawDescription);
  const meta = [
    `<meta name="description" content="${description}" />`,
    '<meta property="og:type" content="website" />',
    `<meta property="og:site_name" content="${APP_NAME}" />`,
    `<meta property="og:title" content="${title}" />`,
    `<meta property="og:description" content="${description}" />`,
    '<meta property="og:locale" content="et_EE" />',
  ];
  if (imageUrl !== undefined) {
    meta.push(
      `<meta property="og:image" content="${escapeMarkup(imageUrl)}" />`,
      '<meta name="twitter:card" content="summary_large_image" />',
    );
  }
  return { title, tags: meta.join('\n    ') };
}
