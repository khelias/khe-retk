import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { hasPhotoMetadata, writeSharePhotos } from '../scripts/share-photos';
import type { StoredTrip } from '../src/data/types';

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';

const segment = (marker: number, text = '') => [0xff, marker, 0x00, 2 + text.length, ...Buffer.from(text, 'latin1')];
const image = (...segments: number[][]) => new Uint8Array([0xff, 0xd8, ...segments.flat(), 0xff, 0xda, 0x00, 0x02, 0x00, 0xff, 0xd9]);
const icc = segment(0xe2, 'ICC_PROFILE\0');
/** As Immich sends a preview: JFIF and a colour profile. */
const clean = image(segment(0xe0), icc, segment(0xdb));

const trip = (share: StoredTrip['share']) =>
  ({ id: 'trip', share, itinerary: [{ date: '2026-05-15' }], stops: [{ id: 'riga' }] }) as unknown as StoredTrip;
const plan = trip({ slug: 'abcdefghijklmnop', plan: true });

let root: string;
const warn = vi.fn();

async function setUp(picks: object, fetched: Record<string, Uint8Array>) {
  await mkdir(join(root, 'picks'));
  await mkdir(join(root, 'dist/photos'), { recursive: true });
  await mkdir(join(root, 'out'));
  await writeFile(join(root, 'picks/trip.json'), JSON.stringify(picks));
  for (const [id, body] of Object.entries(fetched)) await writeFile(join(root, `dist/photos/${id}.jpg`), body);
}
const write = (of: StoredTrip, ci = true) =>
  writeSharePhotos(of, join(root, 'out'), { picksDir: join(root, 'picks'), fetched: join(root, 'dist'), ci, warn });

beforeEach(async () => { root = await mkdtemp(join(tmpdir(), 'share-photos-')); warn.mockClear(); });
afterEach(async () => { await rm(root, { recursive: true, force: true }); });

describe('a plan share\'s photos', () => {
  it('ship under names of their own, with no Immich id', async () => {
    await setUp({ share: true, hero: A, days: { '2026-05-15': [B, A] }, stops: { riga: B } }, { [A]: clean, [B]: clean });
    expect(await write(plan)).toEqual({ file: join(root, 'out/photos.json'), names: ['01.jpg', '02.jpg'], hasHero: true });
    expect(JSON.parse(await readFile(join(root, 'out/photos.json'), 'utf8'))).toEqual({
      trip: { hero: '01.jpg', days: { '2026-05-15': ['02.jpg', '01.jpg'] }, stops: { riga: '02.jpg' } },
    });
    expect((await readdir(join(root, 'out/photos'))).sort()).toEqual(['01.jpg', '02.jpg']);
  });

  it('stay out unless the picks are marked share', async () => {
    await setUp({ hero: A }, { [A]: clean });
    expect(await write(plan)).toBeNull();
    expect(await readdir(join(root, 'out'))).toEqual([]);
  });

  it('go when the plan is taken off the share, without stopping the deploy', async () => {
    await setUp({ share: true, hero: A }, { [A]: clean });
    expect(await write(trip({ slug: 'abcdefghijklmnop' }))).toBeNull();
    expect(warn).toHaveBeenCalledOnce();
    expect(await readdir(join(root, 'out'))).toEqual([]);
  });

  it('leave out a day and a base the trip does not have', async () => {
    await setUp({ share: true, hero: A, days: { '2026-06-01': [B] }, stops: { gone: B } }, { [A]: clean, [B]: clean });
    expect(await write(plan)).toMatchObject({ names: ['01.jpg'] });
    expect(await readdir(join(root, 'out/photos'))).toEqual(['01.jpg']);
  });

  it('leave out one that was not fetched, with its empty day', async () => {
    await setUp({ share: true, hero: A, days: { '2026-05-15': [B] }, stops: { riga: B } }, { [A]: clean });
    await write(plan);
    expect(JSON.parse(await readFile(join(root, 'out/photos.json'), 'utf8'))).toEqual({ trip: { hero: '01.jpg', days: {}, stops: {} } });
    expect(warn).toHaveBeenCalledOnce();
  });

  it('say when the hero was not fetched, so the link preview is not looked for', async () => {
    await setUp({ share: true, hero: A, days: { '2026-05-15': [B] } }, { [B]: clean });
    expect(await write(plan)).toMatchObject({ hasHero: false });
  });

  it('fail the deploy when none was fetched, and skip elsewhere', async () => {
    await setUp({ share: true, hero: A }, {});
    await expect(write(plan)).rejects.toThrow(/0 of 1/);
    expect(await write(plan, false)).toBeNull();
  });

  it('are refused when one says where it was taken', async () => {
    await setUp({ share: true, hero: A }, { [A]: image(segment(0xe0), segment(0xe1)) });
    await expect(write(plan)).rejects.toThrow(/metadata/);
  });
});

describe('hasPhotoMetadata', () => {
  it('reads the segments before the image', () => {
    expect(hasPhotoMetadata(clean)).toBe(false);
    for (const marker of [0xe1, 0xeb, 0xed, 0xfe]) expect(hasPhotoMetadata(image(segment(0xe0), segment(marker)))).toBe(true);
    expect(hasPhotoMetadata(image(segment(0xe2, 'MPF\0')))).toBe(true);
  });

  it('refuses a second picture after the first', () => {
    expect(hasPhotoMetadata(new Uint8Array([...clean, ...clean]))).toBe(true);
  });

  it('counts what it cannot read as carrying it', () => {
    expect(hasPhotoMetadata(new Uint8Array([0x89, 0x50]))).toBe(true);
    expect(hasPhotoMetadata(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04]))).toBe(true);
  });
});
