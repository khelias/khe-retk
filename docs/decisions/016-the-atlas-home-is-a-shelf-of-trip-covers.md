# ADR-016: The atlas home is a shelf of trip covers by year

- **Status:** Accepted (2026-12-09; amended 2026-12-19: no locked trips in the schema)
- **Supersedes:** [ADR-004](004-the-atlas-keeps-the-trips-on-one-line.md)
- **Related:** [ADR-003](003-the-trip-page-is-navigated-by-day.md), [ADR-012](012-the-public-demo-shows-only-trips-that-are-over.md), [ADR-015](015-the-trip-page-is-views-in-its-own-look.md), [estate ADR-035](https://github.com/khelias/khe-architecture/blob/main/decisions/035-family-shell-and-design-check-with-its-exceptions.md) point 15

## Context

The atlas home names every trip three times: on a line of the years, on a
world map and in a list (ADR-004 accepted that). Once the trip page took its
own look (ADR-015), the home was the one page of the atlas still in the family
shell, and the design canvas redrew it as a shelf: the trips as covers, the
one under way and the next one on top, then the years. The operator chose the
shelf as drawn, without the map and the line, after seeing it at phone and
tablet width.

## Decision

1. **The atlas home is a shelf of covers grouped by year.** On top, the trip
   under way and the next trip ahead; then the years, newest first. The three
   latest years are open; the fourth is a folded row and all earlier years one
   folded range, each opening in place. A year names its trips and nights.
2. **A cover is the trip's drawing on its colour** with the title, months,
   nights and, where a road route exists, km. It links to the trip, in the
   demo too, whose trips are invented and all open
   ([ADR-018](018-the-public-demo-is-invented-trips.md)).
   Amended 2026-12-10: in the atlas a trip's picked photo, else its stock
   hero photo, takes the drawing's place, in the demo its licensed photo
   does, and the drawing stays the fallback.
   Amended 2026-12-12: the title is the short one, and a trip named by its
   country has its places on a line under it, so two trips to one country differ
   (AGENTS.md "Naming a trip").
3. **The world map, the trips line and the list leave the home.** Where a
   trip went is on its own Kaart; the order of the years is the shelf's.
4. **The home has the atlas's own header** (estate ADR-035 point 15): the
   mark and name, a new trip, the language and theme switches. The demo shows
   the same shelf under the family header, its frame (point 11).

## Alternatives considered

- **Keeping the map over the shelf:** it repeats the shelf a third way, is the
  heaviest load of the page, and the operator chose the shelf without it.
- **A plain list of covers, newest first:** many years of trips are a long
  scroll on a phone; folding the older years keeps the recent ones in reach.

## Consequences

- No page shows every trip on one map; a trip's map is on its own page.
- A trip needs a colour and a drawing, so every trip carries both.
- The demo has no locked trips since ADR-018, and since 2026-12-19 the
  schema no longer reads them.
