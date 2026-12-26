import { describe, expect, it } from 'vitest';
import { withTripPhotos } from '../src/data/photos';
import type { Trip } from '../src/data/types';

const trip = {
  id: 't',
  itinerary: [
    { id: 'd1', date: '2025-07-05', title: 'One', events: [], stopId: 'a' },
    { id: 'd2', date: '2025-07-06', title: 'Two', events: [], stopId: 'a' },
    { id: 'd3', date: '2025-07-07', title: 'Three', events: [], stopId: 'b', photo: '/stock-day.jpg' },
  ],
  stops: [{ id: 'a' }, { id: 'b', photo: '/stock-b.jpg' }],
} as unknown as Trip;

describe("a trip's own photos", () => {
  it('stand where a stock photo would: the hero, a day’s first on its day, and a base’s own', () => {
    const shown = withTripPhotos(trip, { hero: '/hero.jpg', days: { '2025-07-06': ['/a.jpg', '/b.jpg'] }, stops: { a: '/place.jpg' }, credits: [] });
    expect(shown.heroImage).toBe('/hero.jpg');
    expect(shown.itinerary?.map((day) => day.photo)).toEqual([undefined, '/a.jpg', '/stock-day.jpg']);
    expect(shown.stops?.map((stop) => stop.photo)).toEqual(['/place.jpg', '/stock-b.jpg']);
  });

  it('keep the stock hero where none was picked', () => {
    const stock = { ...trip, heroImage: '/stock.jpg' };
    expect(withTripPhotos(stock, { days: {}, credits: [] }).heroImage).toBe('/stock.jpg');
  });

  it('leave a trip without photos as it is', () => {
    expect(withTripPhotos(trip, undefined)).toBe(trip);
  });
});
