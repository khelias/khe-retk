import { z } from 'zod';
import { PHOTO_ID } from './photo-id';

export { PHOTO_ID };

const photoId = z.string().regex(PHOTO_ID);

/** A trip's picks of photos named by `id`: a hero and one to three a day by ISO
 *  date, the first the large one, none twice in a day, and for a base (by its
 *  stop's id) the photo that shows the place. The atlas names Immich
 *  assets, the demo its own files (`demo-photos.ts`). */
export function picksSchema(id: z.ZodString) {
  const dayPhotos = z
    .array(id)
    .min(1)
    .max(3)
    .refine((ids) => new Set(ids).size === ids.length, 'a photo twice in one day');
  return z.strictObject({
    hero: id.optional(),
    days: z.record(z.string().regex(/^\d{4}-\d{2}-\d{2}$/), dayPhotos).default({}),
    stops: z.record(z.string(), id).default({}),
  });
}

/** `photo-picks/<trip>.json` of the family's part: a hero, one to three photos a day by ISO date, and a photo of each base. */
export const photoPicksSchema = picksSchema(photoId).extend({
  /** The photos also go on the trip's plan share, for whoever has the link (ADR-017 point 1). */
  share: z.literal(true).optional(),
});

export type PhotoPicks = z.infer<typeof photoPicksSchema>;

/** Every id the picks name, once each: the hero, the days in order, then the bases. */
export function pickIds(picks: Iterable<{ hero?: string; days: Record<string, string[]>; stops?: Record<string, string> }>): string[] {
  const ids = new Set<string>();
  for (const pick of picks) {
    if (pick.hero) ids.add(pick.hero);
    for (const day of Object.values(pick.days)) for (const id of day) ids.add(id);
    for (const id of Object.values(pick.stops ?? {})) ids.add(id);
  }
  return [...ids];
}

/** Where the atlas serves a picked photo; `npm run photos` writes it there. */
export const photoPath = (id: string): string => `photos/${id}.jpg`;
