import { describe, expect, it } from 'vitest';
import { formatDateRange } from '../src/lib/i18n';
import { isoPlusDays, isTripOver, tripLastDay, tripPhase } from '../src/lib/trip-helpers';
import { tripsDocumentSchema } from '../src/data/schema';
import tripsDocument from './fixtures/atlas';
import { legacyTrip } from './fixtures/legacy-trip';

const source = tripsDocumentSchema.parse(tripsDocument);

function byId(id: string) {
  const trip = source.trips.find((candidate) => candidate.id === id);
  if (trip === undefined) throw new Error(`missing ${id}`);
  return trip;
}

describe('formatDateRange', () => {
  it('joins days of one month with an unspaced en dash', () => {
    expect(formatDateRange('2031-03-04', '2031-03-06', 'et')).toBe('4.–6. märts 2031');
    expect(formatDateRange('2031-03-04', '2031-03-06', 'en')).toBe('4–6 Mar 2031');
  });

  it('joins two months with a spaced en dash and one year', () => {
    expect(formatDateRange('2031-04-28', '2031-05-06', 'et')).toBe('28. apr – 6. mai 2031');
    expect(formatDateRange('2031-04-28', '2031-05-06', 'en')).toBe('28 Apr – 6 May 2031');
  });

  it('names both years when the span crosses one', () => {
    expect(formatDateRange('2026-12-28', '2027-01-02', 'et')).toBe('28. dets 2026 – 2. jaan 2027');
    expect(formatDateRange('2026-12-28', '2027-01-02', 'en')).toBe('28 Dec 2026 – 2 Jan 2027');
  });

  it('writes one day as one day', () => {
    expect(formatDateRange('2026-07-15', '2026-07-15', 'et')).toBe('15. juuli 2026');
    expect(formatDateRange('2026-07-15', '2026-07-15', 'en')).toBe('15 Jul 2026');
  });

  it('leaves the year out for a list', () => {
    expect(formatDateRange('2031-09-14', '2031-09-15', 'et', { year: false })).toBe('14.–15. sept');
    expect(formatDateRange('2031-09-14', '2031-09-15', 'en', { year: false })).toBe('14–15 Sep');
    expect(formatDateRange('2031-08-31', '2031-09-02', 'et', { year: false })).toBe('31. aug – 2. sept');
    expect(formatDateRange('2026-12-28', '2027-01-02', 'en', { year: false })).toBe('28 Dec – 2 Jan');
  });
});

describe('a trip against today', () => {
  it('ends on its last dated day, which may be a night after the last bed', () => {
    // Six nights from 5 December end on the 11th; the last is spent aboard and lands on the 12th.
    expect(tripLastDay({ ...byId('lapland-2026'), nights: 6 })).toBe('2026-12-12');
    expect(tripLastDay(byId('baltikum-2026'))).toBe('2026-05-17');
  });

  it('ends on start plus nights when its days carry no dates', () => {
    expect(legacyTrip.itinerary?.some((day) => day.date)).toBe(false);
    expect(tripLastDay(legacyTrip)).toBe('2026-02-14');
    expect(tripLastDay(byId('krakov-2019'))).toBe('2019-06-16');
  });

  it('is upcoming, under way, then past', () => {
    const lapland = byId('lapland-2026');
    expect(tripPhase(lapland, '2026-12-04')).toBe('upcoming');
    expect(tripPhase(lapland, '2026-12-05')).toBe('live');
    expect(tripPhase(lapland, '2026-12-12')).toBe('live');
    expect(tripPhase(lapland, '2026-12-13')).toBe('past');
    expect(isTripOver(lapland, '2026-12-12')).toBe(false);
    expect(isTripOver(lapland, '2026-12-13')).toBe(true);
  });
});

describe('the dates the data carries', () => {
  it('keeps the bases inside the trip, their nights adding up to its own', () => {
    for (const trip of source.trips) {
      const bases = (trip.route ?? []).flatMap((id) => trip.stops?.find((stop) => stop.id === id) ?? []);
      if (bases.length === 0) continue;
      const last = bases[bases.length - 1];
      expect(bases[0]?.from, `${trip.id} first base`).toBe(trip.startDate);
      expect(last && isoPlusDays(last.from, last.nights) <= tripLastDay(trip), `${trip.id} last base`).toBe(true);
      expect(bases.reduce((sum, base) => sum + base.nights, 0), `${trip.id} nights`).toBe(trip.nights);
    }
  });

  it('refuses bases that do not chain, a stay with a gap, and a day that does not exist', () => {
    const broken = (edit: (trip: (typeof source.trips)[number]) => void) => {
      const copy = structuredClone(tripsDocument) as unknown as typeof source;
      const trip = copy.trips.find((candidate) => candidate.id === 'norra-2025');
      if (!trip) throw new Error('missing norra-2025');
      edit(trip);
      return tripsDocumentSchema.safeParse(copy).success;
    };
    type Writable<T> = { -readonly [K in keyof T]: T[K] };
    expect(broken(() => undefined)).toBe(true);
    expect(broken((trip) => { (trip.stops?.[1] as Writable<{ from: string }>).from = '2025-07-08'; })).toBe(false);
    expect(
      broken((trip) => { (trip.stays?.[1] as Writable<{ days: string[] }>).days = ['2025-07-07', '2025-07-09']; }),
    ).toBe(false);
    expect(broken((trip) => { (trip as Writable<{ startDate: string }>).startDate = '2026-13-01'; })).toBe(false);
    expect(broken((trip) => { (trip.stays?.[1] as Writable<{ nights: number }>).nights = 3; })).toBe(false);
    expect(broken((trip) => { (trip.stops?.[0] as Writable<{ nights: number }>).nights = 1.5; })).toBe(false);
  });

});
