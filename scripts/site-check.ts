/*
 * What `share-build.ts` and `demo-build.ts` both check in a built site: the
 * planning fields read straight off the source trip, other trips' prose, and
 * where `index.html` loads its assets from.
 */
import { execFile } from 'node:child_process';
import { readFile, readdir } from 'node:fs/promises';
import { promisify } from 'node:util';
import { z } from 'zod';
import { tripsDocumentSchema } from '../src/data/schema';
import { CONSENT_BANNER_PATH, CONSENT_BANNER_TAG } from '../src/lib/consent-head';
import { eateryIds, hasEventRoles, isRemembered } from '../src/lib/trip-helpers';
import type { StoredTrip, StoredTripsDocument } from '../src/data/types';
import { readPickIds } from './photos';

const run = promisify(execFile);

// Windows has npm and npx only as `.cmd` shims, which cannot be spawned without a shell, so
// both tools start through node. `npm_execpath` is unset outside an npm script.
export function npm(...args: string[]) {
  const cli = process.env.npm_execpath;
  return cli ? run(process.execPath, [cli, ...args]) : run('npm', args);
}

export function viteBuild(args: string[], env: NodeJS.ProcessEnv) {
  return run(process.execPath, ['node_modules/vite/bin/vite.js', 'build', ...args], { env });
}

/** `document` validated against the schema, or the process ends with why. A
 *  generated document goes through JSON first, as the bundle will read it. */
export function validDocument(document: unknown, label: string): StoredTripsDocument {
  const result = tripsDocumentSchema.safeParse(JSON.parse(JSON.stringify(document)) as unknown);
  if (!result.success) {
    console.error(`${label} is not valid:\n${z.prettifyError(result.error)}`);
    process.exit(1);
  }
  return result.data;
}

/** Crawlers must not index a link whose only protection is not being guessed. */
export const ROBOTS = 'User-agent: *\nDisallow: /\n';

/** Every string leaf, which is where authored content ends up regardless of the
 *  shape around it. */
function strings(value: unknown, into = new Set<string>()): Set<string> {
  if (typeof value === 'string') into.add(value);
  else if (Array.isArray(value)) for (const item of value) strings(item, into);
  else if (value !== null && typeof value === 'object') {
    for (const item of Object.values(value)) strings(item, into);
  }
  return into;
}

/**
 * Everything recap drops, read off the source trip, and the record it keeps.
 * Mirrors `src/data/share.ts` from the other side: that module says what
 * survives, this one says what must not, and a disagreement between them shows
 * up as a failure here.
 *
 * The record is what is left of a copy once the planning fields are cut out of
 * it, not every string minus the planning ones: a ticket named like the step it
 * belongs to ("CretAquarium") is both, and the step legitimately survives.
 */
function splitPlanning(trip: StoredTrip): { planning: Set<string>; record: Set<string>; fields: string[] } {
  const planning = new Set<string>();
  const fields: string[] = [];
  const copy = structuredClone(trip);
  const take = <T extends object>(owner: T, key: keyof T & string) => {
    const value: unknown = owner[key];
    if (value !== undefined && !(Array.isArray(value) && value.length === 0)) fields.push(key);
    strings(owner[key], planning);
    Reflect.deleteProperty(owner, key);
  };
  take(copy, 'budget');
  take(copy, 'budgetNote');
  take(copy, 'notes');
  take(copy, 'checklist');
  take(copy, 'money');
  // Where we meant to eat, and the eateries it names, even from a step.
  const eateries = eateryIds(copy.meals);
  take(copy, 'meals');
  for (const stay of copy.stays ?? []) {
    take(stay, 'price');
    take(stay, 'cancelBy');
    take(stay, 'alert');
    take(stay, 'kv');
  }
  for (const day of copy.itinerary ?? []) {
    take(day, 'transport');
    const hasRoles = hasEventRoles(day);
    for (const event of day.events) {
      take(event, 'sub');
      take(event, 'noteIds');
      // Recap drops the whole row, so its place and links must be gone too.
      if (hasRoles && !isRemembered(event)) {
        for (const key of Object.keys(event) as (keyof typeof event)[]) take(event, key);
      }
    }
  }
  for (const resource of copy.resources ?? []) {
    take(resource, 'detail');
    take(resource, 'deadline');
    if (resource.kind === 'ticket' || resource.kind === 'navigate' || eateries.has(resource.id)) {
      take(resource, 'label');
      take(resource, 'url');
      take(resource, 'mapQuery');
    }
  }
  return { planning, record: strings(copy), fields };
}

/** The planning fields still present in a trip as shipped. The string grep
 *  below skips short values (prices, dates, amounts); this catches the field
 *  itself, whatever its value, before it reaches the bundle. */
export function planningFieldsLeft(shipped: StoredTrip): string[] {
  return [...new Set(splitPlanning(shipped).fields)];
}

/** Words of a person's papers: no note, link or footnote of a shared trip says them, since a link is
 *  no place for an ESTA, a passport, a visa or a policy (the Estonian words too). The checklist is
 *  not read: "Viisa pole vaja" there says no more than the page's own rules. */
