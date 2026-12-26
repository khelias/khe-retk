import { z } from 'zod';
import { tripsDocumentSchema } from '../schema';

/** What the reader answers at `/api/trips` (ADR-019): a trips document and when TREK was
 *  read, the oldest of its trips' reads. */
export const trekDocumentSchema = tripsDocumentSchema.extend({ readAt: z.iso.datetime() });

export type TrekDocument = z.infer<typeof trekDocumentSchema>;
