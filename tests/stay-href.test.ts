import { describe, expect, it } from 'vitest';
import { stayHref } from '../src/lib/trip-resources';
import type { StayCard } from '../src/data/types';
import { islandTrip } from './fixtures/island-trip';

const party = { adults: 2, childAges: [3, 7] };
const stay = (url: string | undefined, days?: string[]) => ({ id: 's', name: { et: 'x', en: 'x' }, meta: { et: '', en: '' }, url, days }) as unknown as StayCard;

describe('stayHref', () => {
  it('puts the nights and the party on a Booking link', () => {
    const href = new URL(stayHref(party, stay('https://www.booking.com/hotel/is/x.html?checkin=2020-01-01', ['2031-06-05', '2031-06-06']))!);
    expect(href.searchParams.get('checkin')).toBe('2031-06-05');
    expect(href.searchParams.get('checkout')).toBe('2031-06-07');
    expect(href.searchParams.get('group_adults')).toBe('2');
    expect(href.searchParams.get('group_children')).toBe('2');
    expect(href.searchParams.getAll('age')).toEqual(['3', '7']);
  });
  it('puts them on an Airbnb link', () => {
    const href = new URL(stayHref(party, stay('https://www.airbnb.com/rooms/1', ['2031-06-05']))!);
    expect(href.searchParams.get('check_in')).toBe('2031-06-05');
    expect(href.searchParams.get('check_out')).toBe('2031-06-06');
    expect(href.searchParams.get('adults')).toBe('2');
    expect(href.searchParams.get('children')).toBe('2');
  });
  it('leaves another host and a stay without nights alone', () => {
    expect(stayHref(party, stay('https://example.com/a?b=1', ['2031-06-05']))).toBe('https://example.com/a?b=1');
    expect(stayHref(party, stay('https://www.booking.com/x.html'))).toBe('https://www.booking.com/x.html');
    expect(stayHref(party, stay(undefined, ['2031-06-05']))).toBeUndefined();
  });
});

describe('a loaded stay', () => {
  it('carries its link on its nights and for its trip party', () => {
    const stay = islandTrip.stays?.find((s) => s.id === 'a3');
    expect(stay?.href).toBe(stayHref({ adults: 2, childAges: [3, 7] }, stay!));
    expect(stay?.href).toContain('check_in=2031-06-04');
  });
});
