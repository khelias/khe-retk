/*
 * The reader's process (ADR-019), one file in a stock Node image. Configured by the
 * environment; it refuses to start without the home it must leave out. It stops when its own
 * file is replaced by a deploy, and Docker starts the new one.
 */
import { watchFile } from 'node:fs';
import { createServer } from 'node:http';
import { setTimeout as sleep } from 'node:timers/promises';
import { homeTrimConfig } from '../scripts/home-trim';
import { handler } from './http';
import { createReader } from './reader';

const log = (message: string): void => { console.log(message); };

function need(name: string): string {
  const value = process.env[name];
  if (!value) {
    console.error(`${name} is needed`);
    process.exit(1);
  }
  return value;
}

need('HOME_TRIM');
const home = await homeTrimConfig();
if (!home) process.exit(1);

const immichKey = process.env.IMMICH_API_KEY;
const immichUrl = process.env.IMMICH_URL;
const reader = createReader(
  {
    overlayFile: need('OVERLAY_FILE'),
    cacheDir: need('CACHE_DIR'),
    home,
    trek: {
      url: need('TREK_URL'),
      resource: need('TREK_RESOURCE'),
      clientId: need('TREK_CLIENT_ID'),
      clientSecret: need('TREK_CLIENT_SECRET'),
    },
    immich: immichKey && immichUrl ? { url: immichUrl, key: immichKey } : undefined,
  },
  { get: fetch, sleep: (ms) => sleep(ms), now: Date.now, log },
);

const server = createServer(handler(reader, log));
server.listen(Number(process.env.PORT ?? 8080), () => {
  const address = server.address();
  log(`reader: listening on ${String(typeof address === 'object' ? address?.port : address)}`);
});

const own = process.argv[1];
if (own) {
  watchFile(own, { interval: 5_000 }, (current, previous) => {
    if (current.mtimeMs !== previous.mtimeMs && current.size > 0) {
      log('reader: a new build, stopping');
      process.exit(0);
    }
  });
}
for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.on(signal, () => { server.close(() => process.exit(0)); server.closeAllConnections(); });
}
