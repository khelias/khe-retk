/*
 * `npm run audit:content`: the content bar over `content-status.json` (see
 * "Restoring a past trip" in docs/trek.md).
 */
import { readFile } from 'node:fs/promises';
import { z } from 'zod';
import { auditContent, contentStatusSchema } from './content-bar';
import { familyDir, familyPath } from './family';
import { validDocument } from './site-check';
import { readOverlay, readTrekDocument } from './trek-sources';

function invalid(why: string): never {
  console.error(`content-status.json is not valid:\n${why}`);
  process.exit(1);
}

if (familyDir() === undefined) {
  console.log('no family part here: no trips to audit');
  process.exit(0);
}

let raw: unknown;
try {
  raw = JSON.parse(await readFile(familyPath('content-status.json'), 'utf8'));
} catch (error) {
  invalid(String(error));
}
const status = contentStatusSchema.safeParse(raw);
if (!status.success) invalid(z.prettifyError(status.error));
// A trip the reader's overlay names is TREK's: there, and edited there.
const moved = (await readOverlay()).trips.map((trip) => trip.id);
const source = validDocument(JSON.parse(await readFile(familyPath('archive/trips.json'), 'utf8')), 'archive/trips.json');
const here = new Set(source.trips.map((trip) => trip.id));
// Held to the bar where the reader's answer is at hand, and counted as unchecked where not.
const trek = (await readTrekDocument())?.trips.filter((trip) => !here.has(trip.id)) ?? [];
const document = { ...source, trips: [...source.trips, ...trek] };
const { problems, progress } = auditContent(document, status.data, moved);
const checked = new Set(document.trips.map((trip) => trip.id));
const unchecked = status.data.done.filter((id) => moved.includes(id) && !checked.has(id)).length;

for (const problem of problems) console.error(problem);
console.log(unchecked ? `${progress}, ${String(unchecked)} of them in TREK and not checked here` : progress);
if (problems.length > 0) process.exit(1);
