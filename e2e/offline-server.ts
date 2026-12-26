// Serves the production atlas as khe-homelab's nginx does, and can play Cloudflare Access in
// front of it: POST /__e2e sets what the network answers, so a spec exercises the worker's real
// fetches instead of a stub inside the browser.
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer, type ServerResponse } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { SCHEMA_VERSION } from '../src/data/schema';
import { fromTrek } from '../src/data/trek/map';
import { overlaySchema } from '../src/data/trek/overlay';
import { trekReadSchema } from '../src/data/trek/read';
import { overlayJson, trip1 } from '../tests/fixtures/trek';
import { LOGIN_TEXT, OPEN_NETWORK, TREK_READ_AT, TREK_TITLE, type NetworkState } from './offline-network';

const root = resolve('output/e2e/atlas');
const port = Number(process.env.PORT ?? 5193);
let state = OPEN_NETWORK;

const entry = overlaySchema.parse(overlayJson).trips[0]!;
/** What the reader answers: TREK's invented trip to Iceland, beside the bundled ones. */
const READER_ANSWER = JSON.stringify({
  schemaVersion: SCHEMA_VERSION,
  readAt: TREK_READ_AT,
  trips: [{ ...fromTrek(trekReadSchema.parse(trip1), entry, '2026-12-16'), title: TREK_TITLE, shortTitle: TREK_TITLE }],
});

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
};

function send(response: ServerResponse, status: number, type: string, body: string): void {
  response.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  response.end(body);
}

createServer((request, response) => {
  const { pathname } = new URL(request.url ?? '/', 'http://127.0.0.1');
  if (pathname === '/__e2e') {
    if (request.method !== 'POST') return send(response, 200, 'application/json', JSON.stringify(state));
    let body = '';
    request.on('data', (chunk: Buffer) => { body += chunk.toString(); });
    request.on('end', () => {
      state = { ...state, ...(JSON.parse(body) as Partial<NetworkState>) };
      send(response, 200, 'application/json', JSON.stringify(state));
    });
    return undefined;
  }
  if (pathname === '/__login') return send(response, 200, 'text/html; charset=utf-8', `<h1>${LOGIN_TEXT}</h1>`);
  if (state.access === 'down') return void request.socket.destroy();
  if (state.access === 'block') return send(response, 403, 'text/html; charset=utf-8', '<h1>Forbidden</h1>');
  // Access turns everything away, or the trips call alone.
  if (state.access === 'redirect' || (pathname === '/api/trips' && state.reader === 'redirect')) {
    // Another origin, as Access's own login host is.
    response.writeHead(302, { Location: `http://localhost:${String(port)}/__login` });
    return void response.end();
  }
  if (pathname === '/api/trips' && state.reader === 'down') return send(response, 502, 'text/html; charset=utf-8', '<h1>Bad gateway</h1>');
  if (pathname === '/api/trips' && state.reader === 'on') return send(response, 200, 'application/json; charset=utf-8', READER_ANSWER);
  if (pathname.startsWith('/api/trek/') && state.reader === 'on') {
    response.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=604800' });
    createReadStream('e2e/fixtures/photo.jpg').pipe(response);
    return undefined;
  }
  if (pathname === '/sw.js' && state.worker !== null) return send(response, 200, 'text/javascript', state.worker);
  let file = normalize(join(root, pathname));
  if (file !== root && !file.startsWith(root + sep)) return send(response, 404, 'text/plain', 'not found');
  const exists = existsSync(file) && statSync(file).isFile();
  if (!exists && (pathname === '/sw.js' || pathname.startsWith('/assets/'))) return send(response, 404, 'text/plain', 'not found');
  if (!exists) file = join(root, 'index.html');
  response.writeHead(200, {
    'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream',
    'Cache-Control': pathname.startsWith('/assets/') ? 'private, max-age=31536000, immutable' : 'no-cache',
  });
  createReadStream(file).pipe(response);
  return undefined;
}).listen(port, '127.0.0.1');
