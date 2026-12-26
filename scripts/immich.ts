import type { Get } from './weather';

/** An asset's preview from Immich, asked with a read-only key: the deploy's photos and the
 *  reader's both come this way. */
export function immichPreview(base: string, id: string, key: string, get: Get, timeoutMs: number): Promise<Response> {
  const root = new URL(base.endsWith('/') ? base : `${base}/`);
  return get(new URL(`api/assets/${id}/thumbnail?size=preview`, root).href, {
    headers: { 'x-api-key': key, accept: 'image/jpeg' },
    // A redirect would carry the key to another address.
    redirect: 'error',
    signal: AbortSignal.timeout(timeoutMs),
  });
}
