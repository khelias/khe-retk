import { describe, expect, it } from 'vitest';
import { publicHeadProblems } from '../scripts/site-check';

describe('public head', () => {
  const head = (tags: string) => `<head>${tags}<script type="module" src="/trips/assets/index.js"></script></head>`;

  it('passes with its own assets alone', () => {
    expect(publicHeadProblems(head(''), '/trips/')).toEqual([]);
  });

  it('fails on a statistics script and on an asset from elsewhere', () => {
    expect(publicHeadProblems(head('<script src="https://static.cloudflareinsights.com/beacon.min.js"></script>'), '/trips/')).toEqual([
      'a statistics script in the page',
    ]);
    expect(publicHeadProblems(head('<link href="/assets/other.css">'), '/trips/')).toEqual([
      'asset outside /trips/: /assets/other.css',
    ]);
  });
});
