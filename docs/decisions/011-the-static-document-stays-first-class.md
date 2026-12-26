# ADR-011: The static trip document stays first-class beside the backend

- **Status:** Accepted (2026-12-16; amended 2026-12-17: the bundle goes; amended 2026-12-18: the demo runs from saved TREK answers)
- **Related:** [ADR-019](019-trips-are-read-from-trek.md), [ADR-010](010-members-are-revoked-and-publishing-is-the-owners.md), [ADR-012](012-the-public-demo-shows-only-trips-that-are-over.md), [estate ADR-016](https://github.com/khelias/khe-architecture/blob/main/decisions/016-static-fallback-at-the-edge.md), [estate ADR-054](https://github.com/khelias/khe-architecture/blob/main/decisions/054-trek-holds-the-familys-trips-and-trips-reads-them.md) points 8 and 9

## Context

The app is built around one document, the trips as `trips.json` has them,
through the `loadTrips()` seam. The share sites, the public demo and the edge
fallback copy are static sites built from it, a template forker will have no
TREK, and the installed app is the way the family travels.

## Decision

1. **The document stays the shape the app reads.** The reader
   ([ADR-019](019-trips-are-read-from-trek.md)) serves TREK's trips as it.
   The atlas build bundles no trips: every trip is TREK's, and what a family's trips
   were before TREK is the `archive/` of its private part.
2. **Static mode is a supported build, not a leftover.** The app builds and
   runs from a document alone, with no server, for the template, the demo, the
   share sites and the fallback. CI builds it on every change.
3. **Share builds run from the document** with the share filter and the leak
   checks they run today (a plan share runs fewer,
   [ADR-017](017-a-trip-can-be-shared-whole-as-its-plan.md)); the demo runs
   from its own invented TREK answers, saved in git and mapped by the reader's
   code into the document, with no network and no TREK
   ([ADR-018](018-the-public-demo-is-invented-trips.md)). A build holding fewer
   shared trips than the last good one is refused, since a share build that
   finds none exits clean and the deploy would then empty the share sites.
4. **The way back is the archive.** `src/data/trips.json` went in 2026-12-17,
   each trip after the operator had seen it from TREK; the archive of the old
   copies and git keep them. A browser tab with no answer from the reader shows an empty shelf, and
   the dev server reads the archive as a fixture.

## Alternatives considered

- **The reader as the only source.** A share site would need a server, the
  template would need TREK, and the app would have no offline fallback.
- **A separate export format.** A second shape to keep in step with the
  schema, for no reader that needs it.

## Consequences

- Every schema change is checked in both modes.
- The edge fallback (estate ADR-016) keeps copying static sites only.
- A share site without a live read shows the trip as of its last deploy.
