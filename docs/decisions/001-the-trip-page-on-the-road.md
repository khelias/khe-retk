# ADR-001: The trip page serves the road: meals on the timeline, one money register, rules at their step, and a hub that does not repeat the days

- **Status:** Accepted (2026-11-05)

## Context

The roadbook was designed to be read before a trip and printed for the car.
In use on a phone it proved hard: the
page ran to about 39 screens, and the same fact sat in two or three places.
A lunch was a step on the timeline and again a line in the collapsed food
register. A rule that governs one step (a dress code for a church) sat
collapsed at the end of its day and again in the practical hub. Most of the
hub's links repeated what the days already carried. Money lived in five
places (a step's ticket price, the bookings list, stay price and `kv` prose,
the budget and the checklist), and nothing said what was still to pay.

The data model's own rule, that a meal is a `MealCard` and never a timed
step, had already given way in the data: logistics steps carried lunch at a
time, and one step named a meal's restaurant, because a meal has a time and
the register had nowhere to put it.

## Decision

1. **Meals render on the timeline, from the register.** A `MealCard` may
   carry a `time`. The day merges its meals into clock order when it renders,
   as rows of their own; a meal is never stored as a `DayEvent`, so it adds no
   map pin, no route waypoint and no change to the road route. A step may name
   a resource that is the pick of a meal on the same date; that meal then
   renders inside the step's row instead of as its own row, which is how a
   stop on the road (a viewpoint, a bakery on the way) stays one row. The
   food register no longer collapses at the end of the day.
2. **One money register.** A top-level `money` list is the only place amounts
   and payment status live: each item has a label, an amount with its
   currency, a status (paid, due, optional, deposit), a date, how to pay, and
   optionally the stay or resource it belongs to. A to-do that costs money (buy
   the tour tickets) is a due item with a date. A stay's free cancellation is a
   structured `cancelBy` date, not a `kv` row. Like the budget, the register is
   planning and never reaches a share or demo build, but for a trip shared as
   its plan ([ADR-017](017-a-trip-can-be-shared-whole-as-its-plan.md)).
3. **Rules sit at their step.** A note can be bound to a step, and then it
   renders under that step, in plan view only. A note bound to a step lists
   that step's date. A note that belongs to a day but to no step sits at the
   top of the day, not at its end.
4. **The hub does not repeat the days on screen.** The practical hub shows on
   screen only what no day carries: trip-wide notes, trip-wide links, the money
   register and the checklist. The full lists of links, bookings and rules stay
   in the hub as a print-only index, so the A4 plan still prints every address
   once.

## Alternatives considered

- **A meal as a `DayEvent` with a `place`.** One list instead of two, but every
  meal would become a map pin and a route waypoint, push days over the
  nine-stop Google Maps limit and change the routed road line, which needs a
  rerun against OSRM. Rejected.
- **Money fields on each stay and resource** (`paid`, `deposit`, `parking`).
  No new top-level key, but parking, deposits and passes belong to no single
  record, and the view would still gather status from three shapes. Rejected
  for one register with optional links back to a stay or resource.
- **Keeping the hub as a full second index on screen.** It is what makes the
  printed plan useful, so it stays in print; on a phone it doubled the page.

## Consequences

- A day reads in clock order with its meals in place; the food disclosure,
  the hub's list of eating places and most on-screen hub links are gone.
- AGENTS.md rule 3 changes: a meal is a `MealCard` that the day renders at its
  time, and a step names a meal's place only when the meal is eaten at that
  stop.
- The schema gains `MealCard.time`, top-level `money`, `StayCard.cancelBy`,
  `NoteCard.id` and `DayEvent.noteIds`. The share filter drops the new planning
  fields and the byte-level site check takes them, so a leak fails the build.
- The trips' data moves: meal steps are folded into the register
  without inventing times, stay cancellation rows become `cancelBy`, and stay
  price prose becomes money items. Trips without these fields render as before.
- Print keeps its full index; the phone loses the repetition.