const PAPERS = new RegExp(
  [
    '(?<![\\p{L}\\p{N}])(?-i:ESTA)(?![\\p{L}\\p{N}])',
    'passports?(?![\\p{L}])',
    // Estonian only: the English "pass" (a park pass) is no paper of ours.
    '(?<![\\p{L}])pass(?:i|id|inumber|inumbri|idega|ide|ile|ist|iga|il)(?![\\p{L}])',
    '(?<![\\p{L}])visas?(?![\\p{L}])',
    '(?<![\\p{L}])viisa(?:t|d|de|ga|le|st|l|s)?(?![\\p{L}])',
    '(?<![\\p{L}])polic(?:y|ies)(?![\\p{L}])',
    // A compound ends in it: kindlustuspoliis.
    'poliis(?:i|id|e|iga|ile|ist|il|ide|idega)?(?![\\p{L}])',
  ].join('|'),
  'giu',
);
/** An address that names the papers' own pages, or the reader's path for TREK's pictures. */
const PAPER_ADDRESS = /esta\.cbp\.dhs\.gov|\/api\/trek(?![\p{L}])/iu;
const WEB = /^https?:\/\//i;

/** The papers' words in the text a shared trip carries beyond its days (not in a link's address,
 *  where a page called "policies" is harmless), and any such address in the trip's data. */
export function paperWords(shared: StoredTrip): string[] {
  const own = { summary: shared.summary, budgetNote: shared.budgetNote, notes: shared.notes, resources: shared.resources };
  const words = [...strings(own)].filter((value) => !WEB.test(value));
  const found = words.flatMap((value) => [...value.matchAll(PAPERS)].map((match) => match[0].toLowerCase()));
  const address = [...strings(shared)].some((value) => PAPER_ADDRESS.test(value));
  return [...new Set(found), ...(address ? ['address'] : [])];
}

export async function siteText(dir: string): Promise<string> {
  const parts: string[] = [];
  for (const entry of await readdir(dir, { withFileTypes: true, recursive: true })) {
    if (!entry.isFile() || !/\.(html|js|css|json)$/.test(entry.name)) continue;
    parts.push(await readFile(`${entry.parentPath}/${entry.name}`, 'utf8'));
  }
  return parts.join('\n');
}

/**
 * The planning prose of a trip that must not reach a site built from it. The
 * record half is the source trip, not the filter's output. Two false
 * positives, both seen: a label like "Location" collides with the app's own
 * code, and a `kv` value like a district name is a substring of the stay
 * title that legitimately survives. What is being looked for is authored
 * prose with no right to be on the page at all.
 */
export function droppedPlanning(original: StoredTrip): string[] {
  const { planning, record: kept } = splitPlanning(original);
  const record = [...kept].join('\n');
  return [...planning].filter((value) => value.length >= 12 && !record.includes(value));
}

/** Both languages of a text value. */
export function texts(value: StoredTrip['title']): string[] {
  return typeof value === 'string' ? [value] : [value.et, value.en];
}

/** The title and summary of every trip but the shared one, long enough to be
 *  prose rather than a word the app's own code could contain. A title the
 *  shared trip says itself is left out: one trip may be titled "Riia", and
 *  another flown through Riia names it. A summary is always looked
 *  for. */
export function otherTripProse(source: StoredTripsDocument, shared: StoredTrip): string[] {
  const own = JSON.stringify(shared);
  return source.trips
    .filter((candidate) => candidate.id !== shared.id)
    .flatMap((candidate) => [...texts(candidate.title).filter((title) => !own.includes(title)), ...texts(candidate.summary)])
    .filter((value) => value.length >= 8);
}

/** What makes the private atlas an installed app (estate ADR-041). A public site carrying a
 *  worker could never be withdrawn from a visitor's browser by deleting the site. */
export async function installFilesIn(dir: string): Promise<string[]> {
  const files = (await readdir(dir, { recursive: true })).map(String);
  const html = await readFile(`${dir}/index.html`, 'utf8');
  return [
    ...files.filter((file) => /(^|\/)(sw\.js|manifest\.webmanifest)$/.test(file)).map((file) => `install file: ${file}`),
    ...(html.includes('rel="manifest"') ? ['index.html links a manifest'] : []),
    ...(html.includes('serviceWorker') ? ['index.html registers a worker'] : []),
  ];
}

/** A picked photo in a public build (ADR-010 point 2): the picks are the private atlas's, so
 *  any pick's id, or a file under `photos/`, is a leak. */
export async function photoPicksIn(dir: string, picksDir?: URL): Promise<string[]> {
  const text = await siteText(dir);
  return [
    ...(await readPickIds(picksDir)).filter((id) => text.includes(id)).map((id) => `photo pick: ${id}`),
    ...(await photoFilesIn(dir)),
  ];
}

/** The files under `photos/` alone, for a build that has no picks to compare with. */
export async function photoFilesIn(dir: string): Promise<string[]> {
  const files = (await readdir(dir, { recursive: true })).map(String);
  return files.filter((file) => /(^|\/)photos\//.test(file.replaceAll('\\', '/'))).map((file) => `photo file: ${file}`);
}

/** A wrong base is a white page, which no leak check would notice. */
export function assetsOutsideBase(html: string, base: string): string[] {
  return [...html.matchAll(/(?:src|href)="(\/[^"]*assets\/[^"]*)"/g)]
    .map(([, ref]) => ref ?? '')
    .filter((ref) => !ref.startsWith(`${base}assets/`))
    .map((ref) => `asset outside ${base}: ${ref}`);
}

/** A public build's head: the khe.ee consent banner from the origin root (estate ADR-019 point 5),
 *  and every other asset under the build's base. */
export function publicHeadProblems(html: string, base: string): string[] {
  const banner = html.includes(CONSENT_BANNER_TAG) ? [] : [`no consent banner ${CONSENT_BANNER_PATH} in <head>`];
  return [...banner, ...assetsOutsideBase(html.replace(CONSENT_BANNER_TAG, ''), base)];
}
