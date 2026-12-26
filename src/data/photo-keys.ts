import type { StoredTripsDocument } from './types';

/** Every photo key a document references: what a build from it has to carry. */
export function photoKeys(document: StoredTripsDocument): Set<string> {
  const keys = new Set<string>();
  for (const trip of document.trips) {
    if (trip.heroImageKey !== undefined) keys.add(trip.heroImageKey);
    for (const item of [...(trip.itinerary ?? []), ...(trip.stays ?? []), ...(trip.stops ?? [])]) {
      if (item.photoKey !== undefined) keys.add(item.photoKey);
    }
    for (const entry of trip.journal ?? []) for (const key of entry.photos ?? []) keys.add(key);
  }
  return keys;
}

/** The key a file in `assets/` is referenced by: its name without the
 *  directory or the extension. */
export function photoKeyOf(fileName: string): string {
  return fileName.replace(/^.*\//, '').replace(/\.[^.]+$/, '');
}
