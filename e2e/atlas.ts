import type { StoredTripsDocument } from '../src/data/types';
import atlas from '../tests/fixtures/atlas';

/** The atlas the browser tests' servers read, for a spec to read too. */
export const atlasDocument = (): StoredTripsDocument => atlas as unknown as StoredTripsDocument;
