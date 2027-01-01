import { withoutPapers, type LeftOut } from '../papers';
import { toShareLinkTrip } from '../share';
import type { StoredTrip } from '../types';
import { isTrekPicture, shareAddress } from './paths';

/**
 * A TREK trip as a share shows it (ADR-017, ADR-019), after the share filter: no key that
 * names an address behind the atlas's reader. A place's or a cover's upload gets the share's own address, which the
 * reader serves for that share only; the hero is left to the drawn cover, and a
 * photo from Immich is left out. The journal is never on a plan share, which its page and its
 * reader's answer agree on.
 */
export function forShare(trip: StoredTrip, slug: string): StoredTrip {
  const key = (value: string | undefined): string | undefined =>
    value !== undefined && isTrekPicture(value) ? shareAddress(slug, value) : value;
  const photos = <T extends { photoKey?: string }>(rows: readonly T[] | undefined): T[] | undefined =>
    rows?.map((row) => ({ ...row, photoKey: key(row.photoKey) }));
  const { heroImageKey, ...rest } = trip;
  return JSON.parse(
    JSON.stringify({
      ...rest,
      journal: undefined,
      heroImageKey: heroImageKey !== undefined && isTrekPicture(heroImageKey) ? undefined : heroImageKey,
      itinerary: photos(trip.itinerary),
      stays: photos(trip.stays),
      stops: photos(trip.stops),
    }),
  ) as StoredTrip;
}

/** A plan share's trip, as the build writes it and the reader serves it: filtered, on the share's
 *  own addresses, and without what names someone's papers. */
export function planPage(trip: StoredTrip, slug: string): { trip: StoredTrip; left: LeftOut } {
  return withoutPapers(forShare(toShareLinkTrip(trip), slug));
}
