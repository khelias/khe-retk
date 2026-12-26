import { describe, expect, it } from 'vitest';
import { auditContent, contentStatusSchema, MIN_TRACE_POINTS, tripFindings, type ContentStatus, type Rule } from '../scripts/content-bar';
import type { DayCard, DayEvent, StayCard, StoredTrip, StoredTripsDocument } from '../src/data/types';

/**
 * The bar a restored past trip clears before it joins `done`: every rule
 * against a trip that meets it and one that breaks it, since a rule that never
 * fails is a rule that checks nothing.
 */

const DATES = ['2031-05-01', '2031-05-02', '2031-05-03'];
const TRACE = Array.from({ length: MIN_TRACE_POINTS }, (_, i) => [24 + i / 100, 59] as const);
const HOTEL: StayCard = {
  id: 'hotel',
  name: { et: 'Hotell', en: 'Hotel' },
  meta: '',
  kv: [],
  coords: [24.7, 59.4],
  days: DATES.slice(0, 2),
};

function step(id: string, extra: Partial<DayEvent> = {}): DayEvent {
  return { id, time: '10:00', label: { et: 'Muuseum', en: 'Museum' }, ...extra };
}

function primary(id: string, extra: Partial<DayEvent> = {}): DayEvent {
  return step(id, { kind: 'primary', place: { query: 'Museum', coords: [24.7, 59.4] }, ...extra });
}

function day(date: string, events: DayEvent[]): DayCard {
  return { id: `d-${date}`, date, title: { et: 'Päev', en: 'Day' }, events };
}

/** Two nights, three days, everything the bar asks for. */
function restored(): StoredTrip {
  return {
    id: 'restored',
    status: 'archived',
    coords: [24.7, 59.4],
    title: 'Restored',
    shortTitle: 'Restored',
    season: 'Spring',
    startDate: '2031-05-01',
    nights: 2,
    summary: 'A record',
    itinerary: DATES.map((date, i) => day(date, [primary(`p${i}`), step(`s${i}`, { time: '' })])),
    stays: [HOTEL],
    budget: [{ label: 'Total', amount: '1200 EUR', total: true }],
    routeCoordinates: TRACE,
  };
}

const placeholder = (): StoredTrip => ({ ...restored(), routeCoordinates: TRACE.slice(0, 2) });

function rules(trip: StoredTrip): Rule[] {
  return tripFindings(trip).map((finding) => finding.rule);
}

function withDay(trip: StoredTrip, index: number, change: (card: DayCard) => DayCard): StoredTrip {
  return { ...trip, itinerary: (trip.itinerary ?? []).map((card, i) => (i === index ? change(card) : card)) };
}

describe('the content bar', () => {
  it('passes a trip that meets every rule', () => {
    expect(rules(restored())).toEqual([]);
  });

  it('days: every date of the trip has a day', () => {
    expect(rules({ ...restored(), itinerary: restored().itinerary?.slice(0, 2) })).toEqual(['days']);
  });

  it('days: a date has one day, not two', () => {
    const twice = { ...restored(), itinerary: [...(restored().itinerary ?? []), day('2031-05-02', [primary('again')])] };
    expect(rules(twice)).toEqual(['days']);
  });

  it('days: a night on the way home makes the trip a day longer', () => {
    const home = day('2031-05-04', [primary('p3')]);
    const trip = { ...restored(), itinerary: [...(restored().itinerary ?? []), home] };
    expect(rules(trip)).toEqual(['night']);
  });

  it('date: a day carries a date, not before the trip', () => {
    const legacy = withDay(restored(), 2, (card) => ({ ...card, date: undefined, dnum: '3', mon: 'mai' }));
    expect(rules(legacy)).toEqual(['days', 'date']);
    const early = { ...restored(), itinerary: [day('2031-04-30', [primary('px')]), ...(restored().itinerary ?? [])] };
    expect(rules(early)).toEqual(['date']);
  });

  it('primary: a day has exactly one primary step', () => {
    expect(rules(withDay(restored(), 0, (card) => ({ ...card, events: [step('only')] })))).toEqual(['primary']);
    expect(rules(withDay(restored(), 0, (card) => ({ ...card, events: [primary('a'), primary('b')] })))).toEqual(['primary']);
  });

  it('primary-place: the primary step is on the map', () => {
    const trip = withDay(restored(), 1, (card) => ({ ...card, events: [primary('p1', { place: undefined })] }));
    expect(rules(trip)).toEqual(['primary-place']);
  });

  it('time: a time is a clock time, never an estimate or a part of the day', () => {
    const times = ['~11:00', 'õhtul', { et: 'õhtul', en: 'evening' }, '9:00', { et: '10:00', en: '' }, { et: '10:00', en: '11:00' }];
    for (const time of times) {
      const trip = withDay(restored(), 0, (card) => ({ ...card, events: [primary('p0', { time })] }));
      expect(rules(trip), JSON.stringify(time)).toEqual(['time']);
    }
    const ranged = withDay(restored(), 0, (card) => ({ ...card, events: [primary('p0', { time: '09:00', end: '12:00' })] }));
    expect(rules(ranged)).toEqual([]);
    const night = withDay(restored(), 0, (card) => ({
      ...card,
      events: [primary('p0'), step('n0', { night: true, time: undefined })],
    }));
    expect(rules(night)).toEqual([]);
    // A step may have no time at all, and the night word is no longer a time.
    const untimed = withDay(restored(), 0, (card) => ({ ...card, events: [primary('p0', { time: undefined })] }));
    expect(rules(untimed)).toEqual([]);
    const word = withDay(restored(), 0, (card) => ({
      ...card,
      events: [primary('p0'), step('n0', { night: true, time: { et: 'öö', en: 'night' } })],
    }));
    expect(rules(word)).toEqual(['time']);
  });

  it('amount: no sum is an estimate', () => {
    expect(rules({ ...restored(), budget: [{ label: 'Total', amount: '~1200 EUR' }] })).toEqual(['amount']);
    const money = [{ id: 'm', label: 'Hotel', amount: '~300 EUR', status: 'paid' as const }];
    expect(rules({ ...restored(), money })).toEqual(['amount']);
    expect(rules({ ...restored(), budgetNote: '~1500 EUR kokku' })).toEqual(['amount']);
    expect(rules({ ...restored(), stays: [{ ...HOTEL, price: '~222 EUR' }] })).toEqual(['amount']);
    const resources = [{ id: 'r', kind: 'ticket' as const, label: 'Zoo', price: '~40 EUR' }];
    expect(rules({ ...restored(), resources })).toEqual(['amount']);
    expect(rules({ ...restored(), budget: undefined })).toEqual([]);
  });

  it('night: every night has a named bed with coordinates, or is spent aboard', () => {
    expect(rules({ ...restored(), stays: [{ ...HOTEL, coords: undefined }] })).toEqual(['night', 'night']);
    expect(rules({ ...restored(), stays: [{ ...HOTEL, name: { et: 'Hotell', en: ' ' } }] })).toEqual(['night', 'night']);
    const oneNight = { ...restored(), stays: [{ ...HOTEL, days: DATES.slice(0, 1) }] };
    expect(rules(oneNight)).toEqual(['night']);
    const ferry = withDay(oneNight, 1, (card) => ({ ...card, events: [...card.events, step('ferry', { night: true, time: undefined })] }));
    expect(rules(ferry)).toEqual([]);
  });

  it('road: a registered road or a real trace', () => {
    expect(rules(placeholder())).toEqual(['road']);
    expect(rules({ ...placeholder(), routeKey: 'restored' })).toEqual([]);
    expect(rules({ ...placeholder(), routeKey: '' })).toEqual(['road']);
  });
});

