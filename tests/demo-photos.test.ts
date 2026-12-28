import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DEMO_COVER_DIR, DEMO_PHOTOS, DEMO_PHOTO_DIR, demoPhotosSchema } from '../src/data/demo-photos';
import { pickIds } from '../src/data/photo-picks';
import { demoDocument } from './fixtures/demo-trip';

/** A JPEG's width and the application segments it carries (APP1 is Exif or XMP). */
function jpegInfo(bytes: Uint8Array): { width: number; apps: number[] } {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) throw new Error('not a JPEG');
  const apps: number[] = [];
  let at = 2;
  while (at + 4 <= bytes.length && bytes[at] === 0xff) {
    const marker = bytes[at + 1] ?? 0;
    const length = ((bytes[at + 2] ?? 0) << 8) | (bytes[at + 3] ?? 0);
    if (marker >= 0xe1 && marker <= 0xef) apps.push(marker - 0xe0);
    // A start of frame: baseline, extended or progressive.
    if (marker >= 0xc0 && marker <= 0xc2) return { width: ((bytes[at + 7] ?? 0) << 8) | (bytes[at + 8] ?? 0), apps };
    at += 2 + length;
  }
  throw new Error('no frame header');
}

const raw: unknown = JSON.parse(readFileSync(DEMO_PHOTOS, 'utf8'));
const photos = demoPhotosSchema.parse(raw);
const files = readdirSync(DEMO_PHOTO_DIR);

describe('the demo photos (ADR-018)', () => {
  it('credit every file with author, an allowed licence, its text and the source', () => {
    expect(Object.keys(photos.files).sort()).toEqual([...files].sort());
    for (const trip of Object.values(photos.trips)) {
      for (const file of pickIds([trip])) expect(photos.files[file], file).toBeDefined();
    }
  });

  it('refuse a photo without full credits or with another licence', () => {
    const [name, credit] = Object.entries(photos.files)[0] ?? [];
    if (name === undefined || credit === undefined) throw new Error('no demo photo');
    expect(demoPhotosSchema.safeParse({ ...photos, files: { [name]: { ...credit, author: undefined } } }).success).toBe(false);
    expect(demoPhotosSchema.safeParse({ ...photos, files: { [name]: { ...credit, license: 'CC BY-NC 4.0' } } }).success).toBe(false);
    expect(demoPhotosSchema.safeParse({ ...photos, files: { [name]: { ...credit, source: 'http://example.com/' } } }).success).toBe(false);
  });

  it('are at most 1600 px wide and carry no Exif or other application data', () => {
    for (const file of files) {
      const { width, apps } = jpegInfo(readFileSync(`${DEMO_PHOTO_DIR}${file}`));
      expect(width, file).toBeLessThanOrEqual(1600);
      expect(apps, file).toEqual([]);
    }
  });

  it('has every hero again at 800 px for the shelf, and no other', () => {
    const covers = readdirSync(DEMO_COVER_DIR);
    expect(covers.sort()).toEqual(Object.values(photos.trips).flatMap(({ hero }) => hero ?? []).sort());
    for (const file of covers) expect(jpegInfo(readFileSync(`${DEMO_COVER_DIR}${file}`)), file).toEqual({ width: 800, apps: [] });
  });

  it('the parser finds an Exif segment where there is one', () => {
    const exif = Uint8Array.from([0xff, 0xd8, 0xff, 0xe1, 0x00, 0x04, 0x45, 0x78, 0xff, 0xc0, 0x00, 0x08, 0x08, 0x00, 0x10, 0x06, 0x40]);
    expect(jpegInfo(exif)).toEqual({ width: 1600, apps: [1] });
  });

  it('name only invented trips and their days', () => {
    for (const [tripId, picks] of Object.entries(photos.trips)) {
      const trip = demoDocument.trips.find((candidate) => candidate.id === tripId);
      expect(trip, tripId).toBeDefined();
      const dates = new Set(trip?.itinerary?.map((day) => day.date));
      for (const date of Object.keys(picks.days)) expect(dates.has(date), `${tripId} ${date}`).toBe(true);
    }
  });
});
