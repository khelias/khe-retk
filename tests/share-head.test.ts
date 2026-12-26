import { describe, expect, it } from 'vitest';
import { demoHead, shareHead } from '../src/data/share-head';
import type { StoredTrip } from '../src/data/types';

const trip: StoredTrip = {
  id: 'fixture',
  status: 'archived',
  coords: [0, 0],
  title: { et: 'Taani reis', en: 'Denmark trip' },
  shortTitle: 'Taani',
  season: 'Test',
  startDate: '2025-01-01',
  nights: 2,
  summary: { et: 'Praam & "Hans" maailm', en: 'Ferry & "Hans" world' },
};

describe('shareHead', () => {
  it('uses the Estonian title in the runtime title format', () => {
    expect(shareHead(trip, undefined).title).toBe('Taani reis · retk');
  });

  it('escapes quotes and ampersands in attribute values', () => {
    const { tags } = shareHead(trip, undefined);
    expect(tags).toContain(
      '<meta name="description" content="Praam &amp; &quot;Hans&quot; maailm" />',
    );
    expect(tags).not.toContain('"Hans"');
    expect(tags).not.toContain('Ferry');
  });

  it('accepts a plain-string Text', () => {
    const plain = { ...trip, title: 'Lisbon <2025>', summary: 'Same in both' };
    const { title, tags } = shareHead(plain, undefined);
    expect(title).toBe('Lisbon &lt;2025&gt; · retk');
    expect(tags).toContain('content="Same in both"');
  });

  it('carries no image tags without an image URL', () => {
    const { tags } = shareHead(trip, undefined);
    expect(tags).not.toContain('og:image');
    expect(tags).not.toContain('twitter:card');
    expect(tags).toContain('<meta property="og:locale" content="et_EE" />');
  });

  it('adds og:image and a large card when an image URL is given', () => {
    const { tags } = shareHead(trip, 'https://example.invalid/r/x/assets/hero-abc.jpg');
    expect(tags).toContain(
      '<meta property="og:image" content="https://example.invalid/r/x/assets/hero-abc.jpg" />',
    );
    expect(tags).toContain('<meta name="twitter:card" content="summary_large_image" />');
  });
});

describe('demoHead', () => {
  it('has its own title and an absolute picture', () => {
    const { title, tags } = demoHead();
    expect(title).toBe('retk · KHE');
    expect(tags).toContain('<meta property="og:image" content="https://khe.ee/share/trips.jpg" />');
  });
});
