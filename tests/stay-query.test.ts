import { describe, expect, it } from 'vitest';
import type { StayCard } from '@/data/types';
import { stayQuery } from '@/lib/trip-map';

const stay = (more: Partial<StayCard>): StayCard => ({ id: 'bed', name: 'Hotel', meta: 'Town', kv: [], ...more });

describe('what Google Maps finds a stay by', () => {
  it('is its own words, else its point, else nothing', () => {
    expect(stayQuery(stay({ mapQuery: 'Hotel, Town', coords: [43.51, 16.44] }))).toBe('Hotel, Town');
    expect(stayQuery(stay({ coords: [43.51, 16.44] }))).toBe('43.51,16.44');
    expect(stayQuery(stay({}))).toBeUndefined();
  });
});
