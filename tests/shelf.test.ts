import { describe, expect, it } from 'vitest';
import { buildShelf, daysUntil, tripDayOf, tripKm, yearCounts } from '../src/retk/shelf-groups';
import { loadTrips } from '../src/data/trips';
import type { Trip } from '../src/data/types';

const trip = (id: string, startDate: string, nights = 3): Trip => ({
  id,
  status: 'archived',
  coords: [59.3, 18.1],
  title: id,
  shortTitle: id,
  season: 'Summer',
  startDate,
  nights,
  summary: 'A trip.',
});

const ids = (trips: readonly Trip[]) => trips.map((row) => row.id);

describe('the atlas shelf', () => {
  it('puts the trip under way and the next trip on top, and a later one in its year', () => {
    const shelf = buildShelf(
      [trip('far', '2027-04-01'), trip('now', '2026-11-15', 20), trip('near', '2026-12-10'), trip('back', '2026-07-01')],
      '2026-11-28',
    );
    expect(shelf.top.map((row) => row.id)).toEqual(['now', 'near']);
    expect(shelf.open.map((year) => year.year)).toEqual(['2027', '2026']);
    expect(ids(shelf.open[1]!.trips)).toEqual(['back']);
  });

  it('opens the three latest years, folds the fourth alone and the rest as one range', () => {
    const shelf = buildShelf(
      ['2026-06-01', '2026-04-01', '2025-08-01', '2024-02-01', '2023-08-01', '2022-06-01', '2019-08-01', '2015-06-01'].map((date) =>
        trip(date, date),
      ),
      '2026-12-09',
    );
    expect(shelf.open.map((year) => year.year)).toEqual(['2026', '2025', '2024']);
    // The year's latest trip leads it.
    expect(ids(shelf.open[0]!.trips)).toEqual(['2026-06-01', '2026-04-01']);
    expect(shelf.folded.map((fold) => fold.label)).toEqual(['2023', '2015–2022']);
    expect(shelf.folded[1]!.years.map((year) => year.year)).toEqual(['2022', '2019', '2015']);
  });

  it('folds nothing with three years or fewer, and a single older year is not a range', () => {
    expect(buildShelf([trip('a', '2025-01-01'), trip('b', '2024-01-01')], '2026-12-09').folded).toEqual([]);
    const four = buildShelf(['2026', '2025', '2024', '2023', '2021'].map((year) => trip(year, `${year}-05-01`)), '2026-12-09');
    expect(four.folded.map((fold) => fold.label)).toEqual(['2023', '2021']);
  });

  it('counts the trips and nights of a year and of several', () => {
    const atlas = buildShelf([trip('a', '2024-01-01', 4), trip('b', '2024-06-01', 3), trip('c', '2023-05-01', 2)], '2026-12-09');
    expect(yearCounts([atlas.open[0]!])).toEqual({ trips: 2, nights: 7 });
    expect(yearCounts(atlas.open)).toEqual({ trips: 3, nights: 9 });
  });

  it('counts the days to a trip on the calendar, and the day of one under way', () => {
    expect(daysUntil('2027-04-01', '2026-11-28')).toBe(124);
    expect(daysUntil('2026-12-10', '2026-12-09')).toBe(1);
    const plain = trip('plain', '2026-10-20', 14);
    expect(tripDayOf(plain, '2026-10-24')).toEqual({ day: 5, of: 15 });
  });

  it('gives the road km only to a trip with a routed road', async () => {
    const { trips } = await loadTrips();
    const lapland = trips.find((row) => row.id === 'lapland-2026')!;
    expect(tripKm(lapland)).toBeGreaterThan(300);
    expect(tripKm(trips.find((row) => row.id === 'krakov-2019')!)).toBeUndefined();
    // Under way, the day comes from the itinerary: day 5 of 8 on the way to Levi.
    expect(tripDayOf(lapland, '2026-12-09')).toEqual({ day: 5, of: lapland.itinerary!.length });
  });
});
