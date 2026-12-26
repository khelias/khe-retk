import { beforeAll, describe, expect, it } from 'vitest';
import { loadTrips } from '../src/data/trips';
import type { Trip } from '../src/data/types';
import { dayDistances, routeParts } from '../src/lib/trip-map';
import { dayProgress, type TimelineItem } from '../src/lib/trip-resources';

let norway: Trip;
/** The same road with a day that has no stretch of its own. */
let rested: Trip;
beforeAll(async () => {
  const { trips } = await loadTrips();
  norway = trips.find((trip) => trip.id === 'norra-2025')!;
  rested = { ...norway, routeDaySpans: Object.fromEntries(Object.entries(norway.routeDaySpans!).filter(([date]) => date !== '2025-07-10')) };
});

describe('kilometres per day', () => {
  it('sum the stored road to Norway’s 965 km', () => {
    const total = [...dayDistances(norway).values()].reduce((sum, km) => sum + km, 0);
    expect(Math.abs(total - 965)).toBeLessThanOrEqual(10);
  });

  it('give a day without a stretch of road none', () => {
    const distances = dayDistances(rested);
    const restDay = rested.itinerary!.find((day) => day.date === '2025-07-10')!;
    expect(distances.has(restDay.id)).toBe(false);
    const pass = rested.itinerary!.find((day) => day.date === '2025-07-07')!;
    expect(distances.get(pass.id)).toBeGreaterThan(150);
  });

  it('give a trip without a road none', () => {
    expect(dayDistances({ ...norway, routeCoordinates: undefined }).size).toBe(0);
  });
});

describe('today’s progress', () => {
  const step = (id: string, time: string, end?: string): TimelineItem => ({
    kind: 'event',
    event: { id, time, label: id, ...(end ? { end } : {}) },
  });
  const items = [step('a', '08:00'), step('b', '10:00', '12:00'), step('c', '11:00'), step('d', '14:00')];

  it('folds the rows behind up to the one running, which stays', () => {
    const { marks, lastDone } = dayProgress(items, 11 * 60 + 30);
    expect(marks).toEqual(['past', 'now', 'past', 'next']);
    expect(lastDone).toBe(0);
  });

  it('folds nothing before the day starts, everything once it is done', () => {
    expect(dayProgress(items, 7 * 60).lastDone).toBe(-1);
    expect(dayProgress(items, 23 * 60).lastDone).toBe(3);
  });
});

describe('the road split at today', () => {
  it('is all ahead before the trip and all behind after it', () => {
    const line = norway.routeCoordinates!;
    expect(routeParts(norway, '2025-06-01')).toEqual({ past: [], today: [], ahead: [line] });
    expect(routeParts(norway, '2025-08-01')).toEqual({ past: [line], today: [], ahead: [] });
  });

  it('meets at today’s stretch on a trip day', () => {
    const parts = routeParts(norway, '2025-07-07');
    const span = norway.routeDaySpans!['2025-07-07']!;
    expect(parts.today).toEqual([norway.routeCoordinates!.slice(span[0], span[1] + 1)]);
    expect(parts.past.flat().at(-1)).toEqual(parts.today.flat()[0]);
    expect(parts.ahead.flat()[0]).toEqual(parts.today.flat().at(-1));
  });

  it('leaves today empty on a day with no road of its own', () => {
    const parts = routeParts(rested, '2025-07-10');
    expect(parts.today).toEqual([]);
    expect(parts.past.flat().at(-1)).toEqual(parts.ahead.flat()[0]);
  });
});
