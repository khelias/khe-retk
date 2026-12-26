/*
 * A plan share's own photos (ADR-017 point 1). A picks file marked `share` puts its
 * photos on the trip's share site: the files `npm run photos` fetched into
 * `dist/photos/` are copied beside the share's document under names of their own,
 * since an Immich id must not ship, and `vite.config.ts` bundles them from there.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { photoPath, photoPicksSchema, pickIds, type PhotoPicks } from '../src/data/photo-picks';
import type { StoredTrip } from '../src/data/types';
import { familyPath } from './family';

/** The picks with every id renamed, and an id without a name left out. */
function renamePicks(picks: PhotoPicks, names: ReadonlyMap<string, string>): PhotoPicks {
  const days = Object.entries(picks.days)
    .map(([date, ids]) => [date, ids.flatMap((id) => names.get(id) ?? [])] as const)
    .filter(([, files]) => files.length > 0);
  const stops = Object.entries(picks.stops).flatMap(([stop, id]) => {
    const file = names.get(id);
    return file === undefined ? [] : [[stop, file] as const];
  });
  return { hero: picks.hero && names.get(picks.hero), days: Object.fromEntries(days), stops: Object.fromEntries(stops) };
}

const ICC = 'ICC_PROFILE\0';

/** Whether a JPEG may carry more than its picture, such as where and when it was taken. Only JFIF
 *  and a colour profile pass: any other APPn segment, a comment, and bytes after the picture's end
 *  count, and so does what cannot be read. */
export function hasPhotoMetadata(jpeg: Uint8Array): boolean {
  if (jpeg[0] !== 0xff || jpeg[1] !== 0xd8) return true;
  let at = 2;
  while (at + 3 < jpeg.length) {
    if (jpeg[at] !== 0xff) return true;
    const marker = jpeg[at + 1] ?? 0;
    if (marker === 0xda) {
      // In the picture's data an 0xff is escaped, so the first end marker is the end.
      const end = jpeg.findIndex((byte, index) => index > at && byte === 0xff && jpeg[index + 1] === 0xd9);
      return end !== jpeg.length - 2;
    }
    const isIcc = marker === 0xe2 && String.fromCharCode(...jpeg.subarray(at + 4, at + 4 + ICC.length)) === ICC;
    if (marker === 0xfe || (marker > 0xe0 && marker <= 0xef && !isIcc)) return true;
    at += 2 + ((jpeg[at + 2] ?? 0) << 8) + (jpeg[at + 3] ?? 0);
  }
  return true;
}

/** The trip's picks when they are marked `share`, without a day or base the trip no longer has:
 *  no page shows those, and the file would still ship. `null` when there are none to share. */
async function sharedPicks(trip: StoredTrip, picksDir: string, warn: (message: string) => void): Promise<PhotoPicks | null> {
  const text = await readFile(`${picksDir}/${trip.id}.json`, 'utf8').catch(() => null);
  if (text === null) return null;
  const picks = photoPicksSchema.parse(JSON.parse(text));
  if (picks.share !== true) return null;
  if (trip.share?.plan !== true) {
    // Not an error: taking `plan` off must still deploy, or the old site stays up with its photos.
    warn(`${trip.id}: its picks are marked share, but a share without share.plan draws no photos`);
    return null;
  }
  const dates = new Set(trip.itinerary?.map((day) => day.date));
  const stops = new Set(trip.stops?.map((stop) => stop.id));
  return {
    ...picks,
    days: Object.fromEntries(Object.entries(picks.days).filter(([date]) => dates.has(date))),
    stops: Object.fromEntries(Object.entries(picks.stops).filter(([stop]) => stops.has(stop))),
  };
}

/**
 * Writes `photos/<n>.jpg` and `photos.json` (the picks by trip id) into the share's folder,
 * and returns that file, the photos' names and whether the hero is one, or `null` for a trip that shares no photos. A photo that was
 * not fetched is left out; with none at all it fails under `CI` and skips elsewhere.
 */
export async function writeSharePhotos(
  trip: StoredTrip,
  dir: string,
  { picksDir = familyPath('photo-picks'), fetched = 'dist', ci = Boolean(process.env.CI), warn = console.warn } = {},
): Promise<{ file: string; names: string[]; hasHero: boolean } | null> {
  const picks = await sharedPicks(trip, picksDir, warn);
  if (picks === null) return null;
  await mkdir(`${dir}/photos`, { recursive: true });
  const names = new Map<string, string>();
  const ids = pickIds([picks]);
  for (const id of ids) {
    const jpeg = await readFile(`${fetched}/${photoPath(id)}`).catch(() => null);
    if (jpeg === null) continue;
    if (hasPhotoMetadata(jpeg)) throw new Error(`${trip.id}: photo ${id} carries metadata, which may say where it was taken`);
    const name = `${String(names.size + 1).padStart(2, '0')}.jpg`;
    await writeFile(`${dir}/photos/${name}`, jpeg);
    names.set(id, name);
  }
  if (names.size < ids.length) {
    const message = `${trip.id}: ${String(names.size)} of ${String(ids.length)} shared photos are in ${fetched}/photos/`;
    if (names.size === 0 && ci) throw new Error(message);
    warn(message);
  }
  if (names.size === 0) return null;
  const file = `${dir}/photos.json`;
  const shared = renamePicks(picks, names);
  await writeFile(file, `${JSON.stringify({ [trip.id]: shared }, null, 2)}\n`);
  return { file, names: [...names.values()], hasHero: shared.hero !== undefined };
}
