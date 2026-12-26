# ADR-010: Members hold only their trips, removal purges the device, and publishing is the owner's action

- **Status:** Accepted (2026-12-16; amended 2026-12-09: the deploy's photo files until the endpoint; 2026-12-13: a plan share's own photos; 2026-12-16: only point 2 stays, the rest is superseded)
- **Related:** [ADR-019](019-trips-are-read-from-trek.md) (supersedes points 1 and 3 to 6), [ADR-011](011-the-static-document-stays-first-class.md), [estate ADR-004](https://github.com/khelias/khe-architecture/blob/main/decisions/004-app-backend-and-identity.md), [ADR-012](012-the-public-demo-shows-only-trips-that-are-over.md), [estate ADR-022](https://github.com/khelias/khe-architecture/blob/main/decisions/022-home-route-for-access-only-apps.md)

## Context

Friends will be invited to single trips. Today every installed device keeps
a copy of all trips, budgets and notes included, because the trip data is
in the bundle, and the photos are bundled assets. A friend's phone must
hold only the trips that friend is a member of, and must lose them when the
friend is removed. A share site and the public demo are built from trip
data too, so an edit by anyone with write access could reach a public page.

## Decision

1. Superseded by ADR-019.
2. **Trip data and photos leave the client bundle before the first
   friend.** A device pulls only the trips its user is a member of.
   Photos come from a per-trip endpoint that checks membership and answers
   `private, no-store`.
   Until that endpoint, as an exception that ends before the first friend:
   the picked photos (the family's `photo-picks/`, Immich ids only) are files of
   the private atlas's deploy, fetched from Immich by id after the build
   into `/photos/`, served behind the atlas's login with
   `private, max-age=86400` (a miss `no-store`), and kept by the installed
   app only as viewed, in a capped cache outside the precache. They are
   never in git, the precache or the demo, and on a share site only where the
   owner put them there
   ([ADR-017](017-a-trip-can-be-shared-whole-as-its-plan.md) point 1); a share build fails on any pick id, and the demo is searched for them (ADR-018 point 3). The rule is about the family's photos: the
   demo's own photos are freely licensed files in git with their credits
   ([ADR-018](018-the-public-demo-is-invented-trips.md) point 4). The picks are read through
   `loadPhotoPicks()`, the seam beside `loadTrips()` that the endpoint
   replaces.
3. Superseded by ADR-019.
4. Superseded by ADR-019.
5. Superseded by ADR-019.
6. Superseded by ADR-019.

## Consequences

- With no members of the atlas's own, the photo files of point 2 stay as they
  are; a journal photo comes through the reader (ADR-019).
