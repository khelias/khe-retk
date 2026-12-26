# ADR-018: The public demo is invented trips, with every view of the atlas

- **Status:** Accepted (2026-12-09; amended 2026-12-18: the trips are saved TREK answers, in Estonian only; 2026-12-19: the editor is gone; 2026-12-26: the search for the family's data is the private repo's)
- **Supersedes:** [ADR-012](012-the-public-demo-shows-only-trips-that-are-over.md)
- **Related:** [ADR-019](019-trips-are-read-from-trek.md), [ADR-011](011-the-static-document-stays-first-class.md), [ADR-010](010-members-are-revoked-and-publishing-is-the-owners.md) point 2, [ADR-015](015-the-trip-page-is-views-in-its-own-look.md), [ADR-016](016-the-atlas-home-is-a-shelf-of-trip-covers.md), [ADR-017](017-a-trip-can-be-shared-whole-as-its-plan.md), [estate ADR-016](https://github.com/khelias/khe-architecture/blob/main/decisions/016-static-fallback-at-the-edge.md), [estate ADR-035](https://github.com/khelias/khe-architecture/blob/main/decisions/035-family-shell-and-design-check-with-its-exceptions.md) point 11, [estate ADR-054](https://github.com/khelias/khe-architecture/blob/main/decisions/054-trek-holds-the-familys-trips-and-trips-reads-them.md) points 8 to 10

## Context

The demo at `khe.ee/trips/` (ADR-012) showed the family's trips that are
over: one opened as its look-back, the others were neutral boxes
without a link. A visitor never saw what the app is for, Täna on a trip
day, the days, the map, the money, and the family's real trips can never
show that in public. ADR-012 said to revisit once invented demo data
existed. A trial trip, Lapland before Christmas, showed that invented data
of real places reads as true.

## Decision

1. **The demo is an invented family's trips to real places**, held as saved,
   invented TREK answers in `content/demo/trek/` beside the code (an
   overlay, `trip-<n>.json` and the weather made once) and read by the same
   mapper as the family's trips (`fromTrek`, ADR-019), in Estonian only
   (ADR-019 point 8). Every place, timetable and chain is real and checked;
   the family, its story and its prices are invented, and the
   shelf's header says so. The hand-written document it came from is kept in
   `content/demo/archive/trips.json`, which `scripts/trek-compare.ts` and
   `tests/demo-trek.test.ts` hold the answers against.
2. **It shows every view of the atlas**: the shelf, and per trip Täna,
   Päevad, a day, Kaart, Info, Kava and Mälestus at the same addresses as
   the atlas (ADR-015), each written as a page so a reload on the static
   host answers. The worker, the manifest and the sign-in line stay the
   atlas's (the editor went on 2026-12-19).
3. **Nothing of the family's reaches the demo, or this repo.** What to look
   for can only be read off the family's own data, so the search is the
   private repo's: the check of every commit reads the repo, its history and
   the built demo for the family's texts, ids, dates, codes, photos and
   places. `ci.yml` has none of that data, so it publishes without a search
   of its own: what is on `main` is public already. The demo build itself refuses a point within the home
   radius where one is configured. Invented trips start and end at public
   places.
4. **Its photos are freely licensed files in git**, under
   `content/demo/photos/`, picked per trip and day in
   `content/demo/photos.json` with author, licence and source per file.
   Only CC0, CC BY, CC BY-SA and the Unsplash License are allowed, since the
   edge copy (estate ADR-016) is a third-party host; each file is at most
   1600 px wide without Exif. The credits close the trip's Info, one line a
   photo, marked as resized.
5. **The demo's clock stands still** at the wall-clock date 2026-12-09 and
   minute 11:40, the same in every time zone. A clock shifted per build
   would keep "today" current but drag Lapland into July; a fixed one keeps
   seasons, weekdays and weather true and makes the demo's pictures and
   tests repeatable. The end of the shelf names the date.
6. **The demo is not indexed** (ADR-012 point 4, carried over): `noindex`
   in the page and in a response header, no sitemap entry, and no
   `robots.txt` disallow, since a crawler that may not fetch the page never
   sees its `noindex`.

## Alternatives considered

- **The family's trips, with photos:** the operator wants the real app and
  its range shown, which real family data never can be in public.
- **AI images:** cheaper to fit each day, but they read as made up beside
  real places; licensed real photos do not.
- **A clock that moves with the build:** "today" stays current, but the
  winter trip ends up in summer within months.

## Consequences

- The build needs no network and no TREK: the weather was made once and is
  saved in the generator's own cache format (`weather.json`, without the live
  forecast link), the build looks each stop's up by the key the generator
  would use, and a stop without saved weather stops the build instead of
  being asked for. The roads are the road files beside the reads. A trip with
  no road file (Rooma, Kreeta) stays without a drawn road.
- What TREK has no place for is gone from the demo, as it is from the family's
  trips: a day's emblem and effort mark, a link's cost, kids mark and detail
  line, a stay's emblem and free-cancellation date, a budget row's detail line,
  a day's transport box, the stop of a night on a train (the night still
  counts, as a step), a step's bold mark and its weight when it has a place,
  a time's `~` (it shows exact) and a link's own label when the link is held as
  its step's (the address is kept). A day's page address is `day-<MMDD>`. The demo
  gains what the mapper carries and the old document had no place for: a
  journal on one finished trip and Collab notes and links.
- The demo carries planning data on purpose, so the search looks for the
  family and not for planning fields.
- A demo trip is real work: places, timetables, weather and photos with
  credits, to the depth of the trial trip.
- `content/demo/` is the public code's sample data (estate ADR-054 point 9).
