import { describe, expect, it } from 'vitest';
import { storedTripSchema } from '../src/data/schema';
import { fromTrek } from '../src/data/trek/map';
import { overlaySchema } from '../src/data/trek/overlay';
import { shareAddress, sharePicture } from '../src/data/trek/paths';
import { trekReadSchema } from '../src/data/trek/read';
import { forShare } from '../src/data/trek/share';
import { overlayJson, trip1 } from './fixtures/trek';

const SLUG = 'fixtureslug000000001';
const IMMICH = '/api/trek/immich/1b4e28ba-2fa1-11d2-883f-0016d3cca427';
const trip = fromTrek(trekReadSchema.parse(trip1), overlaySchema.parse(overlayJson).trips[0]!, '2026-12-16');

describe('a TREK trip on a share', () => {
  const shared = forShare(
    {
      ...trip,
      journal: [{ id: 'j1', date: '2026-12-01', title: 'A', story: 'Words', photos: [IMMICH] }],
      heroImageKey: '/api/trek/uploads/covers/c.jpg',
      stays: trip.stays?.map((stay) => ({ ...stay, photoKey: IMMICH })) },
    SLUG,
  );
  const text = JSON.stringify(shared);

  it('keeps no address behind the reader', () => {
    expect(text).not.toContain('/api/trek');
    expect(shared.heroImageKey).toBeUndefined();
    expect(shared.journal).toBeUndefined();
    expect(shared.stays?.every((stay) => stay.photoKey === undefined)).toBe(true);
    expect(storedTripSchema.safeParse(shared).error?.issues).toBeUndefined();
  });

  it('gives a place picture the share’s own address, which names it back', () => {
    const keys = (shared.itinerary ?? []).flatMap((day) => day.photoKey ?? []);
    expect(keys.length).toBeGreaterThan(0);
    for (const key of keys) expect(sharePicture(key)?.slug, key).toBe(SLUG);
    expect(shareAddress(SLUG, '/api/trek/uploads/places/a.jpg')).toBe(`/r/${SLUG}/t/p-a.jpg`);
    expect(sharePicture(`/r/${SLUG}/t/c-a.jpg`)?.upload).toBe('/uploads/covers/a.jpg');
  });

  it('refuses a name that is no upload', () => {
    for (const key of ['/api/trek/uploads/files/a.jpg', '/api/trek/uploads/places/../a.jpg', IMMICH, '/uploads/places/a.jpg']) {
      expect(shareAddress(SLUG, key), key).toBeUndefined();
    }
    for (const path of [`/r/${SLUG}/t/x-a.jpg`, `/r/${SLUG}/t/p-..`, `/r/short/t/p-a.jpg`, `/r/${SLUG}/t/p-a/b.jpg`]) {
      expect(sharePicture(path), path).toBeUndefined();
    }
  });
});
