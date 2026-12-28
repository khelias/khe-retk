/**
 * The demo's photos (ADR-018): `content/demo/photos.json` picks each invented
 * trip's hero and day photos by file name under `content/demo/photos/`, the same
 * shape as a family's `photo-picks/`, and credits each file. Only licences that let
 * a third-party host copy the file, as the Cloudflare edge copy does (estate
 * ADR-016), are allowed. No `@/` imports, because `vite.config.ts` reads it too.
 */
import { z } from 'zod';
import { picksSchema } from './photo-picks.ts';

export const DEMO_PHOTOS = 'content/demo/photos.json';
export const DEMO_PHOTO_DIR = 'content/demo/photos/';
/** Each trip's hero again, 800 px wide under the same name, for its cover on the shelf. Made with Pillow:
 *  `resize((800, …), LANCZOS)`, `save(quality=80, optimize=True, progressive=True)`, no metadata kept. */
export const DEMO_COVER_DIR = 'content/demo/covers/';

/** The licences a demo photo may carry, by the short name Commons gives. */
export const DEMO_LICENCES = ['CC0', 'CC BY 2.0', 'CC BY 3.0', 'CC BY 4.0', 'CC BY-SA 2.0', 'CC BY-SA 3.0', 'CC BY-SA 4.0', 'Unsplash License'] as const;

const fileName = z.string().regex(/^[a-z0-9-]+\.jpg$/);
const url = z.url({ protocol: /^https$/ });

const creditSchema = z.strictObject({
  author: z.string().min(1),
  license: z.enum(DEMO_LICENCES),
  licenseUrl: url,
  source: url,
});

export type PhotoCredit = z.infer<typeof creditSchema>;

export const demoPhotosSchema = z.strictObject({
  trips: z.record(z.string(), picksSchema(fileName)),
  files: z.record(fileName, creditSchema),
});

export type DemoPhotos = z.infer<typeof demoPhotosSchema>;
