# ADR-002: On a trip day the page reads from today: the day plan before the route, and past days folded

- **Status:** Superseded (2026-11-10)
- **Superseded by:** [ADR-005](005-todays-next-step-is-marked-in-place.md)
- **Related:** [ADR-001](001-the-trip-page-on-the-road.md)

## Context

The roadbook was ordered for reading before a trip: hero, route, day by day,
lodging, practical hub, because that is how a trip is first understood. In use,
on a trip day, the order worked against the people using it.
On a phone the today panel was followed by two screens of route map and base
list, which read as the end of the useful part; one reader did not
realise the day plan was further down. The plan itself started at the first
day, so today sat many screens below. The today panel
also listed today's rows, and the same day appeared again with its detail.

The page is used on the road at four moments: the morning (what is today, when
do we leave, what to pay), at a stop (the next step and its Navigate button),
the evening (tomorrow's start, tonight's bed) and afterwards (what did we do on
a given day). None of them needs the route legend or the days already behind.

## Decision

1. **On a trip day the page reads from today.** The order is the hero, the
   view toggle, the day plan, then the route and its map, the lodging register
   and the practical hub, in plan and recap alike, so switching views does not
   swap the sections under the reader. On screen the hero is lower and drops its
   summary and facts, which are for reading ahead, so today reaches the first
   screen. Before and after the trip the route stays first.
2. **Today has one block: its own day card.** At the card's top sit the row to
   head for next, with its Navigate button directly under its label, the meal
   it carries and its other links, and what falls due today. No separate today
   panel repeats the day's rows, its forecast or tomorrow's start. When today's
   plan is done the top of the card shows tomorrow's first step.
3. **In plan view, days already behind fold into one row** at the top of the
   day plan, a disclosure with the date span and count, open in print and when
   the address names a past day. Today's card marks
   the rows behind and the next one by the rule its top uses, and only today's
   card re-renders with the minute.

## Alternatives considered

- **Reordering on screen only, with CSS `order`.** It would keep the printed
  plan identical on every date, but the visual order would differ from the
  focus and reading order, which fails keyboard and screen-reader users.
  Rejected.
- **Collapsing the route on trip days in place.** Shorter, but the map would
  still stand between the top of the page and today, as one more thing to
  scroll past.
- **A today panel above the day plan, with a jump link to the day.** The
  previous design had one: it repeated today's rows, and the link ("Kogu
  päev") was not seen. A slimmer panel over the day card would still be two
  blocks for one day.
- **Scrolling to today on load.** It fights the browser's scroll restoration
  and moves the page under the reader's finger.

## Consequences

- A plan printed during the trip prints the days before the route. Its content
  is unchanged: past days print in full, and the top of today's card, the row
  marks and the lower hero are screen only. ARCHITECTURE's founding order and
  its rule that the A4 does not change with the date it is printed on now hold
  before and after the trip.
- The route keeps its map and a one-line legend per base; the per-base
  averages and forecast link, which every day shows for the same stop, go.
- Recap, share and demo builds are unchanged: none of them has a trip day.
