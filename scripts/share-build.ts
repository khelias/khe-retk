/*
 * Builds one static site per shared trip, and checks what came out.
 *
 * Each slug gets its own bundle from its own single-trip document, compiled
 * with `VITE_SHARE_BUILD=1` so the app drops the atlas and the links to other
 * trips: someone sent a link to one trip should land on that trip, not on
 * a browsable index of the family's travel.
 *
 * A trip marked `share.plan` is built with `VITE_SHARE_PLAN=1` too: the trip
 * page itself, with a copy of `index.html` at each view's path, so a static
 * server answers a reload there (ADR-017).
 *
 * The check afterwards is the part worth having, and it deliberately does not
 * consult the filter's output for what should be gone. It reads the planning
 * fields straight off the source trip, then greps the built site for them. A
 * check that asked the filtered document what was dropped would have nothing to
 * look for the day the filter stops filtering - which is exactly the day it
 * needs to speak up. It also greps for other trips' titles, which catches
 * another trip's data, such as its road polyline, riding along in the bundle.
 * A plan site carries the planning fields on purpose, so it skips that half and
 * checks instead that they are all there, the budget's total in the built
 * bytes; the other trips and the picks' Immich ids must still be absent. Its
 * photos, when its picks are marked `share`, ship under names of their own
 * (`share-photos.ts`).
 *
 * It then checks the static `<head>`: the trip's own title and summary, an
 * `og:image` that points at a file the site actually carries, and none of the
 * atlas's generic wording, which is what a link preview would otherwise show.
 *
 * `SHARE_BASE_URL` (e.g. `https://khe.ee/r/`, trailing slash required) says
 * where the sites are served. Its path plus the slug becomes each build's Vite
 * base, so `index.html` loads `/r/<slug>/assets/...`, and it makes the
 * `og:image` absolute as `<base><slug>/assets/...`; scrapers such as WhatsApp
 * drop a relative one. Without it a site is built for a host root.
 *
 *   npm run share:build
 *   SHARE_BASE_URL=https://khe.ee/r/ npm run share:build
 */
import { access, copyFile, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { paperWords, withoutPapers } from '../src/data/papers';
import { tripsDocumentSchema } from '../src/data/schema';
import { shareHead } from '../src/data/share-head';
import type { StoredTrip } from '../src/data/types';
import { planViewPaths } from '../src/retk/routes';
import { writeSharePhotos } from './share-photos';
import {
  ROBOTS,
  droppedPlanning,
  installFilesIn,
  photoPicksIn,
  npm,
  otherTripProse,
  planningFieldsLeft,
  publicHeadProblems,
  siteText,
  texts,
  viteBuild,
} from './site-check';

/** What the static head should say for this trip, and what it gets wrong. */
async function headProblems(
  site: string,
  trip: StoredTrip,
  hasHero: boolean,
  siteUrl: string,
  base: string,
): Promise<string[]> {
  const html = await readFile(`${site}/index.html`, 'utf8');
  const expected = shareHead(trip, undefined);
  const wanted = [`<title>${expected.title}</title>`, ...expected.tags.split('\n').map((tag) => tag.trim())];
  const problems = wanted
    .filter((tag) => !html.includes(tag))
    .map((tag) => `missing: ${tag}`);
  if (html.includes('Private Travel Atlas')) problems.push('still carries the atlas title');

  problems.push(...publicHeadProblems(html, base));

  if (hasHero) {
    const image = /<meta property="og:image" content="([^"]*)"/.exec(html)?.[1];
    if (image === undefined) problems.push('no og:image although the trip has a hero photo');
    else if (!image.startsWith(siteUrl)) problems.push(`og:image not under ${siteUrl}: ${image}`);
    else {
      const file = `${site}/${image.slice(siteUrl.length)}`;
      if (!(await access(file).then(() => true, () => false))) {
        problems.push(`og:image points at a missing file: ${image}`);
      }
    }
  }
  return problems;
}

const baseUrl = process.env.SHARE_BASE_URL;
if (baseUrl !== undefined && !baseUrl.endsWith('/')) {
  console.error(`SHARE_BASE_URL must end in "/": ${baseUrl}`);
  process.exit(1);
}

await npm('run', 'share:data');
await npm('run', 'typecheck');

// `share:data` writes no directory at all when nothing is cleared for sharing,
// which is the normal state of this repository and must not fail the deploy.
const slugs = (await readdir('output/share', { withFileTypes: true }).catch(() => []))
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name);

if (slugs.length === 0) {
  console.log('no trips are cleared for sharing');
  process.exit(0);
}

