import { describe, expect, it } from 'vitest';
import { tripsDocumentSchema } from '../src/data/schema';
import tripsDocument from './fixtures/atlas';
import type { StoredTripsDocument } from '../src/data/types';
import { t } from '../src/lib/i18n';
import { supportedLocales } from '../src/lib/locale';
import { tripPlaces } from '../src/lib/trip-helpers';
import { demoDocument } from './fixtures/demo-trip';

const documents: [string, StoredTripsDocument][] = [
  ['the atlas', tripsDocumentSchema.parse(tripsDocument)],
  ['the demo', demoDocument],
];

describe('tripPlaces', () => {
  const trip = { title: { et: 'Horvaatia: Split', en: 'Croatia: Split' }, shortTitle: { et: 'Horvaatia', en: 'Croatia' } };

  it('gives the places after the country, per language', () => {
    expect(tripPlaces(trip, 'et')).toBe('Split');
    expect(tripPlaces(trip, 'en')).toBe('Split');
  });

  it('gives nothing for a known place alone', () => {
    expect(tripPlaces({ title: 'Sitsiilia', shortTitle: 'Sitsiilia' }, 'et')).toBeUndefined();
  });
});

// AGENTS.md, "Naming a trip".
describe.each(documents)('the trip names of %s', (_, { trips }) => {
  it.each(supportedLocales)('are a known place, or a country and one to three places (%s)', (locale) => {
    trips.forEach((trip) => {
      const title = t(trip.title, locale);
      const places = tripPlaces(trip, locale);
      if (places === undefined) expect(title, trip.id).toBe(t(trip.shortTitle, locale));
      else expect(places.split(/, | ja | and /).length, trip.id).toBeLessThanOrEqual(3);
    });
  });

  it.each(supportedLocales)('hold no year and no word for a trip (%s)', (locale) => {
    trips.forEach((trip) => {
      expect(t(trip.title, locale), trip.id).not.toMatch(/\d{4}|\b(reis|ring|trip|loop|tour)\b/i);
    });
  });

  it('differ within a year', () => {
    const named = trips.map((trip) => `${trip.startDate.slice(0, 4)} ${t(trip.title, 'et')}`);
    expect(named.filter((name, i) => named.indexOf(name) !== i)).toEqual([]);
  });
});
