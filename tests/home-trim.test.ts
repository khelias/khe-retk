import { describe, expect, it } from 'vitest';
import {
  findHomeHits,
  findRouteHits,
  homeTrimConfig,
  isRoadRouteFile,
  readRoadRoutes,
  type HomeTrim,
} from '../scripts/home-trim';
import tripsDocument from './fixtures/atlas';
import { demoDocument } from './fixtures/demo-trip';
import { demoReadHomeHits, readDemoReads } from '../scripts/demo-reads';

/**
 * The guard behind `npm run trim:home`: nothing published may sit on top of a home - no route point,
 * no authored coordinate, no road polyline. Here it holds the demo's invented trips, which start and
 * end at public places (ADR-018); the family's part holds its own trips to it.
 *
 * The coordinate is read from `home-trim.local.json` or `HOME_TRIM`, never from the repo. Where
 * neither is set the check of the data is skipped, since a machine that cannot know where home is
 * must not report that the data is clean. The collection logic runs everywhere, against a made-up home.
 */
const config = await homeTrimConfig();
const roadRoutes = await readRoadRoutes('content/demo');
const { overlay, reads } = await readDemoReads();

describe('home trimming', () => {
  it.skipIf(config === null)('leaves nothing within the radius of home', () => {
    if (config === null) return;
    const hits = [
      ...findHomeHits(tripsDocument, config),
      ...findHomeHits(demoDocument, config).map((hit) => `demo ${hit}`),
      ...[overlay, ...reads.map(({ raw }) => raw)].flatMap((read) => demoReadHomeHits(read, config)).map((hit) => `saved read ${hit}`),
      ...roadRoutes.flatMap(({ file, line }) => findRouteHits(file, line, config)),
    ];
    expect(hits).toEqual([]);
  });

  // Without this a wrong data directory would read no polylines and pass.
  it('reads the polyline of every routed trip', () => {
    const files = roadRoutes.map(({ file }) => file);
    const keys = tripsDocument.trips.flatMap((trip) =>
      'routeKey' in trip && typeof trip.routeKey === 'string' ? [trip.routeKey] : [],
    );
    expect(keys.length).toBeGreaterThan(0);
    for (const key of keys) expect(files).toContain(`road-route-${key}.json`);
  });
});

describe('home config', () => {
  async function fromEnv(value: string) {
    const saved = process.env.HOME_TRIM;
    process.env.HOME_TRIM = value;
    try {
      return await homeTrimConfig();
    } finally {
      if (saved === undefined) delete process.env.HOME_TRIM;
      else process.env.HOME_TRIM = saved;
    }
  }

  it('reads lat,lng,radiusKm', async () => {
    expect(await fromEnv('12.5, 65.25, 2')).toEqual({ coords: [12.5, 65.25], radiusKm: 2 });
  });

  it('fails on a value it cannot use instead of skipping the guard', async () => {
    for (const value of ['12.5,65.25', '12.5,65.25,0', '12.5,,2', 'a,b,c', '12.5,65.25,-1', '95,65.25,2', '12.5x,65.25,2']) {
      await expect(fromEnv(value), value).rejects.toThrow(/not a usable home/);
    }
  });
});

describe('home hit collection', () => {
  const home: HomeTrim = { coords: [12.3456, 65.4321], radiusKm: 1 };
  const near = [12.3461, 65.4325] as const;
  const far = [13.5, 66.5] as const;

  const fixture = {
    schemaVersion: 1,
    trips: [
      {
        id: 'fixture',
        coords: far,
        stops: [
          { id: 'a', coords: far },
          { id: 'b', coords: near },
          {
            id: 'c',
            coords: far,
            weather: { forecastUrl: `https://x.test/?lat=${String(near[0])}&lon=${String(near[1])}` },
          },
        ],
        stays: [
          { id: 'bed', coords: near, mapQuery: 'Somewhere far' },
          { id: 'text', mapQuery: `${String(near[0])},${String(near[1])}` },
          { id: 'fine', mapQuery: `${String(far[0])}, ${String(far[1])}` },
        ],
        itinerary: [
          { id: 'd1', events: [{ id: 's1', label: 'x', place: { query: 'q', coords: far } }] },
          { id: 'd2', events: [{ id: 's2', label: 'y' }, { id: 's3', label: 'z', place: { query: 'q', coords: near } }] },
        ],
        routeCoordinates: [near, far, far, near, near],
      },
    ],
  };

  it('reads where a leg starts and the ports a day passes', () => {
    const legs = {
      trips: [
        {
          id: 'legs',
          itinerary: [
            {
              id: 'd1',
              events: [{ id: 's1', label: 'x', place: { query: 'q', coords: far, from: { query: 'p', coords: near } } }],
              transport: { title: 't', rows: [], ports: [{ query: 'a', coords: far }, { query: 'b', coords: near }] },
            },
          ],
        },
      ],
    };
    expect(findHomeHits(legs, home)).toEqual([
      'legs itinerary[0].events[0].place.from.coords',
      'legs itinerary[0].transport.ports[1].coords',
    ]);
  });

  it('names each hit by trip and path', () => {
    expect(findHomeHits(fixture, home)).toEqual([
      'fixture stops[1].coords',
      'fixture stops[2].weather.forecastUrl',
      'fixture stays[0].coords',
      'fixture stays[1].mapQuery',
      'fixture itinerary[1].events[1].place.coords',
      'fixture routeCoordinates: 3 of 5 points',
    ]);
  });

  it('never repeats the coordinate it found', () => {
    const labels = [
      ...findHomeHits(fixture, home),
      ...findRouteHits('road-route-x.json', [near, far], home),
    ].join('\n');
    for (const digits of ['12.34', '3456', '3461', '65.43', '4321', '4325']) {
      expect(labels).not.toContain(digits);
    }
  });

  it('counts polyline points per file', () => {
    expect(findRouteHits('road-route-x.json', [far, near, far, near, far], home)).toEqual([
      'road-route-x.json: 2 of 5 points',
    ]);
    expect(findRouteHits('road-route-x.json', [far, far], home)).toEqual([]);
  });

  it('reads polylines, not their day spans', () => {
    expect(isRoadRouteFile('road-route-a.json')).toBe(true);
    expect(isRoadRouteFile('road-route-a.days.json')).toBe(false);
    expect(isRoadRouteFile('empty-route.json')).toBe(false);
  });
});
