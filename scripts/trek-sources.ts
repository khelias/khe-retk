/*
 * What the scripts read of the family's part (ADR-019): the reader's overlay, which names the
 * trips that are TREK's, the archive of what they were before, and TREK's trips themselves where the reader's answer
 * has been saved to a file and `TREK_DOCUMENT` names it.
 */
import { readFile } from 'node:fs/promises';
import { trekDocumentSchema, type TrekDocument } from '../src/data/trek/document';
import { storedTripSchema } from '../src/data/schema';
import { fromTrek } from '../src/data/trek/map';
import { overlaySchema, type Overlay } from '../src/data/trek/overlay';
import { trekReadSchema } from '../src/data/trek/read';
import type { StoredTrip, StoredTripsDocument } from '../src/data/types';
import { familyPath } from './family';

/** The trips that have left `trips.json` for TREK, as they were when they left. */
export async function readMovedTrips(file = familyPath('archive/moved-trips.json')): Promise<StoredTripsDocument['trips']> {
  const document = JSON.parse(await readFile(file, 'utf8')) as Pick<StoredTripsDocument, 'trips'>;
  return document.trips;
}

export async function readOverlay(file = familyPath('trek-overlay.json')): Promise<Overlay> {
  return overlaySchema.parse(JSON.parse(await readFile(file, 'utf8')) as unknown);
}

/** The saved answer of `/api/trips`, or `undefined` when none is named. A named one that
 *  cannot be read is an error: a check must not pass for want of its input. */
export async function readTrekDocument(file = process.env.TREK_DOCUMENT): Promise<TrekDocument | undefined> {
  if (!file) return undefined;
  return trekDocumentSchema.parse(JSON.parse(await readFile(file, 'utf8')) as unknown);
}

/** Each saved read as the reader maps it, with the overlay's entry for it; a read the overlay does not name is left out. */
export function mapReads(reads: readonly unknown[], overlay: Overlay, today: string): StoredTrip[] {
  return reads.flatMap((raw) => {
    const read = trekReadSchema.parse(raw);
    const entry = overlay.trips.find((one) => one.trek === read.trip.id);
    return entry ? [storedTripSchema.parse(fromTrek(read, entry, today))] : [];
  });
}

/** The trips the overlay names, shared as the overlay beside the build says. The reader's answer may
 *  still carry the overlay before it, and a share withdrawn since must not be built again. */
export function sharedAsNamed(answered: readonly StoredTrip[], named: Overlay['trips']): StoredTrip[] {
  return answered.flatMap((trip) => {
    const entry = named.find((one) => one.id === trip.id);
    return entry ? [{ ...trip, share: entry.share }] : [];
  });
}
