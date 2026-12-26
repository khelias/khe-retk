# ADR-015: The trip page is a set of views in its own look, with two colours that have fixed jobs

- **Status:** Accepted (2026-12-09; amended 2026-12-09: the memory look-back; 2026-12-10: a stay opens a sheet as a step does; Kaart on a computer; 2026-12-11: Kaart on a trip flown between its bases; 2026-12-11: one map for Kaart and the days, and the whole way as Kaart's second scope)
- **Supersedes in part:** [ADR-003](003-the-trip-page-is-navigated-by-day.md) points 1 to 3, [ADR-004](004-the-atlas-keeps-the-trips-on-one-line.md) point 2's neighbour links, [ADR-005](005-todays-next-step-is-marked-in-place.md) points 1 and 2
- **Related:** [ADR-016](016-the-atlas-home-is-a-shelf-of-trip-covers.md) (the atlas home), [ADR-001](001-the-trip-page-on-the-road.md), [estate ADR-035](https://github.com/khelias/khe-architecture/blob/main/decisions/035-family-shell-and-design-check-with-its-exceptions.md) point 15

## Context

The roadbook grew one decision at a time: a hero, a day bar, a phone day
list, a fold of past days, a route column beside the days, a hub. The
operator called the result a Frankenstein. On a phone it is one scroll of
about 30 screens, and what the reader wants on the road (what is next today,
the map, where we sleep, what is paid) is spread through it. The operator
redesigned the trip page on a design canvas as a few small views, in a
grotesque type and a warm road palette, with a colour per trip.

ADR-001 still holds: meals on the timeline, one money register, rules at
their step, a hub that does not repeat the days.

## Decision

1. **The trip page is views, each at its own address.** On a phone: Täna on
   a trip day (the next step, the day's timeline, meals and the night),
   Päevad (one row per day) with a day view behind each row, Kaart (the
   whole route, today apart; on a trip flown between its bases it opens on
   the group of them with the most nights, the flights running off the edge,
   since the whole route would crowd that group into one corner, and its
   second scope is the whole way from home and back) and Info
   (nights, money, checklist, notes, links); a step, or a stay, opens a sheet over the view. On a computer: Kava (the days,
   the day, its map), Kaart (the whole trip's map, the bases beside it) and
   Info, with the step as a panel beside the day. Kaart and the day's map,
   on a phone and in Kava, are one map: no card around it, no stepper, zoom
   buttons or place list, each place marked and named for what it is. The
   roadbook's map is for print only. The
   trip opens on Täna on a trip day, else on Päevad. Now and next are
   marked in place, as ADR-005 had it, and nothing sits above a day's rows
   but on Täna the next step's card, which carries the way there.
   A trip that is over (past its last day, the flight home being a trip
   day) opens on Mälestus, its memory look-back, at `/<trip>/tagasivaade`
   and at `/<trip>`: the hero, the trip's stats on its colour, the route
   drawn without a map, a stamp per base, the days, the most of the trip
   and its total. The phone nav carries Mälestus first for such a trip,
   the computer bar a Mälestus tab, and Päevad and Kava move to
   `/<trip>/paevad`.
2. **The views replace the one scroll, the day bar and the fold.** A pick of
   a day is a view, not a scroll position; the days behind are greyed in
   Päevad, not folded. Print stays one document, days then info, whatever
   view is open.
3. **The trip page has its own header and nav.** No family header: a back
   link to the atlas, the trip name, the views, the language and theme
   switches. In the public demo the KHE mark stands before the back link and
   leads to khe.ee, where a visitor came from. Trips are switched from the
   atlas's shelf (ADR-016); the trip
   page no longer ends with the trips before and after.
   The old roadbook's recap is gone from the screen: Mälestus is the
   look-back, and the roadbook is the print plan only.
4. **Two colours with fixed jobs.** The trip colour, one per trip, marks
   now and today: today's day, the step under way and next, the route
   driven today. It is also the ground of the trip's cover, drawn with its
   `heroArt` motif, and of the look-back's stats band. The brand orange fills the primary action and the active
   nav item, always under dark text. Grouping may use a surface (a card,
   a chip) where the design has one; everything else is ink, its secondary
   voice and hairlines.

## Alternatives considered

- **Tidying the one scroll** (fewer sections, a shorter hero): the review
  did that twice; the page still answered every question at once.
- **The new page behind a flag until done:** two pages to keep in step for
  months. The operator chose to replace the old one piece by piece.
- **One accent, as before:** the canvas needs a trip to be told apart at a
  glance and the primary action to be the same in every trip.

## Consequences

- A trip page is more addresses than one; a look-back share site cannot
  serve sub-paths, so its one page is the look-back (the demo serves them
  all since [ADR-018](018-the-public-demo-is-invented-trips.md)), in the
  family frame, with a drawn cover and without photos, money or the
  atlas's buttons. It reads only what the share filter keeps, which a test
  asserts. A trip shared as its plan is the exception: its build writes a page
  at each view's path, so it serves them all
  ([ADR-017](017-a-trip-can-be-shared-whole-as-its-plan.md)).
- The day bar, the phone day list, the route column beside the days and
  the plan / recap toggle leave with the on-screen roadbook.
- A trip colour must pass contrast in both themes, so its dark value is
  derived, not stored.
