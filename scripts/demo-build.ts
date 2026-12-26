/*
 * Builds the public demo at khe.ee/trips/ (ADR-018), and checks what came out.
 *
 * The document comes from `npm run demo:data`: the invented trips of
 * `content/demo/`, planning data and all, as the atlas shows them. The bundle
 * is compiled with `VITE_DEMO_BUILD=1` under the `/trips/` base, which keeps
 * the shelf and every view of the trip page but drops the worker, the
 * manifest and the sign-in line, and freezes the clock. A copy of
 * `index.html` is written at each trip's every view and day, so a reload on
 * the static host answers there.
 *
 * The demo carries planning data on purpose, and it must carry nothing of any real family's. That
 * is not checked here, since the check needs the private data itself: the family's own repo searches
 * this repo and the built demo for it before either is published (ADR-018 point 5). Checked here are
 * a point within the home radius, where one is configured, an asset outside the base, a file under `photos/`,
 * a manifest or service worker, and a head that still reads as the private atlas. It writes no `robots.txt`: a
 * crawler that may not fetch the page never sees its `noindex` (ADR-018 point 6).
 *
 *   npm run demo:build
 */
import { copyFile, mkdir, readFile } from 'node:fs/promises';
import { tripsDocumentSchema } from '../src/data/schema';
import { demoHead } from '../src/data/share-head';
import { tripViewPaths } from '../src/retk/routes';
import { findHomeHits, findRouteHits, homeTrimConfig, readRoadRoutes } from './home-trim';
import { installFilesIn, npm, photoFilesIn, publicHeadProblems, viteBuild } from './site-check';
import { demoReadHomeHits, readDemoReads } from './demo-reads';

const BASE = '/trips/';
const DIR = 'output/demo';
const SITE = `${DIR}/site`;
const NOINDEX = '<meta name="robots" content="noindex, nofollow" />';
const HEAD = demoHead();

await npm('run', 'demo:data');
const raw: unknown = JSON.parse(await readFile(`${DIR}/trips.json`, 'utf8'));
const demo = tripsDocumentSchema.parse(raw);

await viteBuild(['--base', BASE, '--outDir', SITE, '--emptyOutDir'], {
  ...process.env,
  TRIPS_DATA: `${DIR}/trips.json`,
  VITE_DEMO_BUILD: '1',
});

const problems: string[] = [];

// Invented trips start and end at public places, never at a home.
const home = await homeTrimConfig();
if (home === null) {
  console.warn('no home coordinate (home-trim.local.json or HOME_TRIM): no home to check against');
} else {
  problems.push(...findHomeHits(raw, home).map((hit) => `at home: ${hit}`));
  const { overlay, reads } = await readDemoReads();
  problems.push(...[overlay, ...reads.map(({ raw: read }) => read)].flatMap((read) => demoReadHomeHits(read, home)).map((hit) => `at home: saved read ${hit}`));
  for (const { file, line } of await readRoadRoutes(DIR)) {
    problems.push(...findRouteHits(file, line, home).map((hit) => `at home: ${hit}`));
  }
}

const html = await readFile(`${SITE}/index.html`, 'utf8');
problems.push(...publicHeadProblems(html, BASE), ...(await installFilesIn(SITE)), ...(await photoFilesIn(SITE)));
for (const tag of [`<title>${HEAD.title}</title>`, ...HEAD.tags.split('\n').map((line) => line.trim())]) {
  if (!html.includes(tag)) problems.push(`head: missing ${tag}`);
}
if (!html.includes(NOINDEX)) problems.push('head: noindex is gone');
if (html.includes('Private Travel Atlas')) problems.push('head: still reads as the private atlas');

// After the checks, which would only read the same page again in each copy.
const views = demo.trips.flatMap(tripViewPaths);
for (const view of views) {
  await mkdir(`${SITE}/${view}`, { recursive: true });
  await copyFile(`${SITE}/index.html`, `${SITE}/${view}/index.html`);
}

console.log(
  `${String(demo.trips.length)} invented trip(s), ${String(views.length)} view pages: ${problems.length === 0 ? 'ok' : 'WRONG'}`,
);
for (const problem of problems) console.error(`  ${problem}`);
if (problems.length > 0) {
  console.error('\nthe demo site is not fit to publish');
  process.exit(1);
}
console.log(`built ${SITE}`);
