/**
 * Two invented trips as TREK answers them, and their overlay. They are written here from nothing, each
 * only as long as the conventions the tests read need. Never fill them from a real trip with its names
 * changed: its nights, its hours and the order of its days still name it.
 */
type Point = readonly [lat: number, lng: number];

const ATH: Point = [37.9364, 23.9445];
const CPH: Point = [55.618, 12.656];
const KEF: Point = [63.985, -22.6056];
const RKV: Point = [64.13, -21.9406];
const AEY: Point = [65.66, -18.0727];
const HOTEL: Point = [64.1466, -21.9426];
const HOUSE: Point = [65.6835, -18.1002];
const GUESTHOUSE: Point = [63.9364, -20.9972];
const HARBOUR: Point = [64.153, -21.8664];

const MAIN = 'Päeva põhiasi';
const BACKUP = 'Varuvariant';

interface PlaceMore {
  category?: string;
  tag?: string;
  notes?: string;
  image?: string;
}
const place = (id: number, name: string, [lat, lng]: Point, { category, tag, notes, image }: PlaceMore = {}) => ({
  id, name, lat, lng, address: null, notes: notes ?? null, image_url: image ?? null, website: null, place_time: null as string | null, end_time: null,
  category: category ? { name: category } : null, tags: tag ? [{ name: tag }] : [],
});

/** A place on a day; its row and its place share an id. `stay` makes it the bed's own check-in row. */
const visit = (where: ReturnType<typeof place>, order: number, from: string | null = null, to: string | null = null, stay: number | null = null) => ({
  id: where.id, order_index: order, notes: null as string | null, assignment_time: from, assignment_end_time: to, accommodation_id: stay,
  route_excluded: false, leg_transport_mode: null, incoming_leg_transport_mode: null, place: where,
});

interface Note { id: number; text: string; time: string | null; icon: string | null; sort_order: number }
const day = (id: number, number: number, date: string, title: string, assignments: ReturnType<typeof visit>[] = [], notes: Note[] = []) =>
  ({ id, day_number: number, date, title: title as string | null, assignments, notes });

const stay = (id: number, placeId: number, days: [first: number, last: number], name: string, at: Point, more: { in: string; out: string; code?: string; notes?: string }) => ({
  id, place_id: placeId, start_day_id: days[0], end_day_id: days[1], check_in: more.in, check_out: more.out, confirmation: more.code ?? null,
  notes: more.notes ?? null, place_name: name, place_address: null, place_image: null, place_lat: at[0], place_lng: at[1],
});

const end = (sequence: number, name: string, [lat, lng]: Point, at: string | null, code: string | null = null) =>
  ({ sequence, name, code, lat, lng, local_time: at?.slice(11) ?? null, local_date: at?.slice(0, 10) ?? null });

interface BookingMore { code?: string; url?: string; stay?: number; metadata?: object; at?: number; ends?: ReturnType<typeof end>[] }
const booking = (id: number, dayId: number, type: string, title: string, from: string | null, to: string | null, more: BookingMore = {}) => ({
  id, day_id: dayId, accommodation_id: more.stay ?? null, assignment_id: null, title, type, reservation_time: from, reservation_end_time: to,
  confirmation_number: more.code ?? null, url: more.url ?? null, metadata: more.metadata ? JSON.stringify(more.metadata) : null,
  day_plan_position: more.at ?? null, day_positions: null, endpoints: more.ends ?? [],
});

const cost = (id: number, category: string, name: string, total: number, more: { paid?: boolean; booking?: number; place?: number } = {}) => ({
  id, category, name, total_price: total, currency: null, note: null, reservation_id: more.booking ?? null, place_id: more.place ?? null,
  sort_order: id, payers: more.paid ? [{ user_id: 1 }] : [],
});
const budget = (...items: ReturnType<typeof cost>[]) => {
  const byCategory: Record<string, number> = {};
  for (const { category, total_price: total } of items) byCategory[category] = (byCategory[category] ?? 0) + total;
  return { items, by_category: byCategory, total: items.reduce((sum, item) => sum + item.total_price, 0), currency: 'EUR' };
};

const todo = (id: number, name: string, description: string | null = null, due: string | null = null) => ({ id, name, description, sort_order: id, due_date: due });
const leg = (from: string, to: string, flight: string, dep: string, arr: string) => ({ from, to, flight_number: flight, dep_time: dep, arr_time: arr });

