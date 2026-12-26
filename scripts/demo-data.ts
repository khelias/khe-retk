/*
 * Writes the document the public demo at khe.ee/trips/ is built from: the invented TREK answers of
 * `content/demo/trek/` mapped by the reader's own `fromTrek`, with the weather saved beside them and
 * the road files the trips read (ADR-018). It needs no network and no TREK: a stop with no saved
 * weather stops it. It validates the document against the atlas's schema and refuses a photo key,
 * a live forecast link, a booking code or a member's address.
 *
 *   npm run demo:data           # write output/demo/
 *   npm run demo:data -- --dry  # report what would be written
 */
import { copyFile, mkdir, writeFile } from 'node:fs/promises';
import { DEMO_READS, DEMO_ROADS, demoDocumentProblems, demoRouteFiles } from '../src/data/demo';
import { loadDemoDocument } from './demo-reads';
import { validDocument } from './site-check';

const ROOT = new URL('../', import.meta.url);
const ROADS = new URL(`${DEMO_ROADS}/`, ROOT);
const OUT_DIR = new URL('output/demo/', ROOT);

const dryRun = process.argv.slice(2).includes('--dry');

const loaded = await loadDemoDocument();
const document = validDocument(loaded.document, DEMO_READS);
const problems = [...loaded.problems, ...demoDocumentProblems(document)];
if (problems.length > 0) {
  console.error(`${DEMO_READS} cannot be the demo:\n  ${problems.join('\n  ')}`);
  process.exit(1);
}

const roads = demoRouteFiles(document);
console.log(`${String(document.trips.length)} invented trip(s), ${String(roads.length)} road file(s)`);
if (dryRun) {
  console.log('dry run, output/demo/ not written');
} else {
  await mkdir(OUT_DIR, { recursive: true });
  await writeFile(new URL('trips.json', OUT_DIR), `${JSON.stringify(document, null, 2)}\n`);
  for (const file of roads) await copyFile(new URL(file, ROADS), new URL(file, OUT_DIR));
  console.log('wrote output/demo/');
}
