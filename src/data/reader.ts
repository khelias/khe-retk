import { trekDocumentSchema, type TrekDocument } from './trek/document';
import { SAVED_HEADER, TRIPS_PATH } from './trek/paths';

/** How long the atlas waits for the reader before it shows what it was built with: no trips, in
 *  the atlas. The installed app's worker answers sooner, from its saved copy. */
const WAIT_MS = 5_000;

export interface TrekAnswer {
  document: TrekDocument;
  /** From the copy kept on this device, not from the reader just now. */
  saved: boolean;
}

/** TREK's trips from the reader (ADR-019), or `undefined` when it gives none: no reader
 *  here, no network, Access's sign-in in the way, or a shape this build does not know. */
export async function fetchTrek(get: typeof fetch = fetch): Promise<TrekAnswer | undefined> {
  return fetchDocument(TRIPS_PATH, get);
}

/** A plan share's trip, live (ADR-017, ADR-019): `trip.json` beside the page, which the landing
 *  server answers from the reader. Where there is none, as on the edge copy, the share shows what
 *  it was built with. */
export async function fetchShared(base: string, get: typeof fetch = fetch): Promise<TrekAnswer | undefined> {
  return fetchDocument(`${base}trip.json`, get);
}

async function fetchDocument(path: string, get: typeof fetch): Promise<TrekAnswer | undefined> {
  try {
    // No `accept` header: where there is no reader the page itself must answer this
    // address, as nginx and the dev server do for any request, not a 404.
    const response = await get(path, { signal: AbortSignal.timeout(WAIT_MS) });
    if (!response.ok || !response.headers.get('content-type')?.startsWith('application/json')) return undefined;
    const parsed = trekDocumentSchema.safeParse(await response.json());
    if (!parsed.success) console.warn('trips: the reader answered a shape this build does not know');
    return parsed.data && { document: parsed.data, saved: response.headers.has(SAVED_HEADER) };
  } catch {
    return undefined;
  }
}
