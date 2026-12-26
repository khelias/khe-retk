import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('the build mode', () => {
  // The demo is the atlas's trip page at its views' own addresses (ADR-018); only a look-back
  // share is one page.
  it('routes the demo through the trip page, as the atlas', () => {
    const app = readFileSync('src/App.tsx', 'utf8');
    expect(app).toContain(": buildMode === 'share' ? null : parseTripRoute(slug);");
    expect(app).toContain('trips.some((trip) => trip.id === parseTripRoute(slug)?.slug)');
  });
});
