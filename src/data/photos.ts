import { photoPicks } from '@/data/assets';
import { publicPhotos } from '@/data/public-photo-urls';
import type { Trip } from './types';
import type { PhotoCredit } from './demo-photos';
import { photoPath, photoPicksSchema } from './photo-picks';

/** A trip's photos as the page shows them: the hero, up to three a day by
 *  ISO date and one of a base by its stop's id, as addresses, and the credits of the demo's licensed files. */
export interface TripPhotos {
  hero?: string;
  /** The hero at 800 px, for a cover on the shelf; the demo has one. */
  cover?: string;
  days: Readonly<Record<string, readonly string[]>>;
  stops?: Readonly<Record<string, string>>;
  credits: readonly PhotoCredit[];
}

/** A picked photo's address in the atlas, where the deploy writes it. */
export const photoUrl = (id: string): string => `${import.meta.env.BASE_URL}${photoPath(id)}`;

/**
 * The photos by trip id. The atlas's are the family's picks (ADR-010 point 2):
 * read from its `photo-picks/` into the bundle, and the photos themselves
 * fetched by the deploy into `/photos/`. The demo's are its licensed files
 * (ADR-018), a plan share's the picks marked `share`, as files under other names
 * (ADR-017 point 1); another share has none. The flags are tested here, not imported
 * from `build-mode.ts`, so a share or demo build folds the picks away and
 * carries no pick id; their builds check for one. The checked photo endpoint
 * replaces this seam.
 */
const files: Record<string, unknown> =
  import.meta.env.VITE_SHARE_BUILD === '1' || import.meta.env.VITE_DEMO_BUILD === '1'
    ? {}
    : photoPicks;

const picks: ReadonlyMap<string, TripPhotos> = new Map([
  ...Object.entries(files).map(([trip, data]): [string, TripPhotos] => {
    const pick = photoPicksSchema.parse(data);
    return [
      trip,
      {
        ...(pick.hero ? { hero: photoUrl(pick.hero) } : {}),
        days: Object.fromEntries(Object.entries(pick.days).map(([date, ids]) => [date, ids.map(photoUrl)])),
        stops: Object.fromEntries(Object.entries(pick.stops).map(([stop, id]) => [stop, photoUrl(id)])),
        credits: [],
      },
    ];
  }),
  ...Object.entries(publicPhotos),
]);

/** The trip with its own photos where its pages draw a stock one: the hero over
 *  Päevad, a day's first photo on its day view and Täna, and at a base the one
 *  picked for it, which shows the place and not what was eaten there. A stock photo stays where none was picked. The
 *  demo's licensed photos take the same places (ADR-018). */
export function withTripPhotos(trip: Trip, photos: TripPhotos | undefined): Trip {
  if (!photos) return trip;
  const itinerary = trip.itinerary?.map((day) => {
    const own = day.date ? photos.days[day.date]?.[0] : undefined;
    return own ? { ...day, photo: own } : day;
  });
  return {
    ...trip,
    heroImage: photos.hero ?? trip.heroImage,
    itinerary,
    stops: trip.stops?.map((stop) => {
      const own = photos.stops?.[stop.id];
      return own ? { ...stop, photo: own } : stop;
    }),
  };
}

let picksPromise: Promise<ReadonlyMap<string, TripPhotos>> | null = null;

/** The photos by trip id, empty in a share without photos; a stable promise for `use()`. */
export function loadPhotoPicks(): Promise<ReadonlyMap<string, TripPhotos>> {
  picksPromise ??= Promise.resolve(picks);
  return picksPromise;
}
