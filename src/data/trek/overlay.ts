import { z } from 'zod';
import {
  colorSchema, coords, entityId, heroArtSchema, noteCard, partySchema, shareConfigSchema, textSchema, tripStat,
} from '../schema';

/**
 * What TREK has no place for, one entry per TREK trip (ADR-019): the trip's
 * address id, share settings, travellers, colour and cover drawing, and the
 * names and photos of its bases (and of the places that are a base for a day). The photo picks stay in
 * the family's `photo-picks/`, joined by the ids kept here; a restored trip's real
 * road trace is a `routeKey` of its `roads/`. Private data, deployed
 * beside the reader and never in an image.
 */
const base = z.strictObject({
  /** The stop's id: the photo picks and links keep naming it. */
  id: entityId,
  name: textSchema,
  /** A stay's place line, when not the base's name. */
  meta: textSchema.optional(),
  /** TREK accommodation ids of the stays at this base. */
  stays: z.array(z.number().int()).min(1).optional(),
  /** A base for a day with no night: TREK place ids tagged `Päevabaas`. It keeps its own id for the picks. */
  places: z.array(z.number().int()).min(1).optional(),
  photoKey: z.string().optional(),
  coords: coords.optional(),
}).refine((one) => (one.stays === undefined) !== (one.places === undefined), {
  message: 'a base names its stays or its places, one of them',
});

export const overlayTripSchema = z.strictObject({
  trek: z.number().int().min(1),
  id: entityId,
  share: shareConfigSchema.optional(),
  party: partySchema.optional(),
  color: colorSchema.optional(),
  /** Where the shelf puts a trip TREK holds no stay or place of (a trip with no days). */
  coords: coords.optional(),
  heroArt: heroArtSchema.optional(),
  heroImageKey: z.string().optional(),
  season: textSchema.optional(),
  subtitle: textSchema.optional(),
  region: textSchema.optional(),
  travelers: textSchema.optional(),
  transportChip: textSchema.optional(),
  routeKey: z.string().optional(),
  /** The nights abroad, where TREK's end date counts a night in the air. */
  nights: z.number().int().min(0).optional(),
  /** The look-back's authored figures, which TREK has no place for. */
  stats: z.array(tripStat).optional(),
  /** Until each trip's content is entered in TREK (the conventions of docs/trek.md): the notes and the budget's footnote. TREK's own win. */
  notes: z.array(noteCard).optional(),
  budgetNote: textSchema.optional(),
  bases: z.array(base).default([]),
});

export const overlaySchema = z
  .strictObject({ trips: z.array(overlayTripSchema) })
  .superRefine((overlay, context) => {
    for (const key of ['trek', 'id'] as const) {
      const seen = new Set<string | number>();
      overlay.trips.forEach((trip, index) => {
        if (seen.has(trip[key])) {
          context.addIssue({ code: 'custom', path: ['trips', index, key], message: `duplicate ${key} ${String(trip[key])}` });
        }
        seen.add(trip[key]);
      });
    }
  });

export type OverlayTrip = z.infer<typeof overlayTripSchema>;
export type Overlay = z.infer<typeof overlaySchema>;
export type OverlayBase = OverlayTrip['bases'][number];