/** From Athens to Iceland by way of Copenhagen: a flight between its two towns, a boat out and back, a whale day with a backup, two last nights in the country. */
export const trip1 = {
  trip: {
    id: 1, title: 'Island: Reykjavík ja Akureyri', description: 'Pealinn, põhjarannik ja vaalad.',
    start_date: '2031-06-02', end_date: '2031-06-10', cover_image: '/uploads/covers/island-kaas.jpg',
  },
  members: { owner: { email: 'member-a@example.com' }, collaborators: [] },
  days: [
    day(1, 1, '2031-06-02', 'Reykjavík · saabumine', [
      visit(place(5, 'Hotell Virmaline', HOTEL, { category: 'Hotel' }), 0, null, null, 2),
      visit(place(6, 'Hallgrímskirkja torn', [64.1417, -21.9266], { tag: MAIN }), 1, '15:00', '16:00'),
      visit(place(7, 'Kalaturu köök', [64.1508, -21.9479], { category: 'Restaurant' }), 2, '18:40'),
    ]),
    day(2, 2, '2031-06-03', 'Reykjavík · saar ja kuppel', [
      visit(place(8, 'Perlan', [64.1293, -21.9189], { tag: MAIN, image: '/uploads/places/perlan.jpg' }), 0, '14:00', '16:30'),
    ]),
    day(3, 3, '2031-06-04', 'Akureyri · lend põhja', [
      visit(place(9, 'Maja Lumi, Akureyri', HOUSE, { category: 'Hotel' }), 0, null, null, 3),
      visit(place(10, 'Sadama pood', [65.6862, -18.0926], { category: 'Shopping' }), 1, '12:10', '12:40'),
      visit(place(11, 'Botaanikaaed', [65.6746, -18.0961]), 2, '14:00', '15:00'),
      visit(place(12, 'Akureyri ujula', [65.6798, -18.1003], { tag: MAIN }), 3, '16:00', '18:00'),
    ]),
    day(4, 4, '2031-06-05', 'Húsavík · vaalad', [
      visit(place(16, 'Vaalaretk Húsavíkist', [66.0463, -17.3445], { tag: MAIN }), 0, '10:00', '13:00'),
      visit(place(17, 'Kiirpaadiga Flatey saarele', [66.1637, -17.8417], { tag: BACKUP }), 1, '14:00', '16:00'),
    ]),
    day(5, 5, '2031-06-06', 'Akureyri · vaba päev', [
      visit(place(14, 'Maja Lumi kuumaveetünn', HOUSE), 0, '10:00'),
      visit(place(15, 'Hofi kultuurimaja', [65.6834, -18.0869]), 1, '13:00'),
    ]),
    day(6, 6, '2031-06-07', 'Mývatn · ring ümber järve', [
      visit(place(18, 'Goðafoss', [65.6828, -17.5502], { tag: MAIN }), 0, '10:30', '11:15'),
      visit(place(19, 'Dimmuborgir', [65.5908, -16.9117]), 1, '13:00', '14:30'),
    ]),
    day(7, 7, '2031-06-08', 'Selfoss · tagasi lõunasse', [
      visit(place(21, 'Hveragerði kasvuhooned', [63.9995, -21.1876]), 0, '13:30', '14:30'),
      visit(place(22, 'Kerið', [64.0413, -20.8851]), 1, '15:30', '16:00'),
      visit(place(23, 'Külalistemaja Tiib', GUESTHOUSE, { category: 'Hotel' }), 2, null, null, 4),
    ]),
    day(8, 8, '2031-06-09', 'Selfoss · geisrid', [
      visit(place(24, 'Strokkuri geiser', [64.3127, -20.3009], { tag: MAIN }), 0, '11:00', '12:30'),
    ]),
    day(9, 9, '2031-06-10', 'Kojulend'),
  ],
  accommodations: [
    stay(2, 5, [1, 3], 'Hotell Virmaline', HOTEL, { in: '15:00', out: '11:00', notes: 'Tuba: neljane.\nTagatisraha: 50 €.' }),
    stay(3, 9, [3, 7], 'Maja Lumi, Akureyri', HOUSE, { in: '16:00', out: '10:00', code: 'INV001X', notes: 'Parkimine: maja ees, tasuta.\nVõti: uksekoodiga kapis.' }),
    stay(4, 23, [7, 9], 'Külalistemaja Tiib', GUESTHOUSE, { in: '14:00', out: '12:00', notes: 'Tuba: kaks voodit ja diivan.\n\u26A0 Väljalend 10.06 kell 13:05. Küsi õhtul bussi aega.' }),
  ],
  reservations: [
    booking(1, 1, 'flight', 'Ateena → Keflavík', '2031-06-02T06:00', '2031-06-02T10:15', {
      at: -1, metadata: { airline: 'Näidislennud', flight_number: 'ND101', legs: [leg('ATH', 'CPH', 'ND101', '06:00', '08:20'), leg('CPH', 'KEF', 'ND202', '09:05', '10:15')] },
      ends: [end(0, 'Ateena', ATH, '2031-06-02T06:00', 'ATH'), end(1, 'Kopenhaagen', CPH, '2031-06-02T09:05', 'CPH'), end(2, 'Keflavík', KEF, '2031-06-02T10:15', 'KEF')],
    }),
    booking(2, 1, 'taxi', 'Taksoga vanalinna', '2031-06-02T11:20', '2031-06-02T12:05', { at: 0.5, ends: [end(0, 'Keflavíki lennujaam', KEF, '2031-06-02T11:20'), end(1, 'Hotell Virmaline', HOTEL, '2031-06-02T12:05')] }),
    booking(3, 2, 'ferry', 'Paadiga Viðey saarele', '2031-06-03T10:15', '2031-06-03T12:30', {
      at: -1, ends: [end(0, 'Skarfabakki kai', HARBOUR, '2031-06-03T10:15'), end(1, 'Viðey', [64.1627, -21.8506], null), end(2, 'Skarfabakki kai', HARBOUR, '2031-06-03T12:30')],
    }),
    booking(4, 3, 'flight', 'Lend Reykjavíkist Akureyrisse', '2031-06-04T09:15', '2031-06-04T10:00', {
      at: -1, code: 'INV002X', metadata: { airline: 'Näidislennud', flight_number: 'ND303' }, ends: [end(0, 'Reykjavíki linnalennujaam', RKV, '2031-06-04T09:15', 'RKV'), end(1, 'Akureyri', AEY, '2031-06-04T10:00', 'AEY')],
    }),
    booking(5, 3, 'taxi', 'Kottidega Majja Lumi', '2031-06-04T10:30', '2031-06-04T10:45', { at: -0.5, ends: [end(0, 'Akureyri lennujaam', AEY, '2031-06-04T10:30'), end(1, 'Maja Lumi', HOUSE, '2031-06-04T10:45')] }),
    booking(6, 4, 'bus', 'Buss Húsavíki', '2031-06-05T08:20', '2031-06-05T09:35', {
      at: -1, url: 'https://bus.example/husavik', ends: [end(0, 'Hof', [65.6834, -18.0869], '2031-06-05T08:20'), end(1, 'Húsavíki sadam', [66.0459, -17.3433], '2031-06-05T09:35')],
    }),
    booking(7, 7, 'flight', 'Lend Akureyrist Reykjavíki', '2031-06-08T11:00', '2031-06-08T11:45', {
      at: -1, metadata: { airline: 'Näidislennud', flight_number: 'ND404' }, ends: [end(0, 'Akureyri', AEY, '2031-06-08T11:00', 'AEY'), end(1, 'Reykjavíki linnalennujaam', RKV, '2031-06-08T11:45', 'RKV')],
    }),
    booking(8, 9, 'flight', 'Keflavík → Ateena', '2031-06-10T13:05', '2031-06-10T23:50', {
      at: 0, metadata: { airline: 'Näidislennud', flight_number: 'ND505', legs: [leg('KEF', 'CPH', 'ND505', '13:05', '18:10'), leg('CPH', 'ATH', 'ND606', '19:30', '23:50')] },
      ends: [end(0, 'Keflavík', KEF, '2031-06-10T13:05', 'KEF'), end(1, 'Kopenhaagen', CPH, '2031-06-10T19:30', 'CPH'), end(2, 'Ateena', ATH, '2031-06-10T23:50', 'ATH')],
    }),
    booking(9, 1, 'hotel', 'Hotell Virmaline', null, null, { stay: 2 }),
    booking(10, 3, 'hotel', 'Maja Lumi, Akureyri', null, null, { stay: 3, code: 'INV001X', url: 'https://www.airbnb.com/rooms/1' }),
    booking(11, 7, 'hotel', 'Külalistemaja Tiib', null, null, { stay: 4 }),
  ],
  budget: budget(
    cost(1, 'flights', 'Ateena ja Islandi lennud', 1000, { paid: true, booking: 1 }),
    cost(2, 'accommodation', 'Maja Lumi: majutus, 4 ööd', 800, { place: 9 }),
    cost(3, 'accommodation', 'Hotell Virmaline: majutus, 2 ööd', 300, { place: 5 }),
    cost(4, 'activities', 'Vaalaretk', 200, { paid: true, place: 16 }),
  ),
  todos: [todo(1, 'Dokumendid', 'Kõigil kaasas.'), todo(2, 'Ujumisriided'), todo(3, 'Viimane päev tasuta tühistada: Maja Lumi', null, '2031-05-02')],
};

