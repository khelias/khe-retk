# ADR-004: The atlas keeps the trips on one line

- **Status:** Superseded (2026-12-09)
- **Superseded by:** [ADR-016](016-the-atlas-home-is-a-shelf-of-trip-covers.md), after [ADR-015](015-the-trip-page-is-views-in-its-own-look.md) took point 2's neighbour links
- **Related:** [ADR-003](003-the-trip-page-is-navigated-by-day.md)

## Context

ADR-003 took the trips timeline off the trip page, where it held the best
position on the page for the one thing that leads away from it, and said the
timeline goes. With it went the atlas's own picture of the years: every trip in
the order it was travelled, with today between what was and what comes. The
operator missed it the same day. The list under the map, which replaced it,
finds a trip; it does not show the years on one line.

The reasons ADR-003 gave were about where the timeline was, not what it was. On
the atlas home it is at the place where trips are chosen, and it competes with
nothing.

## Decision

1. **The atlas home shows the trips on one line**, over the map: every trip in
   the order travelled, the ones behind muted, the one under way filled in the
   accent, the ones ahead ringed in it, and today between the last trip begun
   and the first one ahead. A trip's place on the line comes from its dates.
2. **It is the atlas's and stays there.** A trip page carries no line of
   trips: its bar under the header is the day bar of ADR-003, and it reaches
   other trips through the atlas and its neighbours. The line does not stick.
3. **A node is a link with a real address**; a trip the demo does not open is
   named without one ([ADR-012](012-the-public-demo-shows-only-trips-that-are-over.md);
   since [ADR-018](018-the-public-demo-is-invented-trips.md) every demo trip opens). The list under the map stays the way a
   trip is found, since the line shows a few trips at a time on a phone.

This changes one sentence of ADR-003's third point, "the timeline goes", to
"the timeline leaves the trip page". The rest of ADR-003 stands.

## Alternatives considered

- **Leaving it out, as ADR-003 had it.** The atlas works without it, and it
  repeats the list and the map: every trip is then named three times on one
  page. It stays because it is the one view that shows the order of the years,
  and the operator asked for it.
- **Bringing it back on the trip page.** The reasons in ADR-003 hold: a second
  bar under the header, spent on leaving the page.
- **The line in place of the list.** On a phone the line shows three or four
  trips at a time, which is why the list was added.

## Consequences

- The atlas names each trip on the line, on the map and in the list. If that
  proves too much, the list is the one to shorten, not the line.
- The line follows the family shell: no capitals, no tracking, no blur, so the
  design check's baseline is unchanged by its return.
