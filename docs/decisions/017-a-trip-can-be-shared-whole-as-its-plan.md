# ADR-017: A trip can be shared whole, as its plan

- **Status:** Accepted (2026-12-16; amended 2026-12-10: the stock photos of stays, bases and days; the shelf at the link; 2026-12-13: the family's own photos, by opt-in; 2026-12-16: the link reads live; 2027-01-01: the live read leaves out people's papers)
- **Related:** [ADR-019](019-trips-are-read-from-trek.md), [ADR-010](010-members-are-revoked-and-publishing-is-the-owners.md), [ADR-012](012-the-public-demo-shows-only-trips-that-are-over.md), [ADR-015](015-the-trip-page-is-views-in-its-own-look.md), [estate ADR-016](https://github.com/khelias/khe-architecture/blob/main/decisions/016-static-fallback-at-the-edge.md), [estate ADR-035](https://github.com/khelias/khe-architecture/blob/main/decisions/035-family-shell-and-design-check-with-its-exceptions.md) point 15, [estate ADR-054](https://github.com/khelias/khe-architecture/blob/main/decisions/054-trek-holds-the-familys-trips-and-trips-reads-them.md) points 5 and 10

## Context

A share link is the look-back: the planning layer is removed, so for a trip
that has not happened the page is empty. A trip planned
with others needs its plan in their hands beforehand, with the stays, what they cost, the flights and the notes, as the page the family
itself reads. Members with their own sign-in (ADR-010) would do that with
revocation and editing, and wait for the backend.

## Decision

1. **A trip marked `share.plan` publishes its whole plan** at its share
   link: every stored field but the share settings, the stock photos of its
   stays, bases and days included. Picked photos stay in the atlas
   ([ADR-010](010-members-are-revoked-and-publishing-is-the-owners.md)
   point 2) unless the trip's picks file is marked `share`: then all its picks
   go on the link, faces included, under file names that carry no Immich id, and
   the build refuses one with metadata that may say where it was taken. It is an opt-in per trip, beside `share.slug` and, for a trip
   still ahead, `share.allowUpcoming`. Every other share is filtered as
   before; the demo is invented trips, which need no filter
   ([ADR-018](018-the-public-demo-is-invented-trips.md)).
2. **The page is the retk trip page** (ADR-015) in its own header, opened
   from the atlas's shelf with the one trip's cover on it, as the atlas
   home opens a trip: the shelf is the link itself, the trip starts at
   `reis`, its views sit right under the link (`paevad`, `kaart`, `info`,
   `paev/<id>`), the way back leads to the shelf, and the build writes a
   page at each, so a static server answers a reload.
3. **The build still checks what must not ride along:** other trips, photo
   picks, install files, the asset base and the head. The checks that planning
   fields are gone do not apply; in their place every one the trip has must be
   there, and its budget total in the built site.
4. **A plan share reads live.** For a trip that comes from TREK
   ([ADR-019](019-trips-are-read-from-trek.md)), the page asks on each open for
   the trip's current data from the reader, through the same filter and the
   booking-code scrub, never the journal, and keeps the data it was built with
   when that fails. Its own place pictures come from the reader too, at
   `/r/<slug>/t/...`, so the Cloudflare edge copy shows such a share without them. A look-back share of a past trip stays a static build,
   since it no longer changes. A plan share shows nothing
   that names a person's papers (an ESTA, a passport, a visa, a policy), built or
   read live: a note card or a link that does goes as a whole; the summary, the
   budget's footnote and every note's words elsewhere (a step's, a stay's, a day's
   description, an expense's, a meal's, a to-do's) are taken out, since a TREK note
   may become any of them; and the log counts what went without its words
   (`src/data/papers.ts`). Names and titles are not read, but for a step's, which
   may be a note's own: "Viisa" is an honest name for an expense or a thing to do.
   A look-back share is not filtered: its build is refused when a link or a summary
   says such a word.

## Alternatives considered

- **Waiting for members (ADR-010):** the right way to share a plan, but it
  needs the backend, and whoever joins the trip needs the plan before it.
- **A filter with a chosen set of planning fields** (stays and flights, no
  money): the operator chose everything.
- **A separate page for the recipient:** a second design of the same facts to
  keep up.

## Consequences

- Whoever the link reaches, forwarded or not, reads the money, the notes and
  the dates of the trip. This is the no-login stand-in until members
  exist, and it is the operator's call for each trip.
- Shared photos can be saved and passed on by anyone the link reaches, and the
  hourly copy at the edge (estate ADR-016) holds them too.
- A plan cannot be withdrawn from a device that has loaded it. Removing
  `plan` or `share` stops the live read at the reader's next read, takes the
  page off the site at the next deploy, and the copy at the edge follows
  within the hour, or keeps the old page while the homelab is down (estate
  ADR-016).
- A new stored field is classified twice, for the look-back and for the plan;
  the build fails until it is.
- A forwarded link to a day that has since been removed from the trip answers
  404: the share server serves only the pages the build wrote.
