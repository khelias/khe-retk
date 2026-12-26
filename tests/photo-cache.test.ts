import { describe, expect, it } from 'vitest';
import { PHOTO_CAP_BYTES, isPhotoPath, keepablePhoto } from '../install/photo-cache';
import { overCap } from '../install/tile-cache';

const ID = '11111111-1111-4111-8111-111111111111';

describe('the photo cache', () => {
  it('takes only a picked photo by its asset id', () => {
    expect(isPhotoPath(`/photos/${ID}.jpg`)).toBe(true);
    for (const path of ['/photos/', `/photos/${ID}.png`, '/photos/../sw.js', `/assets/${ID}.jpg`, `/photos/x/${ID}.jpg`]) {
      expect(isPhotoPath(path)).toBe(false);
    }
  });

  it('keeps an image from the server, never a sign-in page or a redirect', () => {
    const image = new Response('x', { headers: { 'content-type': 'image/jpeg' } });
    Object.defineProperty(image, 'type', { value: 'basic' });
    expect(keepablePhoto(image)).toBe(true);
    const page = new Response('<html>', { headers: { 'content-type': 'text/html' } });
    Object.defineProperty(page, 'type', { value: 'basic' });
    expect(keepablePhoto(page)).toBe(false);
    const opaque = new Response('x', { headers: { 'content-type': 'image/jpeg' } });
    Object.defineProperty(opaque, 'type', { value: 'opaque' });
    expect(keepablePhoto(opaque)).toBe(false);
    const missing = new Response('', { status: 404, headers: { 'content-type': 'image/jpeg' } });
    Object.defineProperty(missing, 'type', { value: 'basic' });
    expect(keepablePhoto(missing)).toBe(false);
  });

  it('drops the oldest photos once the viewed ones pass the cap', () => {
    const preview = 700 * 1024;
    const viewed = 200;
    const sizes = new Map(Array.from({ length: viewed }, (_, i) => [`p${String(i)}`, preview] as [string, number]));
    const removed = overCap(sizes, PHOTO_CAP_BYTES);
    expect(removed[0]?.[0]).toBe('p0');
    expect((viewed - removed.length) * preview).toBeLessThanOrEqual(PHOTO_CAP_BYTES);
    expect((viewed + 1 - removed.length) * preview).toBeGreaterThan(PHOTO_CAP_BYTES);
  });
});
