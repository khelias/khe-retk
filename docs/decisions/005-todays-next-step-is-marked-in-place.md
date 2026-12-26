# ADR-005: On a trip day the page reads from today, and today's next step is marked in place

- **Status:** Accepted (2026-11-23)
- **Superseded in part by:** [ADR-015](015-the-trip-page-is-views-in-its-own-look.md) (points 1 and 2: one scroll, and nothing above the day's rows becomes a view of its own)
- **Supersedes:** [ADR-002](002-the-page-reads-from-today-on-a-trip-day.md)
- **Related:** [ADR-001](001-the-trip-page-on-the-road.md), [ADR-003](003-the-trip-page-is-navigated-by-day.md)

## Context

ADR-002 made the page read from today on a trip day: the day plan before the
route, the days behind folded, and at the top of today's card a block with the
row to head for next, its Navigate button and what falls due today. Two of its
three points held up in use. The block did not.

It sat between the day's title and the day's rows and showed the next step a
second time, a few rows above the step itself. The
operator read it as a stray row that had come loose from the list, and the day
carried two accents, the block's and the lead row's. The rows already done
stayed in the list at full height, so by the afternoon the step at hand was a
screen below the block that announced it.

## Decision

1. **On a trip day the page reads from today.** The order is the hero, the
   view toggle, the day plan, then the route and its map, the lodging register
   and the practical hub, in plan and recap alike, so switching views does not
   swap the sections under the reader. On screen the hero is lower and drops
   its summary and facts, so today reaches the first screen. Before and after
   the trip the route stays first. Unchanged from ADR-002.
2. **Today's next step is marked where it stands.** There is no block above
   the day's rows. In plan view today's rows already behind fold into one line
   that says how many are done, and the next row stands out in its place in
   the list: it holds the accent, and its Navigate is the day's one filled
   button. A step that has an end time and has begun is marked "Praegu" (now)
   where it stands, in the accent colour over a bold label with its time in
   ink; a step with no end is next for a quarter of an hour after its start,
   since the page cannot know it is still going. What falls due today is one
   line under the day's subtitle. When the day's plan is done, that line names
   tomorrow's first step and links to it.
3. **In plan view, days already behind fold into one row** at the top of the
   day plan, open in print and when the address names a past day or the day
   index picks one. Only today's card re-renders with the minute. Unchanged
   from ADR-002, with the day index of ADR-003 added.

## Alternatives considered

- **The block above the day's rows, as in ADR-002.** It put the next step on
  the first screen whatever the hour. It also showed that step twice, and the
  operator read it as a row out of place. Folding the rows behind does the
  same for the first screen without a second copy.
- **A slimmer block: one line saying what is next.** Still two places for one
  step, and a line with no button is not what a driver reaches for.
- **Scrolling to the next row on load.** It fights the browser's scroll
  restoration and moves the page under the reader's finger, the reason
  ADR-002 gave against scrolling to today.
- **Greying the rows behind and leaving them in place.** That is what the
  list did under the block; by the afternoon the step at hand is a screen
  down.

## Consequences

- The lead row loses the accent on today's card while another row is next:
  the accent time and the button are the next step's alone, and "Praegu" is
  the one other mark, a word and not a time or a button.
- A row behind is one tap away, not in view; what was done is the recap
  view's to show.
- Print is as before: the day unmarked and unfolded, every row in clock
  order.
- Recap, share and demo builds are unchanged: none of them has a trip day.
