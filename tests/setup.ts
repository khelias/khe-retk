import { vi } from 'vitest';

// `loadTrips` asks the reader, and no unit test runs one: whatever listens on the test
// environment's address must not change what a test reads. A test of the reader's own
// server runs in node and keeps the real `fetch`.
if (typeof window !== 'undefined') vi.stubGlobal('fetch', () => Promise.reject(new Error('no network in unit tests')));
