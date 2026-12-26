import { SCHEMA_VERSION } from './schema-version';

/**
 * The document the atlas bundles: no trips. Every trip is TREK's, read through the reader
 * (ADR-019); what a family's trips were before TREK is its private archive, never
 * bundled. A share or demo build, and the browser tests' invented atlas, point
 * `@/data/trips-document` at another document (`vite.config.ts`).
 */
export default { schemaVersion: SCHEMA_VERSION, trips: [] as never[] };
