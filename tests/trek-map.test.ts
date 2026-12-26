import { describe, expect, it } from 'vitest';
import { storedTripSchema } from '../src/data/schema';
import { fromTrek, HIGHLIGHT_TAG, noteParts, splitDescription, SUPPLIES_TAG } from '../src/data/trek/map';
import { overlaySchema } from '../src/data/trek/overlay';
import { trekReadSchema, type TrekRead } from '../src/data/trek/read';
import { overlayJson, trip1, trip2 } from './fixtures/trek';

const overlay = overlaySchema.parse(overlayJson);
const TODAY = '2026-12-16';

/** A fresh copy of a fixture read, for a case to change. */
const read = (n: 1 | 2): TrekRead => trekReadSchema.parse(structuredClone(n === 1 ? trip1 : trip2));
const mapped = (n: 1 | 2, source = read(n)) => fromTrek(source, overlay.trips[n - 1]!, TODAY);

const one = mapped(1);
const two = mapped(2);
const day = (trip: typeof one, date: string) => trip.itinerary!.find((d) => d.date === date)!;
const labels = (trip: typeof one, date: string) => day(trip, date).events.map((event) => event.label);

describe('fromTrek', () => {
  it('gives trips that pass the stored schema', () => {
    expect(storedTripSchema.safeParse(one).error?.issues).toBeUndefined();
    expect(storedTripSchema.safeParse(two).error?.issues).toBeUndefined();
  });

  it('takes the trip from TREK and what TREK has no place for from the overlay', () => {
    expect(one).toMatchObject({
      id: 'island-2031',
      status: 'planning',
      title: 'Island: Reykjavík ja Akureyri',
      shortTitle: 'Island',
      startDate: '2031-06-02',
      nights: 8,
      color: '#2f6f8f',
      party: { adults: 2, childAges: [3, 7] },
      share: { slug: 'fixtureslug000000001', plan: true },
    });
    expect(one.heroImageKey).toMatch(/^\/api\/trek\/uploads\/covers\//);
    expect(two.status).toBe('archived');
    expect(two.routeKey).toBe('mull-2025');
  });

  it("names the bases from the overlay, their nights from TREK's stays", () => {
    expect(one.stops!.map((stop) => [stop.id, stop.from, stop.nights])).toEqual([
      ['reykjavik', '2031-06-02', 2],
      ['akureyri', '2031-06-04', 4],
      ['selfoss', '2031-06-08', 2],
    ]);
    expect(one.route).toEqual(one.stops!.map((stop) => stop.id));
    expect(one.stops![0]!.photoKey).toBe('kreeta-cove');
    expect(one.stops![0]!.weather).toBeUndefined();
    expect(day(one, '2031-06-10').stopId).toBe('selfoss');
  });

  it("takes the overlay's own words and picture over TREK's", () => {
    const own = {
      subtitle: 'Subtitle', region: 'Region', travelers: 'Travellers', transportChip: 'Chip',
      season: 'Season', heroImageKey: 'own-picture', nights: 3, stats: [{ value: '9', label: 'Nine' }],
      notes: [{ id: 'car', title: 'Car', body: 'Words', icon: 'car' as const }], budgetNote: 'A footnote',
    };
    expect(fromTrek(read(1), { ...overlay.trips[0]!, ...own }, TODAY)).toMatchObject(own);
  });

  it('keeps a base for a stay the overlay does not name', () => {
    const trip = fromTrek(read(1), { ...overlay.trips[0]!, bases: [] }, TODAY);
    expect(trip.stops!.map((stop) => stop.id)).toEqual(['stay-2', 'stay-3', 'stay-4']);
    expect(storedTripSchema.safeParse(trip).error?.issues).toBeUndefined();
  });

  it("orders a day as TREK does: rows by their clock, the rest behind the one before", () => {
    const moveDay = ['Lend Reykjavíkist Akureyrisse', 'Kottidega Majja Lumi', 'Sadama pood', 'Botaanikaaed', 'Akureyri ujula'];
    expect(labels(one, '2031-06-04')).toEqual(moveDay);
    // A row that loses its clock stays behind the row before it in TREK's order.
    const source = read(1);
    const garden = source.days.flatMap((d) => d.assignments).find((a) => a.place.name === 'Botaanikaaed')!;
    garden.assignment_time = null;
    garden.assignment_end_time = null;
    garden.place.place_time = null;
    expect(labels(mapped(1, source), '2031-06-04')).toEqual(moveDay);
    // Trip 2's day notes are steps in their place.
    const notes = two.itinerary!.flatMap((d) => d.events).filter((event) => event.id.startsWith('n'));
    expect(notes).toHaveLength(3);
  });

  it('puts an untimed booking at its endpoint time', () => {
    const source = read(1);
    const ride = source.reservations.find((r) => r.title === 'Taksoga vanalinna')!;
    ride.reservation_time = null;
    ride.reservation_end_time = null;
    const event = day(mapped(1, source), '2031-06-02').events.find((e) => e.label === 'Taksoga vanalinna')!;
    expect(event.time).toBe('11:20');
  });

  it('makes the tagged place the day\'s main step, the rides logistics and a backup optional', () => {
    const events = day(one, '2031-06-05').events;
    expect(events.find((e) => e.label === 'Vaalaretk Húsavíkist')!.kind).toBe('primary');
    expect(events.find((e) => e.label === 'Kiirpaadiga Flatey saarele')!.kind).toBe('optional');
    expect(events.find((e) => e.label === 'Buss Húsavíki')!.kind).toBe('logistics');
    // A day with nothing tagged has no roles at all.
    expect(day(one, '2031-06-06').events.every((event) => event.kind === undefined)).toBe(true);
  });

  it('marks a highlight tag on an ordinary step, beside the main one', () => {
    const source = read(1);
    const place = source.days.flatMap((d) => d.assignments).find((a) => a.place.name === 'Dimmuborgir')!.place;
    place.tags = [{ name: HIGHLIGHT_TAG }];
    const trip = mapped(1, source);
    const event = day(trip, '2031-06-07').events.find((e) => e.label === 'Dimmuborgir')!;
    expect(event).toMatchObject({ kind: 'logistics', highlight: true });
    expect(storedTripSchema.safeParse(trip).error?.issues).toBeUndefined();
  });

  it('makes a restaurant a meal, never a step', () => {
    expect(labels(one, '2031-06-02')).not.toContain('Kalaturu köök');
    const meal = one.meals!.find((m) => m.days.includes('2031-06-02'))!;
    expect(meal).toMatchObject({ slot: 'dinner', time: '18:40' });
    expect(one.resources!.find((r) => r.id === meal.resourceId)).toMatchObject({ kind: 'navigate', label: 'Kalaturu köök' });
  });

  it("leaves out a stay's check-in row, which the stay shows", () => {
    expect(labels(one, '2031-06-02')).not.toContain('Hotell Virmaline');
    expect(labels(one, '2031-06-06')).toContain('Maja Lumi kuumaveetünn');
  });

  it('draws a near flight as a plane leg from its airport', () => {
    const flight = day(one, '2031-06-04').events.find((e) => e.label === 'Lend Reykjavíkist Akureyrisse')!;
    expect(flight.place).toMatchObject({ mode: 'plane', name: 'AEY', from: { name: 'RKV' } });
  });

  it('puts a long flight in the day\'s transport box with its legs and ports, not on a step', () => {
    const out = day(one, '2031-06-02');
    expect(out.events.map((event) => event.label)).toEqual(['Taksoga vanalinna', 'Hallgrímskirkja torn']);
    expect(out.transport!.icon).toBe('plane');
    expect(out.transport!.rows).toEqual([
      { k: 'ND101', v: 'ATH 06:00 → CPH 08:20' },
      { k: 'ND202', v: 'CPH 09:05 → KEF 10:15' },
    ]);
    expect(out.transport!.ports!.map((port) => port.name)).toEqual(['ATH', 'CPH', 'KEF']);
    expect(day(one, '2031-06-10').subtitle).toBe('Keflavík → Kopenhaagen → Ateena');
  });

  it('crosses by boat on a day the bed moves, and not on a boat trip out and back', () => {
    const crossing = day(two, '2025-08-13').events.find((e) => e.label === 'Praam: Oban → Craignure')!;
    expect(crossing.place).toMatchObject({ mode: 'boat' });
    expect(crossing.place!.from).toBeDefined();
    const trip = day(one, '2031-06-03').events.find((e) => e.label === 'Paadiga Viðey saarele')!;
    expect(trip.place).toBeUndefined();
  });

  it("carries a stay's notes as detail rows and its warning as the alert", () => {
    const house = one.stays!.find((stay) => stay.name === 'Maja Lumi, Akureyri')!;
    expect(house.nights).toBe(4);
    expect(house.days).toEqual(['2031-06-04', '2031-06-05', '2031-06-06', '2031-06-07']);
    expect(house.checkIn).toBe('16:00');
    expect(house.kv.map((row) => row.k)).toContain('Parkimine');
    const guesthouse = one.stays!.find((stay) => stay.name === 'Külalistemaja Tiib')!;
    expect(guesthouse.alert).toBe('Väljalend 10.06 kell 13:05. Küsi õhtul bussi aega.');
    expect(guesthouse.kv.map((row) => row.k)).toContain('Tuba');
  });

  it('makes to-dos the checklist, with their due date', () => {
    expect(one.checklist).toHaveLength(3);
    const cancel = one.checklist!.find((item) => (item.text as string).startsWith('Viimane päev tasuta tühistada: Maja Lumi'))!;
    expect(cancel.note).toEqual({ et: 'Tähtaeg 02.05', en: 'Due 02.05' });
  });

  it('reads the budget: paid is what has payers, rows by category and a total', () => {
    const flights = one.money!.find((item) => item.label === 'Ateena ja Islandi lennud')!;
    expect(flights.status).toBe('paid');
    expect(one.money!.find((item) => (item.label as string).startsWith('Maja Lumi'))).toMatchObject({ status: 'due', stayId: 'a3' });
    expect(one.budget!.at(-1)).toMatchObject({ total: true, label: { et: 'Kokku', en: 'Total' } });
    expect(one.budget!.flatMap((row) => row.moneyIds ?? [])).toHaveLength(one.money!.length);
  });

  it('carries none of the booking codes, not even from a note or a link', () => {
    const source = read(1);
    const codes = [
      ...source.reservations.map((r) => r.confirmation_number),
      ...source.accommodations.map((a) => a.confirmation),
    ].filter((code): code is string => !!code);
    expect(codes.length).toBeGreaterThan(0);
    const code = codes[0]!;
    source.accommodations[0]!.notes = `Tuba: kood ${code}\nVaata ${code.toLowerCase()} uuesti`;
    source.days[2]!.assignments[0]!.notes = `Broneering ${code.slice(0, 3)} ${code.slice(3)}`;
    source.reservations.find((r) => r.type === 'bus')!.url = `https://example.com/b?ref=${code}`;
    source.members!.owner!.email = 'owner@example.org';
    source.todos[0]!.description = 'Saada kinnitus aadressile owner@example.org';
    const text = JSON.stringify(mapped(1, source)).toLowerCase();
    for (const secret of codes) expect(text).not.toContain(secret.toLowerCase());
    expect(text).not.toContain('owner@example.org');
    expect(text).toContain('•••');
  });

  it('leaves a link out rather than rewrite one that holds a code', () => {
    const source = read(1);
    const code = source.reservations.find((r) => r.confirmation_number)!.confirmation_number!;
    const bus = source.reservations.find((r) => r.type === 'bus' && r.url)!;
    bus.url = `https://example.com/b?ref=${code}`;
    source.reservations.find((r) => r.type === 'hotel' && r.url)!.url = `https://example.com/h/${code}`;
    const trip = mapped(1, source);
    expect(trip.resources!.map((r) => r.id)).not.toContain(`res-${String(bus.id)}`);
    expect(trip.stays!.filter((stay) => stay.url)).toEqual([]);
    expect(storedTripSchema.safeParse(trip).error?.issues).toBeUndefined();
  });

  it('finds a code nested in metadata and one encoded in a link, and leaves a year alone', () => {
    const source = read(1);
    const flight = source.reservations.find((r) => r.type === 'flight' && r.metadata?.legs)!;
    Object.assign(flight.metadata!.legs![0]!, { booking_reference: 'ZZQ981K' });
    source.accommodations[0]!.confirmation = 'Ref 2031 / QWE7712';
    source.accommodations[0]!.notes = 'Tuba: ZZQ981K, aasta 2031';
    source.reservations.find((r) => r.type === 'hotel' && r.url)!.url = 'https://example.com/h?m=member%2Da@example.com';
    source.members!.owner!.email = 'member-a@example.com';
    const trip = mapped(1, source);
    const stay = trip.stays!.find((s) => s.kv.some((row) => typeof row.v === 'string' && row.v.includes('2031')))!;
    expect(stay.kv[0]!.v).toBe('•••, aasta 2031');
    expect(trip.season).toEqual({ et: 'Suvi 2031', en: 'Summer 2031' });
    expect(trip.stays!.filter((s) => s.url)).toEqual([]);
  });

  it('puts a trip with no stays on the map at a visited place', () => {
    const source = read(1);
    source.accommodations = [];
    const trip = mapped(1, source);
    const first = source.days.flatMap((d) => d.assignments)[0]!.place;
    expect(trip.stops).toEqual([]);
    expect(trip.coords).toEqual([first.lat, first.lng]);
    expect(storedTripSchema.safeParse(trip).error?.issues).toBeUndefined();
  });

  it('keeps the bases chained when a stay has no point', () => {
    const source = read(1);
    source.accommodations.find((a) => a.id === 3)!.place_lat = null;
    const trip = fromTrek(source, { ...overlay.trips[0]!, bases: [] }, TODAY);
    expect(trip.stops!.map((stop) => [stop.id, stop.nights])).toEqual([['stay-2', 6], ['stay-4', 2]]);
    expect(storedTripSchema.safeParse(trip).error?.issues).toBeUndefined();
  });

  it('reads only the fields it names', () => {
    const source = structuredClone(trip1) as unknown as { days: { assignments: { place: Record<string, unknown> }[] }[] };
    source.days[2]!.assignments[0]!.place['passport'] = 'AB1234567';
    const trip = mapped(1, trekReadSchema.parse(source));
    expect(JSON.stringify(trip)).not.toContain('AB1234567');
  });

  it('leaves a hidden stay out, and still removes its code where another text quotes it', () => {
    const source = read(1);
    const [stay] = source.accommodations;
    const [first] = source.days;
    stay!.confirmation = 'HIDDEN77Z';
    first!.notes.push({ id: 999, text: 'kood HIDDEN77Z' });
    const trip = fromTrek(source, overlay.trips[0]!, TODAY, (lat, lng) => lat === stay!.place_lat && lng === stay!.place_lng);
    expect(trip.stays!.map((card) => card.id)).not.toContain(`a${String(stay!.id)}`);
    expect(JSON.stringify(trip)).toContain('kood •••');
    expect(JSON.stringify(trip)).not.toContain('HIDDEN77Z');
  });

  it('refuses an overlay entry of another trip', () => {
    expect(() => fromTrek(read(2), overlay.trips[0]!, TODAY)).toThrow('is for TREK trip 1');
  });
});

describe('overlaySchema', () => {
  it('refuses a trip named twice', () => {
    const twice = { trips: [overlay.trips[0], overlay.trips[0]] };
    expect(overlaySchema.safeParse(twice).success).toBe(false);
  });
});

describe('a trip with no days', () => {
  /** What TREK holds for a dated trip nobody planned: days with no title, place, note or booking. */
  const bare = (): TrekRead => {
    const source = read(2);
    source.days = source.days.map((day) => ({ ...day, title: null, assignments: [], notes: [] }));
    source.reservations = [];
    source.accommodations = [];
    source.budget = undefined;
    return source;
  };

  it('has no itinerary and sits where the overlay says', () => {
    const entry = { ...overlay.trips[1]!, coords: [56.6, -6] as [number, number], bases: [] };
    const trip = fromTrek(bare(), entry, TODAY);
    expect(trip.itinerary).toBeUndefined();
    expect(trip.coords).toEqual([56.6, -6]);
    expect(storedTripSchema.safeParse(trip).error?.issues).toBeUndefined();
  });

  it('keeps its days when only a stay is entered', () => {
    const source = bare();
    source.accommodations = structuredClone(read(2).accommodations).slice(0, 1);
    const stay = source.accommodations[0]!;
    stay.start_day_id = source.days[0]!.id;
    stay.end_day_id = source.days[1]!.id;
    expect(fromTrek(source, { ...overlay.trips[1]!, coords: [1, 2], bases: [] }, TODAY).itinerary).toHaveLength(source.days.length);
  });

  it('is refused without a place to put it on the map, and a day with a title keeps them all', () => {
    expect(() => fromTrek(bare(), { ...overlay.trips[1]!, bases: [] }, TODAY)).toThrow(/no stay or place/);
    const titled = bare();
    titled.days[0]!.title = 'Oban';
    expect(fromTrek(titled, { ...overlay.trips[1]!, coords: [1, 2], bases: [] }, TODAY).itinerary).toHaveLength(titled.days.length);
  });
});

describe('the journal', () => {
  const PHOTO = '1b4e28ba-2fa1-11d2-883f-0016d3cca427';
  const entry = (id: number, more: object) => ({ id, entry_date: '2025-08-12', photos: [], ...more });
  const journalled = (entries: object[]) => {
    const source = read(2);
    return mapped(2, trekReadSchema.parse({ ...source, journal: entries }));
  };

  it("keeps the written entries of the trip's days, in TREK's order", () => {
    const trip = journalled([
      entry(3, { title: 'Second', sort_order: 2 }),
      entry(2, { story: 'First', sort_order: 1 }),
      entry(4, { title: 'Draft', is_draft: true }),
      entry(5, { title: 'Placeholder', type: 'skeleton' }),
      entry(6, { title: 'Before the trip', entry_date: '2025-01-01' }),
      entry(7, { title: ' ', story: '' }),
      entry(8, { title: 'Waved away', dismissed: 1 }),
    ]);
    expect(trip.journal?.map((one) => one.id)).toEqual(['j2', 'j3']);
    expect(storedTripSchema.safeParse(trip).error?.issues).toBeUndefined();
  });

  it('takes the words without their Markdown, and only Immich-linked photos', () => {
    const trip = journalled([
      entry(1, {
        story: '## Heading\n\nA **bold** and _quiet_ day at [the pier](https://example.com), file_name kept.',
        photos: [
          { provider: 'immich', asset_id: PHOTO, sort_order: 2 },
          { provider: 'local', asset_id: null },
          { provider: 'immich', asset_id: '../etc' },
        ],
      }),
    ]);
    expect(trip.journal).toEqual([
      { id: 'j1', date: '2025-08-12', story: 'Heading\n\nA bold and quiet day at the pier, file_name kept.', photos: [`/api/trek/immich/${PHOTO}`] },
    ]);
  });

  it('leaves out an entry written at a hidden point, its photos with it', () => {
    const source = read(2);
    const entries = [
      entry(1, { title: 'Packing', location_lat: 10.5, location_lng: 20.5, photos: [{ provider: 'immich', asset_id: PHOTO }] }),
      entry(2, { title: 'There', location_lat: 56.4, location_lng: -5.5 }),
    ];
    const trip = fromTrek(trekReadSchema.parse({ ...source, journal: entries }), overlay.trips[1]!, TODAY, (lat) => lat === 10.5);
    expect(trip.journal?.map((one) => one.id)).toEqual(['j2']);
    expect(JSON.stringify(trip)).not.toContain(PHOTO);
  });

  it('is absent from a trip without one', () => {
    expect(two.journal).toBeUndefined();
  });
});

/** The conventions TREK has no named field for (docs/trek.md): each is read the way a trip's writer puts it. */
describe('the conventions', () => {
  const MEMO = '\u{1F4DD}';
  const CAR = '\u{1F697}';
  const LUGGAGE = '\u{1F9F3}';
  /** An empty day of trip 1 (no booking, no place) for a case to fill. */
  const emptyDay = (source: TrekRead) => {
    const target = source.days.find((d) => d.date === '2031-06-06')!;
    target.assignments = [];
    target.notes = [];
    source.reservations = source.reservations.filter((r) => r.day_id !== target.id);
    return target;
  };
  const note = (id: number, text: string, time: string | null, icon: string | null = MEMO, sort = id) => ({ id, text, time, icon, sort_order: sort });

  it("reads a day note's body from `time` after its clock line", () => {
    expect(noteParts('Kell 21:00\nPraam jäi hiljaks.')).toEqual({ time: '21:00', body: 'Praam jäi hiljaks.' });
    expect(noteParts('Kell ~9:30\n**Sõitsime** trammiga mäkke.\nTuul oli külm.')).toEqual({
      time: '~09:30', body: 'Sõitsime trammiga mäkke.\nTuul oli külm.',
    });
    expect(noteParts('Kell 08:45')).toEqual({ time: '08:45', body: undefined });
    expect(noteParts('öö')).toEqual({ night: true, body: undefined });
    expect(noteParts('Just words, no clock.')).toEqual({ body: 'Just words, no clock.' });
    expect(noteParts(null)).toEqual({ body: undefined });
  });

  it('shows a note as a step with its words, in its clock order, and `öö` as a night', () => {
    const source = read(1);
    const target = emptyDay(source);
    target.notes = [
      note(901, 'Lõuna', 'Kell ~11:30\nSupp turu kõrval.', MEMO, 1),
      note(902, 'Hommik', 'Kell 09:00', MEMO, 2),
      note(903, 'Öö laeval', 'öö', MEMO, 1.5),
    ];
    const events = day(mapped(1, source), '2031-06-06').events;
    expect(events.map((event) => event.label)).toEqual(['Hommik', 'Lõuna', 'Öö laeval']);
    // The night stays behind the row before it, as an untimed row does in TREK.
    expect(events[1]).toMatchObject({ time: '~11:30', sub: 'Supp turu kõrval.' });
    expect(events[2]).toMatchObject({ night: true });
    expect(events[2]!.time).toBeUndefined();
  });

  it('makes a day note with a car, shield, map or luggage icon a card, one card for the same words on two days', () => {
    const source = read(1);
    const first = emptyDay(source);
    first.notes = [note(910, 'Pakkimine', 'Üks kott inimese kohta.', LUGGAGE), note(911, 'Tühi kaart', null, CAR)];
    const second = source.days.find((d) => d.date === '2031-06-08')!;
    second.notes = [note(912, 'Pakkimine', 'Üks kott inimese kohta.', LUGGAGE)];
    const trip = mapped(1, source);
    expect(trip.notes).toEqual([{ id: 'n910', title: 'Pakkimine', body: 'Üks kott inimese kohta.', icon: 'luggage', days: ['2031-06-06', '2031-06-08'] }]);
    // An icon note with no words is a step like any other.
    expect(labels(trip, '2031-06-06')).toEqual(['Tühi kaart']);
    expect(storedTripSchema.safeParse(trip).error?.issues).toBeUndefined();
  });

  it("gives a day a subtitle: its own description, else its main step and highlights, else its flight's ports", () => {
    const source = read(1);
    const built = day(mapped(1, source), '2031-06-05').subtitle;
    expect(built).toBe('Vaalaretk Húsavíkist');
    const target = source.days.find((d) => d.date === '2031-06-07')!;
    const place = target.assignments.find((a) => a.place.name === 'Dimmuborgir')!.place;
    place.tags = [{ name: HIGHLIGHT_TAG }];
    expect(day(mapped(1, source), '2031-06-07').subtitle).toBe('Goðafoss ja Dimmuborgir');
    expect(day(mapped(1, source), '2031-06-04').subtitle).toBe('Akureyri ujula');
    source.dayDescriptions = { [String(target.id)]: 'Kosk teel,\nlaavasambad ja järv' };
    expect(day(mapped(1, source), '2031-06-07').subtitle).toBe('Kosk teel, laavasambad ja järv');
    // Nothing to say beyond the title says nothing, and a day with only a flight keeps its ports.
    target.title = 'Goðafoss';
    target.assignments = target.assignments.filter((a) => a.place.name === 'Goðafoss');
    source.dayDescriptions = {};
    expect(day(mapped(1, source), '2031-06-07').subtitle).toBeUndefined();
    expect(day(one, '2031-06-10').subtitle).toMatch(/→/);
  });

  it('makes the overlay\'s place a base for the day with no night, left of the bed it comes before', () => {
    const named = { ...overlay.trips[0]!, bases: [...overlay.trips[0]!.bases, { id: 'market-town', name: 'Turulinn', places: [21], photoKey: 'old-photo' }] };
    const trip = fromTrek(read(1), named, TODAY);
    const at = trip.stops!.findIndex((stop) => stop.id === 'market-town');
    expect(trip.stops![at]).toMatchObject({ from: '2031-06-08', nights: 0, photoKey: 'old-photo', shortName: 'Turulinn' });
    expect(trip.stops![at]!.coords).toEqual([expect.any(Number), expect.any(Number)]);
    // Before the bed of the next night, after the base slept at.
    expect(trip.stops!.map((stop) => stop.id).slice(at - 1, at + 2)).toEqual(['akureyri', 'market-town', 'selfoss']);
    expect(trip.route).toContain('market-town');
    expect(day(trip, '2031-06-08')).toMatchObject({ weatherStopId: 'market-town', stopId: 'selfoss' });
    expect(day(trip, '2031-06-05').weatherStopId).toBeUndefined();
    expect(storedTripSchema.safeParse(trip).error?.issues).toBeUndefined();
    expect(trip.stops!.find((stop) => stop.id === 'akureyri')!.nights).toBe(4);
    // A place visited in the middle of a stay has no edge to stand on: it is no base, and nothing breaks.
    const middle = fromTrek(read(1), { ...named, bases: [...overlay.trips[0]!.bases, { id: 'market-town', name: 'Turulinn', places: [19] }] }, TODAY);
    expect(middle.stops!.some((stop) => stop.id === 'market-town')).toBe(false);
    expect(storedTripSchema.safeParse(middle).error?.issues).toBeUndefined();
    expect(day(middle, '2031-06-07').weatherStopId).toBeUndefined();
    // A base whose id a bed already has is no base, and two on one day keep the order visited.
    const same = fromTrek(read(1), { ...named, bases: [...overlay.trips[0]!.bases, { id: 'selfoss', name: 'Dup', places: [21] }] }, TODAY);
    expect(same.stops!.filter((stop) => stop.id === 'selfoss')).toHaveLength(1);
    expect(day(same, '2031-06-08').weatherStopId).toBeUndefined();
    const two = fromTrek(read(1), { ...named, bases: [...overlay.trips[0]!.bases, { id: 'first', name: 'A', places: [21] }, { id: 'second', name: 'B', places: [22] }] }, TODAY);
    const ids = two.stops!.map((stop) => stop.id);
    expect(ids.slice(ids.indexOf('first') - 1, ids.indexOf('first') + 3)).toEqual(['akureyri', 'first', 'second', 'selfoss']);
  });

  it('gives a base for a day with no night the last morning, where no bed owns it', () => {
    const source = read(1);
    const last = source.days.at(-1)!;
    const visit = structuredClone(source.days.find((d) => d.date === '2031-06-08')!.assignments.find((a) => a.place.name === 'Hveragerði kasvuhooned')!);
    visit.id = 9001;
    visit.place.id = 9001;
    last.assignments = [visit];
    const named = { ...overlay.trips[0]!, bases: [...overlay.trips[0]!.bases, { id: 'flight-home', name: 'Lahkumine', places: [9001] }] };
    const trip = fromTrek(source, named, TODAY);
    expect(trip.stops!.at(-1)).toMatchObject({ id: 'flight-home', from: last.date, nights: 0 });
    // The last bed's morning is now the base's day, not the bed's.
    expect(day(trip, last.date)).toMatchObject({ stopId: 'flight-home', weatherStopId: 'flight-home' });
    expect(day(trip, '2031-06-08').stopId).toBe('selfoss');
    expect(storedTripSchema.safeParse(trip).error?.issues).toBeUndefined();
  });

  it('leaves out a description equal to the title, and a price the budget already holds', () => {
    const source = read(1);
    const target = source.days.find((d) => d.date === '2031-06-07')!;
    source.dayDescriptions = { [String(target.id)]: target.title! };
    expect(day(mapped(1, source), '2031-06-07').subtitle).not.toBe(target.title);
    const place = source.days.flatMap((d) => d.assignments).find((a) => a.place.name === 'Kiirpaadiga Flatey saarele')!.place;
    place.price = 44;
    source.budget!.items.push({ id: 95, category: 'activities', name: 'Kiirpaat', total_price: 44, currency: null, note: null, place_id: place.id, sort_order: 95, payers: [] });
    expect(mapped(1, source).money!.some((item) => item.id === `price-${String(place.id)}`)).toBe(false);
  });

  it('draws the last morning on the last bed slept at, not on a base for the day', () => {
    const source = read(1);
    const last = source.days.at(-1)!;
    const named = { ...overlay.trips[0]!, bases: [...overlay.trips[0]!.bases, { id: 'airport-day', name: 'X', places: [21] }] };
    // Place 21 is visited on 2031-06-08, the day the last bed begins.
    const trip = fromTrek(source, named, TODAY);
    expect(day(trip, last.date).stopId).toBe('selfoss');
  });

  it('refuses a base that names both stays and places, or neither', () => {
    const base = { id: 'x', name: 'X' };
    for (const bad of [{ ...base }, { ...base, stays: [2], places: [19] }]) {
      expect(overlaySchema.safeParse({ trips: [{ ...overlayJson.trips[0], bases: [bad] }] }).success).toBe(false);
    }
  });

  it('makes a Shopping place tagged for supplies the day\'s supplies, and leaves other shops steps', () => {
    const source = read(1);
    source.days.flatMap((d) => d.assignments).find((a) => a.place.name === 'Sadama pood')!.place.tags = [{ name: SUPPLIES_TAG }];
    const trip = mapped(1, source);
    expect(labels(trip, '2031-06-04')).not.toContain('Sadama pood');
    expect(trip.meals!.find((meal) => meal.slot === 'supplies')).toMatchObject({ days: ['2031-06-04'] });
    expect(labels(one, '2031-06-04')).toContain('Sadama pood');
    expect(one.meals!.some((meal) => meal.slot === 'supplies')).toBe(false);
  });

  it("is an optional step's cost the place's own price, an optional money row", () => {
    const source = read(1);
    const place = source.days.flatMap((d) => d.assignments).find((a) => a.place.name === 'Kiirpaadiga Flatey saarele')!.place;
    place.price = 44.5;
    place.currency = 'USD';
    const trip = mapped(1, source);
    expect(trip.money!.find((item) => item.id === 'price-17')).toMatchObject({
      label: 'Kiirpaadiga Flatey saarele', status: 'optional', date: '2031-06-05', amount: { et: '44,5 $', en: '$44.5' },
    });
    // A price on a step that is not optional is no cost to the plan.
    place.tags = [];
    expect(mapped(1, source).money!.some((item) => item.id === 'price-17')).toBe(false);
  });

  it('holds a deposit as held money: a deposit row, its return negative, neither in the budget or its total', () => {
    const source = read(1);
    const budget = source.budget!;
    const before = mapped(1, source).budget!.at(-1)!.amount;
    budget.items.push(
      { id: 90, category: 'Tagatisrahad', name: 'Paadi tagatis', total_price: 90, currency: 'USD', note: 'Tagastatakse', place_id: null, sort_order: 90, payers: [{ user_id: 1 }] },
      { id: 91, category: 'Tagatisrahad', name: 'Paadi tagatis tagasi', total_price: -60, currency: 'USD', note: null, place_id: null, sort_order: 91, payers: [{ user_id: 1 }] },
    );
    budget.by_category['Tagatisrahad'] = 50;
    budget.total += 50;
    const trip = mapped(1, source);
    expect(trip.money!.find((item) => item.id === 'm90')).toMatchObject({ status: 'deposit', amount: { et: '90 $' } });
    expect(trip.money!.find((item) => item.id === 'm91')).toMatchObject({ status: 'paid', amount: { et: '\u221260 $', en: '\u2212$60' } });
    expect(trip.budget!.some((row) => row.moneyIds?.includes('m90'))).toBe(false);
    expect(trip.budget!.at(-1)!.amount).toEqual(before);
  });

  it('gives an unpaid sum the date of its expense, and none for a paid one or a date that is no day', () => {
    const source = read(1);
    const [first, second, third] = source.budget!.items.map((item) => ({ ...item, payers: [] }));
    source.budget!.items = [
      { ...first!, expense_date: '2031-05-12' },
      { ...second!, expense_date: '2031-04-31' },
      { ...third!, expense_date: '2031-05-13', payers: [{ user_id: 1 }] },
    ];
    const money = mapped(1, source).money!;
    expect(money.map((item) => item.date)).toEqual(['2031-05-12', undefined, undefined]);
  });

  it('splits the description: the paragraph that starts "Eelarve" is the footnote, the rest the summary', () => {
    expect(splitDescription('Reis.\nEelarve: Summad on arvelt.\n2 täiskasvanut')).toEqual({ summary: 'Reis.\n2 täiskasvanut', footnote: 'Summad on arvelt.' });
    expect(splitDescription('Eelarve. Ainult märkus.')).toEqual({ summary: '', footnote: 'Ainult märkus.' });
    expect(splitDescription('Eelarves ei ole poeoste.')).toEqual({ summary: 'Eelarves ei ole poeoste.' });
    expect(splitDescription('Eelarve:')).toEqual({ summary: '', footnote: undefined });
    expect(splitDescription(null)).toEqual({ summary: '' });
    const source = read(1);
    source.trip.description = 'Eelarve - ainult jalamärkus.';
    const trip = mapped(1, source);
    expect(trip).toMatchObject({ summary: '', budgetNote: 'Ainult jalamärkus.' });
    expect(storedTripSchema.safeParse(trip).error?.issues).toBeUndefined();
  });

  it("takes TREK's footnote over the overlay's, and the overlay's cards only where TREK has none of the same title", () => {
    const source = read(1);
    source.trip.description = 'Reis.\nEelarve: TREK-i oma.';
    const first = emptyDay(source);
    first.notes = [note(920, 'Pakkimine', 'TREK-i sõnad.', LUGGAGE)];
    const own = {
      ...overlay.trips[0]!,
      budgetNote: 'Overlay\'s',
      notes: [
        { id: 'hand-luggage', title: 'Pakkimine', body: 'Overlay\'s words', icon: 'luggage' as const },
        { id: 'car', title: 'Auto', body: 'Only here', icon: 'car' as const },
      ],
    };
    const trip = fromTrek(source, own, TODAY);
    expect(trip.budgetNote).toBe('TREK-i oma.');
    expect(trip.notes!.map((card) => [card.id, card.body])).toEqual([['n920', 'TREK-i sõnad.'], ['car', 'Only here']]);
    // A Collab card of the same title as an overlay card does not take the overlay's with it.
    source.collab_notes = [{ id: 7, title: 'Auto', content: 'Collab words' }];
    expect(fromTrek(source, own, TODAY).notes!.map((card) => card.id)).toEqual(['n920', 'collab-note-7', 'car']);
  });

  it("reads Collab's notes as trip-wide cards, an icon from the title's first character, and its links as pages", () => {
    const source = read(1);
    source.collab_notes = [
      { id: 4, title: `${LUGGAGE} Pakkimine`, content: 'Üks kott.' },
      { id: 5, title: 'Plain', content: '**Words**' },
      { id: 6, title: 'Empty', content: null },
    ];
    source.collab_links = [
      { id: 8, title: 'Fääri sõiduplaan', url: 'https://ferry.example/t' },
      { id: 9, title: 'Not a page', url: 'javascript:alert(1)' },
    ];
    const trip = mapped(1, source);
    expect(trip.notes).toEqual([
      { id: 'collab-note-4', title: 'Pakkimine', body: 'Üks kott.', icon: 'luggage' },
      { id: 'collab-note-5', title: 'Plain', body: 'Words' },
    ]);
    expect(trip.resources!.filter((resource) => resource.id.startsWith('collab-link-'))).toEqual([
      { id: 'collab-link-8', kind: 'official', label: 'Fääri sõiduplaan', url: 'https://ferry.example/t' },
    ]);
    expect(storedTripSchema.safeParse(trip).error?.issues).toBeUndefined();
  });

  it('keeps no booking code in any of it', () => {
    const source = read(1);
    const code = source.reservations.find((r) => r.confirmation_number)!.confirmation_number!;
    const target = emptyDay(source);
    target.notes = [note(930, `Kood ${code}`, `Kell 10:00\nPNR ${code}`), note(931, 'Kaart', `Kood ${code}`, CAR)];
    source.collab_notes = [{ id: 1, title: 'Code', content: code }];
    source.dayDescriptions = { [String(target.id)]: `Broneering ${code}` };
    expect(JSON.stringify(mapped(1, source))).not.toContain(code);
  });
});

