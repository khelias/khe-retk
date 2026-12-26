import type { Plugin } from 'vite';

/** The khe.ee consent banner, served by khe-sites at the origin root; the token is
 *  Cloudflare's public beacon token for khe.ee. */
export const CONSENT_BANNER_PATH = '/assets/analytics-consent.js';
export const CONSENT_BANNER_TAG =
  `<script async src="${CONSENT_BANNER_PATH}" data-analytics-token="58734ed4ae1e4b4e8a8f8f7d50ff74f2" data-analytics-privacy-url="/privacy?lang=et"></script>`;

/** Puts the banner at the end of `<head>` on the public share and demo builds; it loads
 *  unstamped from the khe.ee root (estate ADR-019 point 5), and the atlas carries none. */
export function consentHeadPlugin(): Plugin {
  return {
    name: 'khe-consent-head',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler: (html) => html.replace('</head>', () => `  ${CONSENT_BANNER_TAG}\n  </head>`),
    },
  };
}
