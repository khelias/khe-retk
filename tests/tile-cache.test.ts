import { describe, expect, it } from 'vitest';
import { isBasemapFile, overCap, readSizedUrl, sizedUrl, tileKey } from '../install/tile-cache';
import { TILE_ORIGIN as HOST } from '../src/lib/offline';

describe('tileKey', () => {
  it('leaves the planet date out, so a tile outlives the next planet', () => {
    const older = tileKey(new URL(`${HOST}/planet/20261120_001001_pt/5/18/9.pbf`));
    const newer = tileKey(new URL(`${HOST}/planet/20261127_080022_pt/5/18/9.pbf`));
    expect(older).toBe(`${HOST}/planet/5/18/9.pbf`);
    expect(newer).toBe(older);
  });

  it('is null for everything that is not a vector tile', () => {
    for (const path of ['/planet', '/styles/positron', '/fonts/Noto%20Sans%20Regular/0-255.pbf', '/natural_earth/ne2sr/2/2/1.png']) {
      expect(tileKey(new URL(`${HOST}${path}`))).toBeNull();
    }
  });
});

describe('isBasemapFile', () => {
  it('takes what a map cannot start without', () => {
    for (const path of ['/styles/dark', '/planet', '/fonts/Noto%20Sans%20Bold/256-511.pbf', '/sprites/ofm_f384/ofm@2x.png']) {
      expect(isBasemapFile(new URL(`${HOST}${path}`))).toBe(true);
    }
  });

  it('leaves tiles and unknown paths alone', () => {
    for (const path of ['/planet/20261127_080022_pt/5/18/9.pbf', '/natural_earth/ne2sr/2/2/1.png', '/']) {
      expect(isBasemapFile(new URL(`${HOST}${path}`))).toBe(false);
    }
  });
});

describe('the size in a stored address', () => {
  it('reads back what was written', () => {
    const key = `${HOST}/planet/5/18/9.pbf`;
    expect(readSizedUrl(sizedUrl(key, 48213))).toEqual({ key, bytes: 48213 });
  });
});

describe('overCap', () => {
  const sizes = new Map([['oldest', 40], ['middle', 40], ['newest', 40]]);

  it('removes nothing while everything fits', () => {
    expect(overCap(sizes, 120)).toEqual([]);
  });

  it('removes the oldest first, and only as many as it takes', () => {
    expect(overCap(sizes, 119)).toEqual([['oldest', 40]]);
    expect(overCap(sizes, 40)).toEqual([['oldest', 40], ['middle', 40]]);
  });
});
