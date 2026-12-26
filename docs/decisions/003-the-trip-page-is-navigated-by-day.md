# ADR-003: The trip page is navigated by day, and trips are switched from the atlas

- **Status:** Accepted (2026-11-10)
- **Superseded in part by:** [ADR-015](015-the-trip-page-is-views-in-its-own-look.md) (points 1 to 3, on the atlas's trip page)
- **Related:** [ADR-002](002-the-page-reads-from-today-on-a-trip-day.md), [ADR-004](004-the-atlas-keeps-the-trips-on-one-line.md)

## Context

A roadbook with many days is long. The plan view
of a long trip measured about 34 phone screens, the day plan alone 28 of
them, and the only way to a day was to scroll. The one sticky bar under the
header was the trips timeline, which switches between trips: on a trip page it
spent the page's best position on leaving the page, and on a phone it sat above
the hero, clipped at both edges, showing five trips.

A wide screen was unused. The page is one column of 1080 px, so step detail ran
900 px wide, and the map and the days it draws were thousands of pixels apart:
reading day nine meant scrolling up to see where day nine goes.

The atlas had no list. Its trips were reachable through overlapping map dots
and the timeline, and a trip without a day plan was a page with one sentence
and no way on.

## Decision

1. **The trip page is navigated by day.** From 768 px a day bar sticks under
   the header: one chip per day, the day in view marked, a tap scrolls to the
   day. On a phone the same index is a list opened from the bottom bar's
   "Päevad"; a second sticky bar there would take a third of the viewport, the
   reason the timeline was never sticky on a phone. A pick opens the fold of
   past days when the day is inside it. The map's own row of day chips becomes
   a previous and next stepper, which changes the map only.
2. **From 1100 px the route and the days sit side by side.** The route is a
   sticky column with its own scroll, and its map follows the day in view; a
   pick on the map holds until the day in view next changes. The columns keep
   the source order of ADR-002, so nothing moves in the DOM: before and after
   a trip the route column is on the left, on a trip day on the right. Print is
   one column, as before.
3. **Trips are switched from the atlas.** The timeline goes. The atlas home
   lists every trip under its map, the ones under way and ahead first, then by
   year. A trip page links back to the atlas from its hero and ends with the
   previous and the next trip.

## Alternatives considered

- **Keeping the timeline and adding a day bar under it.** Two sticky bars and
  the header take a fifth of a laptop screen, and the timeline's question
  (which trip) is asked once per visit, the day bar's (which day) all the time.
- **A contents sidebar listing the days.** It needs the width the map wants,
  and on a wide screen the map is the better companion to a day: it answers
  where, which no list of titles does.
- **Days collapsed to one line each, opened on a tap.** Short, but the plan is
  read by scrolling and printed whole, and a collapsed day hides the times a
  reader skims for. ADR-002 folds only the days already behind.
- **A sticky day bar on a phone too.** Rejected for the viewport it takes; the
  bottom bar is already there and its "Päevad" had no better use.
- **Moving the map beside the days by reordering the DOM, or by CSS `order`.**
  Either makes the wide page read in a different order from the narrow one;
  with `order` the focus order would also differ from the visual one, the
  reason ADR-002 rejected it. Keeping the source order costs only which side
  the map is on.

## Consequences

- The day in view is tracked by one observer over the days, and only the day
  bar and, on a wide screen, the map read it.
- A trip page no longer shows the other trips; getting to another trip is one
  tap to the atlas or to a neighbour at the end of the page. A share build has
  neither: it is one trip, as its look-back or its plan
  ([ADR-017](017-a-trip-can-be-shared-whole-as-its-plan.md)).
- The demo's trips all open, as the atlas's do: they are invented
  ([ADR-018](018-the-public-demo-is-invented-trips.md), which replaced the
  locked rows of ADR-012).
- The map in a narrow column is smaller on screen, so print scales it up
  rather than only down, and it is drawn at twice the pixel density to stay
  sharp.