describe('the audit', () => {
  const document = (trip: StoredTrip): StoredTripsDocument => ({ schemaVersion: 22, trips: [trip] });

  it('checks only the trips marked done', () => {
    const open: ContentStatus = { scope: ['restored'], done: [], exempt: [] };
    expect(auditContent(document(placeholder()), open)).toEqual({ problems: [], progress: '0/1 done' });
    expect(auditContent(document(placeholder()), { ...open, done: ['restored'] }).problems).toHaveLength(1);
  });

  it('lets an exemption excuse its rule, and only on its date when it names one', () => {
    const road: ContentStatus = {
      scope: ['restored'],
      done: ['restored'],
      exempt: [{ trip: 'restored', rule: 'road', reason: 'flew, never drove' }],
    };
    expect(auditContent(document(placeholder()), road).problems).toEqual([]);

    const night: ContentStatus = {
      ...road,
      exempt: [{ trip: 'restored', rule: 'night', date: '2031-05-01', reason: 'slept in the car' }],
    };
    expect(auditContent(document({ ...restored(), stays: [{ ...HOTEL, days: [] }] }), night).problems).toEqual([
      'restored [night] the night of 2031-05-02 has no named stay with coordinates and no night step',
    ]);
  });

  it('refuses an exemption on a done trip that excuses nothing', () => {
    const stale: ContentStatus = {
      scope: ['restored'],
      done: ['restored'],
      exempt: [{ trip: 'restored', rule: 'road', reason: 'flew, never drove' }],
    };
    expect(auditContent(document(restored()), stale).problems).toEqual(['exempt: restored road excuses nothing']);
    expect(auditContent(document(restored()), { ...stale, done: [] }).problems).toEqual([]);
  });

  it('refuses a done trip outside the scope, a scope trip that does not exist and a trip listed twice', () => {
    const stray: ContentStatus = {
      scope: ['restored', 'gone', 'restored'],
      done: ['elsewhere', 'elsewhere'],
      exempt: [{ trip: 'elsewhere', rule: 'road', reason: 'flew' }],
    };
    expect(auditContent(document(restored()), stray)).toEqual({
      problems: [
        'scope: restored is listed twice',
        'done: elsewhere is listed twice',
        'scope: no trip gone',
        'done: elsewhere is not in scope',
        'done: elsewhere is not in scope',
        'exempt: elsewhere is not in scope',
      ],
      progress: '1/2 done',
    });
  });

  it('refuses an exemption without a reason, of no rule or on no real day', () => {
    const exempt = (entry: object) => contentStatusSchema.safeParse({ scope: [], done: [], exempt: [entry] }).success;
    expect(exempt({ trip: 'restored', rule: 'road', reason: 'flew' })).toBe(true);
    expect(exempt({ trip: 'restored', rule: 'road', reason: ' ' })).toBe(false);
    expect(exempt({ trip: 'restored', rule: 'roads', reason: 'flew' })).toBe(false);
    expect(exempt({ trip: 'restored', rule: 'night', date: '2024-02-30', reason: 'car' })).toBe(false);
    expect(exempt({ trip: 'restored', rule: 'road', date: '2031-05-01', reason: 'flew' })).toBe(false);
  });
});
