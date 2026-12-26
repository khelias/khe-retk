import { describe, expect, it } from 'vitest';
import { CONSENT_BANNER_TAG } from '../src/lib/consent-head';
import { publicHeadProblems } from '../scripts/site-check';

describe('public head', () => {
  const head = (tags: string) => `<head>${tags}<script type="module" src="/trips/assets/index.js"></script></head>`;

  it('passes the consent banner from the origin root', () => {
    expect(publicHeadProblems(head(CONSENT_BANNER_TAG), '/trips/')).toEqual([]);
  });

  it('fails without the banner', () => {
    expect(publicHeadProblems(head(''), '/trips/')).toHaveLength(1);
  });

  it('lets only the exact banner tag through', () => {
    const otherToken = CONSENT_BANNER_TAG.replace(/data-analytics-token="[^"]*"/, 'data-analytics-token="x"');
    expect(publicHeadProblems(head(otherToken), '/trips/')).toHaveLength(2);
    expect(publicHeadProblems(head(`${CONSENT_BANNER_TAG}<link href="/assets/other.css">`), '/trips/')).toEqual([
      'asset outside /trips/: /assets/other.css',
    ]);
  });
});
