import { mkdtemp, readFile, readdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { PhotoFetchError, fetchPhotos, readPickIds } from '../scripts/photos';

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';

const jpeg = () => new Response(new Uint8Array([0xff, 0xd8, 0xff]), { headers: { 'content-type': 'image/jpeg' } });

async function outDir(): Promise<URL> {
  return pathToFileURL(`${await mkdtemp(join(tmpdir(), 'photos-'))}/`);
}

describe('npm run photos', () => {
  it('saves each preview under its id, asking with the key and refusing a redirect', async () => {
    const dir = await outDir();
    const get = vi.fn(() => Promise.resolve(jpeg()));
    const saved = await fetchPhotos({ ids: [A, B], base: 'https://immich.test', key: 'k', outDir: dir, fetch: get });
    expect(saved).toEqual([A, B]);
    expect(get).toHaveBeenCalledWith(
      `https://immich.test/api/assets/${A}/thumbnail?size=preview`,
      expect.objectContaining({ headers: expect.objectContaining({ 'x-api-key': 'k' }) as unknown, redirect: 'error' }),
    );
    expect((await readdir(new URL('photos/', dir))).sort()).toEqual([`${A}.jpg`, `${B}.jpg`]);
    expect([...(await readFile(new URL(`photos/${A}.jpg`, dir)))]).toEqual([0xff, 0xd8, 0xff]);
  });

  it('leaves out a missing photo with a warning', async () => {
    const warn = vi.fn();
    const get = (url: string) => Promise.resolve(url.includes(A) ? new Response('', { status: 400 }) : jpeg());
    const saved = await fetchPhotos({ ids: [A, B], base: 'https://immich.test', key: 'k', outDir: await outDir(), fetch: get, warn });
    expect(saved).toEqual([B]);
    expect(warn).toHaveBeenCalledOnce();
  });

  it.each([
    ['refuses the key', () => Promise.resolve(new Response('', { status: 401 })), /refuses the key/],
    ['does not answer', () => Promise.reject(new TypeError('fetch failed')), /does not answer/],
    ['fails on its side', () => Promise.resolve(new Response('', { status: 502 })), /HTTP 502/],
    ['sends no JPEG', () => Promise.resolve(new Response('<html>', { headers: { 'content-type': 'text/html' } })), /not a JPEG/],
    ['sends no photo at all', () => Promise.resolve(new Response('', { status: 404 })), /no photo arrived/],
  ])('fails when Immich %s', async (_, get, message) => {
    await expect(
      fetchPhotos({ ids: [A], base: 'https://immich.test', key: 'k', outDir: await outDir(), fetch: get, warn: () => undefined }),
    ).rejects.toThrow(message);
  });

  it('refuses an id that is not an asset id before asking', async () => {
    const get = vi.fn(() => Promise.resolve(jpeg()));
    await expect(fetchPhotos({ ids: ['../x'], base: 'https://immich.test', key: 'k', outDir: await outDir(), fetch: get })).rejects.toThrow(
      PhotoFetchError,
    );
    expect(get).not.toHaveBeenCalled();
  });

  it('reads every pick id once', async () => {
    const picks = await outDir();
    await writeFile(new URL('one.json', picks), JSON.stringify({ hero: A, days: { '2026-05-15': [B, A] } }));
    await writeFile(new URL('two.json', picks), JSON.stringify({ days: { '2026-06-15': [B] } }));
    expect(await readPickIds(picks)).toEqual([A, B]);
  });
});
