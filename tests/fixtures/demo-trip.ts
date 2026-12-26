import { loadDemoDocument } from '../../scripts/demo-reads';
import { tripsDocumentSchema } from '../../src/data/schema';
import { resolveTrip } from '../../src/data/trips';
import type { Trip } from '../../src/data/types';

/** The demo's trips as `npm run demo:data` writes them: the saved reads mapped by `fromTrek`, with their saved weather. */
const loaded = await loadDemoDocument();
if (loaded.problems.length > 0) throw new Error(loaded.problems.join('; '));
export const demoDocument = tripsDocumentSchema.parse(loaded.document);

/** A demo trip as the page gets it, without its road: the atlas's registry,
 *  which the tests load, has none of the demo's. */
export function demoTrip(id: string): Trip {
  const trip = demoDocument.trips.find((candidate) => candidate.id === id);
  if (trip === undefined) throw new Error(`no demo trip ${id}`);
  return resolveTrip({ ...trip, routeKey: undefined });
}