// The trips `share:data` read, TREK's with trips.json's, which each site is checked against.
const source = tripsDocumentSchema.parse(JSON.parse(await readFile('output/share-source.json', 'utf8')));

let failed = false;

for (const slug of slugs) {
  const dir = `output/share/${slug}`;
  const site = `${dir}/site`;
  const shared = tripsDocumentSchema.parse(JSON.parse(await readFile(`${dir}/trips.json`, 'utf8')));
  const trip = shared.trips[0];
  if (trip === undefined) throw new Error(`${slug}: empty document`);

  const original = source.trips.find((candidate) => candidate.id === trip.id);
  if (original === undefined) throw new Error(`${slug}: ${trip.id} is not among the trips read`);
  const plan = original.share?.plan === true;

  const siteUrl = baseUrl === undefined ? '/' : `${baseUrl}${slug}/`;
  const base = baseUrl === undefined ? '/' : `${new URL(baseUrl).pathname}${slug}/`;
  const photos = await writeSharePhotos(original, dir);
  await viteBuild(['--base', base, '--outDir', site, '--emptyOutDir'], {
    ...process.env,
    TRIPS_DATA: `${dir}/trips.json`,
    VITE_SHARE_BUILD: '1',
    VITE_SHARE_PLAN: plan ? '1' : '',
    SHARE_PHOTOS: photos?.file ?? '',
    ...(baseUrl === undefined ? {} : { SHARE_SITE_URL: siteUrl }),
  });
  await writeFile(`${site}/robots.txt`, ROBOTS);

  const dropped = plan ? [] : droppedPlanning(original);
  const others = otherTripProse(source, trip);

  const text = await siteText(site);
  const leaked = [
    ...(plan ? [] : planningFieldsLeft(trip).map((field) => `planning field ${field}`)),
    ...dropped.filter((value) => text.includes(value)),
    ...paperWords(trip).map((word) => `papers: ${word}`),
  ];
  const foreign = others.filter((value) => text.includes(value));
  // A plan site must hold what the other kind must not: every planning field the
  // source trip has, and, where the budget has a total, that total in the bytes.
  const assets = await readdir(`${site}/assets`);
  const shipped = plan ? planningFieldsLeft(trip) : [];
  const total = plan ? original.budget?.find((row) => row.total)?.amount : undefined;
  const missing = [
    ...(plan ? planningFieldsLeft(withoutPapers(original).trip).filter((field) => !shipped.includes(field)) : []).map((field) => `planning field ${field}`),
    ...(photos?.names ?? [])
      .filter((name) => !assets.some((file) => file.startsWith(name.replace('.jpg', '-')) && file.endsWith('.jpg')))
      .map((name) => `own photo ${name}`),
    ...(total ? texts(total).filter((value) => !text.includes(value)).map((value) => `budget total ${value}`) : []),
  ];
  const head = [...(await headProblems(site, trip, trip.heroImageKey !== undefined || photos?.hasHero === true, siteUrl, base)), ...(await installFilesIn(site)), ...(await photoPicksIn(site))];

  // After the checks, which would only read the same page again in each copy.
  const views = plan ? planViewPaths(trip) : [];
  for (const view of views) {
    await mkdir(`${site}/${view}`, { recursive: true });
    await copyFile(`${site}/index.html`, `${site}/${view}/index.html`);
  }

  const status = leaked.length > 0 || foreign.length > 0 ? 'LEAKED' : missing.length > 0 ? 'NO PLAN' : 'clean';
  const checked = plan
    ? `whole plan, ${String(views.length)} view copies${photos === null ? '' : `, ${String(photos.names.length)} own photos`}`
    : `${String(dropped.length)} dropped strings checked`;
  console.log(
    `${slug.padEnd(20)} ${trip.id.padEnd(20)} ${status}  ` +
      `${checked}, head ${head.length === 0 ? 'ok' : 'WRONG'}`,
  );
  for (const value of leaked.slice(0, 5)) console.error(`  still present: ${value.slice(0, 80)}`);
  for (const value of foreign.slice(0, 5)) console.error(`  other trip: ${value.slice(0, 80)}`);
  for (const value of missing.slice(0, 5)) console.error(`  not in the site: ${value}`);
  for (const problem of head) console.error(`  head ${problem}`);
  if (status !== 'clean' || head.length > 0) failed = true;
}

if (failed) {
  console.error('\na shared site carries what it must not, lacks its plan, or has a wrong link preview');
  process.exit(1);
}
console.log(`\n${String(slugs.length)} site(s) built and checked`);