/** The Isle of Mull, over: a crossing on the day the bed moves, and a day told in notes. */
export const trip2 = {
  trip: {
    id: 2, title: 'Šotimaa: Oban ja Mull', description: null,
    start_date: '2025-08-11', end_date: '2025-08-15', cover_image: '/uploads/covers/mull-kaas.jpg',
  },
  members: { owner: { email: 'member-b@example.com' }, collaborators: [] },
  days: [
    day(31, 1, '2025-08-11', 'Oban · saabumine', [visit(place(31, 'Obani külalistemaja', [56.4155, -5.4757], { category: 'Hotel' }), 0, null, null, 7)]),
    day(32, 2, '2025-08-12', 'Oban · loss ja sadam', [
      visit(place(32, 'Dunollie loss', [56.4268, -5.4838], { tag: MAIN }), 0, '10:00', '12:00'),
      visit(place(33, 'McCaigi torn', [56.4155, -5.4697]), 1, '15:00', '16:00'),
    ]),
    day(33, 3, '2025-08-13', 'Mull · praamiga saarele', [
      visit(place(34, 'Tobermory suvila', [56.6228, -6.0694], { category: 'Hotel' }), 0, null, null, 8),
      visit(place(35, 'Duarti loss', [56.4559, -5.6548], { tag: MAIN }), 1, '12:30', '14:00'),
    ]),
    day(34, 4, '2025-08-14', 'Mull · vihmane päev', [], [
      { id: 41, text: 'Akvaarium', time: 'Kell 10:30\nKrabid lasti pärast merre tagasi.', icon: null, sort_order: 0 },
      { id: 42, text: 'Supp sadamas', time: 'Kell ~13:00', icon: null, sort_order: 1 },
      { id: 43, text: 'Lauamängud', time: null, icon: null, sort_order: 2 },
    ]),
    day(35, 5, '2025-08-15', 'Kojusõit'),
  ],
  accommodations: [
    stay(7, 31, [31, 33], 'Obani külalistemaja', [56.4155, -5.4757], { in: '15:00', out: '10:00', code: 'INV003X' }),
    stay(8, 34, [33, 35], 'Tobermory suvila', [56.6228, -6.0694], { in: '16:00', out: '10:00' }),
  ],
  reservations: [
    booking(31, 33, 'ferry', 'Praam: Oban → Craignure', '2025-08-13T10:55', '2025-08-13T11:45', {
      at: -1, ends: [end(0, 'Obani sadam', [56.4117, -5.4762], '2025-08-13T10:55'), end(1, 'Craignure sadam', [56.4714, -5.7065], '2025-08-13T11:45')],
    }),
  ],
  budget: budget(cost(31, 'accommodation', 'Tobermory suvila', 240, { paid: true, place: 34 }), cost(32, 'transport', 'Praam', 60, { paid: true, booking: 31 })),
  todos: [],
};

export const overlayJson = {
  trips: [
    {
      trek: 1, id: 'island-2031', color: '#2f6f8f', heroArt: 'aurora',
      share: { slug: 'fixtureslug000000001', allowUpcoming: true, plan: true },
      party: { adults: 2, childAges: [3, 7] },
      travelers: { et: '2 täiskasvanut + 2 last', en: '2 adults + 2 children' },
      bases: [
        { id: 'reykjavik', name: 'Reykjavík', meta: 'Vanalinn, Reykjavík', stays: [2], photoKey: 'kreeta-cove' },
        { id: 'akureyri', name: 'Akureyri', stays: [3] },
        { id: 'selfoss', name: { et: 'Selfossi küla', en: 'Selfoss village' }, stays: [4] },
      ],
    },
    {
      trek: 2, id: 'mull-2025', color: '#7a4a2b', heroArt: 'tower', routeKey: 'mull-2025',
      bases: [{ id: 'oban', name: 'Oban', stays: [7] }, { id: 'tobermory', name: 'Tobermory', stays: [8] }],
    },
  ],
};
