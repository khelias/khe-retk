import { fromTrek } from '../../src/data/trek/map';
import { overlaySchema } from '../../src/data/trek/overlay';
import { trekReadSchema } from '../../src/data/trek/read';
import { resolveTrip } from '../../src/data/trips';
import type { Trip } from '../../src/data/types';
import { overlayJson, trip1 } from './trek';

/** The invented trip to Iceland (`trek.ts`) as a page shows it: flights between its bases, a boat trip, money and a checklist. */
export const islandTrip: Trip = resolveTrip(fromTrek(trekReadSchema.parse(trip1), overlaySchema.parse(overlayJson).trips[0]!, '2026-12-16'));
