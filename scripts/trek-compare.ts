/*
 * What is lost: each trip as TREK holds it, mapped the way the reader maps it, against its entry in the
 * archive (the document it left), field by field. English is ignored (ADR-019 point 8), so what is
 * listed is what the family would miss. Informational: it prints and exits 0.
 *
 *   npx tsx scripts/trek-compare.ts --reads <dir>        saved reads, `trip-<n>.json` (the summary,
 *                                                        plus `dayDescriptions` and `collab_links`)
 *   npx tsx scripts/trek-compare.ts --live <url>         the reader's `/api/trips` answer
 *   npx tsx scripts/trek-compare.ts --saved <file>       a saved `/api/trips` answer
 *   options: --archive <file> (default the family's archive/moved-trips.json), --today <YYYY-MM-DD>,
 *   --overlay <file> (default the family's trek-overlay.json; the demo's is content/demo/trek/overlay.json)
 */
import { readdir, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { t } from '../src/lib/i18n';
import type { Text } from '../src/lib/locale';
import { storedTripSchema } from '../src/data/schema';
import { trekDocumentSchema } from '../src/data/trek/document';
import type { StoredTrip } from '../src/data/types';
import { localIsoDate } from '../src/lib/trip-helpers';
import { mapReads, readMovedTrips, readOverlay, readTrekDocument } from './trek-sources';

export { mapReads };

export interface Difference {
  trip: string;
  field: string;
  /** What the archive holds and what the trip holds now, as a count or a word. */
  was: string;
  now: string;
  /** What is in the archive and not now, one line each. */
  lost?: string[];
}

/** Estonian only: English is not compared. */
const et = (value: Text | undefined): string => t(value, 'et');
const count = (rows: readonly unknown[] | undefined): number => rows?.length ?? 0;
const tally = (words: readonly string[]): string =>
  [...new Set(words)].toSorted().map((word) => `${word} ${String(words.filter((one) => one === word).length)}`).join(', ') || 'none';
const absent = <T>(rows: readonly T[] | undefined, others: readonly T[] | undefined, key: (row: T) => string): string[] => {
  const kept = new Set((others ?? []).map(key));
  return (rows ?? []).map(key).filter((one) => !kept.has(one));
};

/** The differences of one trip, field by field; a field that agrees is not listed. */
export function compareTrip(archived: StoredTrip, now: StoredTrip): Difference[] {
  const found: Difference[] = [];
  const add = (field: string, was: string | number, is: string | number, lost?: string[]) => {
    if (String(was) !== String(is)) found.push({ trip: archived.id, field, was: String(was), now: String(is), lost: lost && lost.length > 0 ? lost : undefined });
  };
  const days = (trip: StoredTrip) => trip.itinerary ?? [];
  const events = (trip: StoredTrip) => days(trip).flatMap((day) => day.events.map((event) => ({ date: day.date ?? day.id, event })));
  const oldEvents = events(archived);
  const newEvents = events(now);
  const eventKey = (row: { date: string; event: { label: Text } }) => `${row.date} ${et(row.event.label)}`;

  add('days', count(archived.itinerary), count(now.itinerary), absent(days(archived), days(now), (day) => `${day.date ?? day.id}`));
  add('events', oldEvents.length, newEvents.length, absent(oldEvents, newEvents, eventKey));
  add('step texts', oldEvents.filter((row) => row.event.sub).length, newEvents.filter((row) => row.event.sub).length);
  add('subtitles', days(archived).filter((day) => day.subtitle).length, days(now).filter((day) => day.subtitle).length,
    days(archived).filter((day) => day.subtitle && !days(now).some((one) => one.date === day.date && one.subtitle)).map((day) => `${day.date ?? day.id} ${et(day.subtitle)}`));
  add('notes', count(archived.notes), count(now.notes), absent(archived.notes, now.notes, (note) => et(note.title)));
  add('budget note', archived.budgetNote ? 'yes' : 'no', now.budgetNote ? 'yes' : 'no');
  add('stays', count(archived.stays), count(now.stays), absent(archived.stays, now.stays, (stay) => et(stay.name)));
  add('stops', count(archived.stops), count(now.stops), absent(archived.stops, now.stops, (stop) => stop.id));
  add('money rows', count(archived.money), count(now.money), absent(archived.money, now.money, (row) => et(row.label)));
  add('money statuses', tally((archived.money ?? []).map((row) => row.status)), tally((now.money ?? []).map((row) => row.status)));
  add('meals', count(archived.meals), count(now.meals));
  add('meal slots', tally((archived.meals ?? []).map((meal) => meal.slot)), tally((now.meals ?? []).map((meal) => meal.slot)));
  add('checklist', count(archived.checklist), count(now.checklist));
  add('resources', count(archived.resources), count(now.resources), absent(archived.resources, now.resources, (resource) => et(resource.label)));
  add('budget rows', count(archived.budget), count(now.budget), absent(archived.budget, now.budget, (row) => et(row.label)));
  add('budget total', et(archived.budget?.find((row) => row.total)?.amount), et(now.budget?.find((row) => row.total)?.amount));
  return found;
}

/** Every current trip against its archived entry; a trip with none is said so. */
export function compareAll(archive: readonly StoredTrip[], current: readonly StoredTrip[]): Difference[] {
  return current.flatMap((trip) => {
    const old = archive.find((one) => one.id === trip.id);
    return old ? compareTrip(old, trip) : [{ trip: trip.id, field: 'archive', was: 'none', now: 'a trip' }];
  });
}

export function format(differences: readonly Difference[], trips: readonly string[]): string {
  const lines = trips.flatMap((id) => {
    const own = differences.filter((one) => one.trip === id);
    return [
      `${id}: ${own.length === 0 ? 'no difference but English' : `${String(own.length)} differences`}`,
      ...own.flatMap((one) => [
        `  ${one.field}: ${one.was} -> ${one.now}`,
        ...(one.lost ?? []).slice(0, 12).map((line) => `    - ${line}`),
        ...((one.lost?.length ?? 0) > 12 ? [`    - and ${String((one.lost?.length ?? 12) - 12)} more`] : []),
      ]),
    ];
  });
  return lines.join('\n');
}

async function main(args: readonly string[]): Promise<void> {
  const option = (name: string): string | undefined => {
    const at = args.indexOf(name);
    return at >= 0 ? args[at + 1] : undefined;
  };
  const archived = (await readMovedTrips(option('--archive'))).map((trip) => storedTripSchema.parse(trip));
  const today = option('--today') ?? localIsoDate(new Date());
  const live = option('--live');
  const saved = option('--saved');
  const reads = option('--reads');
  let current: StoredTrip[];
  if (live !== undefined) {
    const response = await fetch(live);
    if (!response.ok) throw new Error(`HTTP ${String(response.status)}`);
    current = trekDocumentSchema.parse(await response.json()).trips;
  } else if (saved !== undefined) {
    current = (await readTrekDocument(resolve(saved)))?.trips ?? [];
  } else {
    if (!reads) throw new Error('usage: trek-compare.ts --reads <dir> | --live <url> | --saved <file>');
    const dir = resolve(reads);
    const files = (await readdir(dir)).filter((name) => /^trip-\d+\.json$/.test(name)).toSorted();
    const saves = await Promise.all(files.map(async (name) => JSON.parse(await readFile(join(dir, name), 'utf8')) as unknown));
    current = mapReads(saves, await readOverlay(option('--overlay')), today);
  }
  // An empty comparison is a failure: it would pass for want of input.
  if (current.length === 0) throw new Error('no trip was read: nothing to compare');
  // Only trips the archive holds are compared; a TREK trip with no archived entry is listed as such.
  const differences = compareAll(archived, current);
  console.log(format(differences, current.map((trip) => trip.id)));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main(process.argv.slice(2));
