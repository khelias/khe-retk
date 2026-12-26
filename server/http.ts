/* The reader's addresses and its health check; anything else is a 404. A plan share's two
 * addresses are public through the landing's nginx, so they are limited. */
import type { IncomingMessage, ServerResponse } from 'node:http';
import { TRIPS_PATH } from '../src/data/trek/paths';
import type { Reader } from './reader';

/** Requests a minute to a plan share's addresses, all slugs together: a page is one document and
 *  a few pictures, and what is asked beyond it is not a visitor. */
const SHARE_PER_MINUTE = 1200;
const SHARE_JSON = /^\/share\/([a-z0-9]{16,64})\.json$/;
const SHARE_PICTURE = /^\/share\/([a-z0-9]{16,64})\/t\/([pc]-[A-Za-z0-9][A-Za-z0-9._-]*)$/;

export function handler(reader: Reader, log: (message: string) => void, now: () => number = Date.now) {
  let window = { start: 0, count: 0 };
  const limited = (): boolean => {
    if (now() - window.start >= 60_000) window = { start: now(), count: 0 };
    window.count += 1;
    return window.count > SHARE_PER_MINUTE;
  };
  return (request: IncomingMessage, response: ServerResponse): void => {
    const answer = (status: number, headers: Record<string, string>, body?: string | Uint8Array): void => {
      response.writeHead(status, { 'x-content-type-options': 'nosniff', 'cache-control': 'no-store', ...headers });
      response.end(body);
    };
    void (async () => {
      if (request.method !== 'GET' && request.method !== 'HEAD') return answer(405, { allow: 'GET, HEAD' });
      // As sent, never decoded or normalised: what is served is matched whole.
      const path = request.url ?? '';
      if (path === '/healthz') return answer(200, { 'content-type': 'text/plain' }, 'ok');
      if (path === TRIPS_PATH) {
        const document = await reader.document();
        if (!document) return answer(503, {});
        return answer(200, { 'content-type': 'application/json; charset=utf-8' }, JSON.stringify(document));
      }
      const page = SHARE_JSON.exec(path)?.[1];
      const picture = SHARE_PICTURE.exec(path);
      if (page ?? picture) {
        if (limited()) return answer(429, { 'retry-after': '60' });
        if (page) {
          const shared = await reader.share(page);
          if (!shared) return answer(404, {});
          return answer(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=60' }, JSON.stringify(shared));
        }
        const shown = picture?.[1] && picture[2] ? await reader.shareImage(picture[1], picture[2]) : undefined;
        if (!shown) return answer(404, {});
        return answer(200, { 'content-type': shown.type, 'cache-control': 'public, max-age=3600' }, shown.body);
      }
      const image = await reader.image(path);
      if (!image) return answer(404, {});
      return answer(200, { 'content-type': image.type, 'cache-control': 'private, max-age=604800' }, image.body);
    })().catch((error: unknown) => {
      log(`request: ${error instanceof Error ? error.message : 'failed'}`);
      if (!response.headersSent) answer(502, {});
      else response.end();
    });
  };
}
