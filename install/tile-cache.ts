// The rules of the map tile cache, apart from the worker so they can be tested alone.

/** What the viewed map areas may take on a device. */
export const TILE_CAP_BYTES = 100 * 1024 * 1024;

const TILE_PATH = /^\/planet\/[^/]+\/(\d+\/\d+\/\d+\.pbf)$/;
const BASEMAP_FILE = /^\/(?:styles\/[^/]+|planet|fonts\/.+|sprites\/.+)$/;

/**
 * The cache key of a vector tile, or null for any other address. The planet's date is left
 * out: the host moves it every few days, and a tile saved under last week's date must still
 * answer when the device is offline and holds this week's style.
 */
export function tileKey(url: URL): string | null {
  const tile = TILE_PATH.exec(url.pathname)?.[1];
  return tile === undefined ? null : `${url.origin}/planet/${tile}`;
}

/** The style, TileJSON, fonts and sprites: a small fixed set the map cannot start without. */
export const isBasemapFile = (url: URL): boolean => BASEMAP_FILE.test(url.pathname);

/**
 * A tile is stored under its key with its size in the address, so the sizes of the whole
 * cache can be read from `cache.keys()` without opening a single response.
 */
export const sizedUrl = (key: string, bytes: number): string => `${key}?bytes=${String(bytes)}`;

export function readSizedUrl(address: string): { key: string; bytes: number } {
  const url = new URL(address);
  return { key: `${url.origin}${url.pathname}`, bytes: Number(url.searchParams.get('bytes')) };
}

/** The entries to remove, oldest first, for `sizes` (in the order saved) to fit under `cap`. */
export function overCap(sizes: ReadonlyMap<string, number>, cap: number): [string, number][] {
  let total = 0;
  for (const bytes of sizes.values()) total += bytes;
  const remove: [string, number][] = [];
  for (const [key, bytes] of sizes) {
    if (total <= cap) break;
    remove.push([key, bytes]);
    total -= bytes;
  }
  return remove;
}
