import { describe, expect, it } from 'vitest';
import { nameSide, routeParts, tripLine } from '../src/lib/trip-map';
import { routeStops } from '../src/lib/trip-helpers';
import { demoTrip } from './fixtures/demo-trip';
import { islandTrip } from './fixtures/island-trip';

const rome = demoTrip('rooma-2027');

describe('a trip without a road', () => {
  it('is drawn from base to base', () => {
    expect(tripLine(rome)).toEqual({ coords: routeStops(rome).map((stop) => stop.coords), road: false });
  });

  it('keeps the whole line ahead, on a trip day and after the trip', () => {
    for (const today of ['2027-04-10', '2027-05-01']) {
      expect(routeParts(rome, today)).toEqual({ past: [], today: [], ahead: [tripLine(rome).coords] });
    }
  });
});

describe('the names beside the bases', () => {
  it('parts the names of two bases that share a spot, west to the left', () => {
    const bases = routeStops(islandTrip);
    expect(Object.fromEntries(bases.map((base) => [base.id, nameSide(base, bases)]))).toEqual({
      reykjavik: 'left',
      akureyri: 'right',
      selfoss: 'right',
    });
  });
});
