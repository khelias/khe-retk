import demo from '../../content/demo/archive/trips.json' with { type: 'json' };
import past from './past-trips.json' with { type: 'json' };

/**
 * The atlas the tests and the browser tests read, all of it invented: the demo's trips in both
 * languages (`content/demo/archive/`), and older ones with little in them. A share's dev server
 * shows the document's first trip, so the Baltic one, which is shared, leads.
 */
const SHARES: Record<string, { slug: string; allowUpcoming?: true; plan?: true }> = {
  'baltikum-2026': { slug: 'fixtureslug000000002' },
  'rooma-2027': { slug: 'fixtureslug000000003', allowUpcoming: true, plan: true },
};
const HEROES: Record<string, string> = { 'norra-2025': 'norra-geirangerfjord', 'kreeta-2025': 'kreeta-cove' };

/** Photos where the invented trips have none: bases, beds and a day. */
const PHOTOS: Record<string, string> = {
  lillehammer: 'norra-ski-jump', geiranger: 'norra-geirangerfjord', loen: 'norra-loen-hoven', flam: 'norra-flam-railway', bergen: 'norra-bryggen',
  'scandic-lillehammer': 'norra-ski-jump', 'geirangerfjorden-cabin': 'norra-seven-sisters', 'loen-apartments': 'norra-loen-hoven', flamsbrygga: 'norra-flam-railway', 'hotel-norge': 'norra-bryggen',
  'd3-huskies': 'lapland-huskies',
};
const withPhoto = <T extends { id: string }>(item: T) => (PHOTOS[item.id] ? { ...item, photoKey: PHOTOS[item.id] } : item);

/** What the browser tests need a trip to have and the demo's trips do not: the airports a day flies
 *  through, two boat trips each from its own pier, and a day under another base's weather. */
const plane = (name: string, query: string, coords: [number, number]) => ({ name, query, coords, mode: 'plane' });
const TLL = plane('TLL', 'Tallinn Airport', [59.41455, 24.83347]);
const HEL = plane('HEL', 'Helsinki Airport', [60.31794, 24.94962]);
const FCO = plane('FCO', 'Rome Fiumicino Airport', [41.79989, 12.24624]);
const PORTS: Record<string, readonly unknown[]> = { 'd1-arrival': [TLL, HEL, FCO], 'd5-home': [FCO, HEL, TLL] };
const BOATS = [
  {
    id: 'd4-dia', time: '13:00', kind: 'optional',
    label: { et: 'Paadiga Dia saarele', en: 'By boat to Dia island' },
    place: {
      name: { et: 'Dia saar', en: 'Dia island' }, query: 'Dia island, Crete', coords: [35.4442, 25.2199], mode: 'boat',
      from: { name: { et: 'Hersonissose sadam', en: 'Hersonissos harbour' }, query: 'Hersonissos harbour', coords: [35.3199, 25.3929] },
    },
  },
  {
    id: 'd4-spinalonga', time: '16:00', kind: 'optional',
    label: { et: 'Paadiga Spinalongale', en: 'By boat to Spinalonga' },
    place: {
      name: 'Spinalonga', query: 'Spinalonga, Crete', coords: [35.2977, 25.738], mode: 'boat',
      from: { name: 'Plaka', query: 'Plaka harbour, Crete', coords: [35.2982, 25.7271] },
    },
  },
];
const withTraits = <D extends { id: string; events: readonly unknown[]; transport?: object }>(tripId: string, day: D) => ({
  ...day,
  ...(tripId === 'rooma-2027' && PORTS[day.id] && { transport: { ...day.transport, ports: PORTS[day.id] } }),
  ...(tripId === 'kreeta-2025' && day.id === 'd4-beach' && { events: [...day.events, ...BOATS] }),
  ...(tripId === 'lapland-2026' && day.id === 'd7-back-south' && { weatherStopId: 'rovaniemi' }),
});

/** A forecast page for the trip ahead, which the frozen demo leaves out. */
const withForecast = <S extends { id: string; weather: object }>(stop: S) =>
  stop.id === 'rooma' ? { ...stop, weather: { ...stop.weather, forecastUrl: 'https://www.yr.no/en/forecast/daily-table/41.8945,12.4923' } } : stop;

const order = ['baltikum-2026', 'norra-2025', 'lapland-2026', 'kreeta-2025', 'rooma-2027'];
const trips = demo.trips.toSorted((a, b) => order.indexOf(a.id) - order.indexOf(b.id)).map((trip) => ({
  ...trip,
  stops: trip.stops.map((stop) => withForecast(withPhoto(stop))),
  stays: trip.stays.map(withPhoto),
  itinerary: trip.itinerary.map((day) => withTraits(trip.id, withPhoto(day))),
  ...(SHARES[trip.id] && { share: SHARES[trip.id] }),
  ...(HEROES[trip.id] && { heroImageKey: HEROES[trip.id] }),
}));

// A trait keyed by an id the demo no longer has would vanish without a word.
const ids = new Set(trips.flatMap((trip) => [trip.id, ...[...trip.stops, ...trip.stays, ...trip.itinerary].map((item) => item.id)]));
const gone = [...Object.keys({ ...SHARES, ...HEROES, ...PHOTOS, ...PORTS }), ...order, 'd4-beach', 'd7-back-south', 'rooma'].filter((id) => !ids.has(id));
if (gone.length > 0) throw new Error(`the demo has no ${gone.join(', ')}`);

export default { schemaVersion: demo.schemaVersion, trips: [...trips, ...past.trips] };
