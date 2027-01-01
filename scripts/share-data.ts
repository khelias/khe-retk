/*
 * Writes the trip documents a shared build is compiled from.
 *
 * A shared trip is one trip, on its own unguessable slug, with the planning
 * layer removed: no budget, no notes, no checklist, no stay prices, no
 * logistics or optional rows, no ticket links. One marked `share.plan` keeps
 * all of it (ADR-017). `src/data/share.ts` owns what both mean; this script is
 * the plumbing around it.
 *
 * One document per slug, each holding exactly one trip. That is the isolation
 * the per-trip slug is for: a link that gets forwarded further than intended
 * exposes the trip it was issued for and nothing else, because the bundle it
 * loads has never heard of the others.
 *
 * Each output is validated against the same schema as the source, so a pruning
 * bug (a step still naming a link that was filtered out, say) fails here rather
 * than at load in someone else's browser.
 *
 *   npm run share:data           # write output/share/<slug>/trips.json
 *   npm run share:data -- --dry  # report what would be written
 */
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { get as httpGet, type RequestOptions } from 'node:http';
import { get as httpsGet } from 'node:https';
import { SCHEMA_VERSION } from '../src/data/schema';
import { shareBlockedReason, toShareLinkTrip, withInlineRoute } from '../src/data/share';
import { readRouteFile } from './route-file';
import { planPage } from '../src/data/trek/share';
import { trekDocumentSchema } from '../src/data/trek/document';
import type { StoredTrip } from '../src/data/types';
import { validDocument } from './site-check';
import { readOverlay, sharedAsNamed } from './trek-sources';

const OUT_DIR = new URL('../output/share/', import.meta.url);
/** Outside the slugs' directory, so no copy of that directory can carry it. */
const SOURCE_FILE = new URL('../output/share-source.json', import.meta.url);

const dryRun = process.argv.slice(2).includes('--dry');

interface Answer { status: number; type: string; body: string }

/** One GET, no redirect followed. On the deploy's runner the address is the machine's own proxy,
 *  since the public one answers with a sign-in; the certificate and the host name stay the site's. */
function ask(url: URL): Promise<Answer> {
  const address = process.env.TRIPS_API_ADDRESS ?? (process.env.GITHUB_ACTIONS === 'true' ? '127.0.0.1' : undefined);
  const lookup = address === undefined ? undefined : (_host: string, options: { all?: boolean }, done: (error: null, found: unknown, family?: number) => void): void => {
    if (options.all) done(null, [{ address, family: 4 }]);
    else done(null, address, 4);
  };
  return new Promise((resolve, reject) => {
    const request = (url.protocol === 'http:' ? httpGet : httpsGet)(url, { lookup, timeout: 30_000 } as RequestOptions, (response) => {
      const chunks: Buffer[] = [];
      response.on('data', (chunk: Buffer) => chunks.push(chunk));
      response.on('end', () => {
        resolve({ status: response.statusCode ?? 0, type: response.headers['content-type'] ?? '', body: Buffer.concat(chunks).toString('utf8') });
      });
      response.on('error', reject);
    });
    request.on('timeout', () => { request.destroy(new Error('no answer in 30 s')); });
    request.on('error', reject);
  });
}

/** The trips the overlay names, from the reader on the home route (ADR-019). None are asked
 *  for while the overlay names none; once it does, anything but all of them fails the job
 *  rather than building a share from a trip as it was. */
async function trekTrips(): Promise<StoredTrip[]> {
  const named = (await readOverlay()).trips;
  if (named.length === 0) return [];
  const url = new URL('/api/trips', process.env.TRIPS_API_URL ?? 'https://trips.khe.ee');
  // The deploy restarts the reader just before this, so it gets a minute to have read them.
  let problem = '';
  for (let attempt = 0; attempt < 6; attempt += 1) {
    if (attempt > 0) await new Promise((done) => { setTimeout(done, 10_000); });
    try {
      const answer = await ask(url);
      if (answer.status !== 200 || !answer.type.startsWith('application/json')) {
        problem = `answered ${String(answer.status)} ${answer.type || 'without a type'}`;
        continue;
      }
      const answered = trekDocumentSchema.parse(JSON.parse(answer.body)).trips;
      const missing = named.filter((one) => !answered.some((trip) => trip.id === one.id)).map((one) => one.id);
      if (missing.length > 0) {
        problem = `has no ${missing.join(', ')}`;
        continue;
      }
      return sharedAsNamed(answered, named);
    } catch (error) {
      problem = error instanceof Error ? error.message : 'failed';
    }
  }
  console.error(`the reader at ${url.origin} ${problem}: shares of TREK trips cannot be built`);
  return process.exit(1);
}

const trips = await trekTrips();

const shared: { slug: string; tripId: string; document: unknown }[] = [];
const seen = new Map<string, string>();

for (const trip of trips) {
  const blocked = shareBlockedReason(trip);
  if (blocked !== null) {
    // Only worth a line when someone meant to share it: the atlas is mostly
    // trips that were never intended to leave.
    if (trip.share) console.log(`${trip.id.padEnd(22)} skipped   ${blocked}`);
    continue;
  }

  const slug = trip.share?.slug ?? '';
  const clash = seen.get(slug);
  if (clash !== undefined) {
    console.error(`slug "${slug}" is used by both ${clash} and ${trip.id}`);
    process.exit(1);
  }
  seen.set(slug, trip.id);

  // A plan goes out as the reader serves it; a look-back that names papers fails the build.
  const plan = trip.share?.plan ? planPage(trip, slug) : undefined;
  const left = Object.entries(plan?.left ?? {}).map(([kind, count]) => `${String(count)} ${kind}`);
  if (left.length > 0) console.log(`${trip.id.padEnd(22)} left out for papers: ${left.join(', ')}`);

  const document = {
    schemaVersion: SCHEMA_VERSION,
    trips: [withInlineRoute(plan?.trip ?? toShareLinkTrip(trip), readRouteFile)],
  };
  validDocument(document, `filtered ${trip.id}`);

  shared.push({ slug, tripId: trip.id, document });
  console.log(`${trip.id.padEnd(22)} shared    ${slug}${trip.share?.plan ? '  whole plan' : ''}`);
}

// Rewrite the whole directory, also when nothing is shared: a trip that stops
// being shared has to stop being deployed, and a leftover slug directory would
// quietly outlive it.
if (!dryRun) {
  await rm(OUT_DIR, { recursive: true, force: true });
  // The trips as they were read, TREK's among them, for the build's own checks to compare
  // each site with: a gitignored file, never deployed.
  await mkdir(OUT_DIR, { recursive: true });
  await writeFile(SOURCE_FILE, JSON.stringify({ schemaVersion: SCHEMA_VERSION, trips }));
}

if (shared.length === 0) {
  console.log('\nno trips are cleared for sharing');
} else if (dryRun) {
  console.log(`\ndry run, ${String(shared.length)} document(s) not written`);
} else {
  for (const { slug, document } of shared) {
    const dir = new URL(`${slug}/`, OUT_DIR);
    await mkdir(dir, { recursive: true });
    await writeFile(new URL('trips.json', dir), `${JSON.stringify(document, null, 2)}\n`);
  }
  console.log(`\nwrote ${String(shared.length)} document(s) to output/share/`);
}
