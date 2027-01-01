# TREK

[TREK](https://github.com/liketrek/TREK) is a ready-made trip planner. The private atlas's trips
are edited there and only there, and this app reads them
([ADR-019](decisions/019-trips-are-read-from-trek.md)): a booking or a changed day shows on the
next open, at a plan share's link too, while a look-back share changes at the next deploy. A share
link is no place for booking codes or private reminders, so neither is the trip's text in TREK. A
plan share leaves out a note, link or line that mentions a passport, a visa, an ESTA or a policy
(`src/data/papers.ts`).

## Conventions the reader understands

TREK has no field for some of what a trip holds. The reader's mapper (`src/data/trek/map.ts`)
reads these conventions, so write them as they are written here. Each has a test in
`tests/trek-map.test.ts`.

- **A day note** (the day's notes list, the notes written in TREK) is a step. Its title
  is the step's label. Its body is TREK's `time` field, whatever the field's name says: the first
  line may be the clock, `Kell 21:00` or `Kell ~11:30` (the `~` is kept), or `öö` for a night
  aboard; every line after it is the step's text. A note with no clock line is all text.
- **A note card** is a day note with one of four icons, a car, a shield, a map or luggage, and a
  body: it is a card on that day (the same words on several days is one card on all of them),
  not a step. A **Collab note** is a card for the whole trip; start its title with one of the four
  icons to give it that icon. A **Collab link** is a link of the trip's, with no step.
  A plan share leaves Collab's notes and links out unless the overlay says `share.collab`.
- **The day's subtitle** is the day's description, which TREK's page does not edit (its MCP tool
  `update_day` changes it, as `notes`); with none, the day's main step and
  highlights joined ("A, B ja C"), or its only step; with none of those, the flight's ports.
  A subtitle equal to the title is left out.
- **A base for a day with no night** is a place the overlay's `places` names (a base takes
  `stays` or `places`, one of them), tagged `Päevabaas` in TREK for the eye. It becomes a stop
  with no nights, on the day the bed changes, and sets the day's weather. It keeps its overlay
  id for the photo picks. On any other day it is only a step. A base with no night owns its day
  (`stopId`) when no bed's nights cover it, as on the last morning; a bed that does cover it
  keeps the day, and the base sets only its weather.
- **Supplies** are a place of the Shopping category tagged `Varud`: the day's meal slot
  `supplies`, not a step. A Shopping place without the tag is a step.
- **An optional step's cost** is its place's own price (with its currency) on a place tagged
  `Varuvariant`: an optional row in the money register.
- **A deposit** is an expense in the budget category `Tagatisrahad`, a deposit row in the money
  register; its return is a negative expense in the same category. The category is no budget row
  and its net is out of the total, since held money is no spend.
- **The budget's footnote** is the paragraph of the trip's description that starts "Eelarve"
  (the word and its colon are the label, not the text); the rest of the description is the
  summary. The overlay's `notes` and `budgetNote` stand in only until TREK holds the same.
- **An expense's date** is the day it is paid or due: the money list's "Maksta" shows a sum that is
  not yet paid by that date, and one with no date only while no budget row lists it. A sum is paid
  once it has a payer (`update_budget_item` with `payers`).
- **The road** of a trip still being planned is routed by the reader from TREK's stops, so its
  overlay entry has no `routeKey`; a `routeKey` names a travelled trip's kept road file, and the
  reader then routes nothing for it.
- **A trip with no days** is a dated trip in TREK whose days hold nothing: no
  title, place, note, description, booking or stay. It has no itinerary, and the overlay's `coords`
  puts it on the shelf.
- Past amounts are entered in EUR with the other currency in the note: TREK cannot set an old
  exchange rate through MCP.

## How TREK orders and draws a day

- Rows with a clock are drawn in clock order, and a row without one stays behind
  the row before it. The row of a stay on its check-in day is hidden.
- Every row can sit on the map: a ride is a transport with its two ends, an activity
  is a place. A place links to its
  Google Maps page through `google_ftid`, the `0x…:0x…` part of that page's address.
- A place's `order_index`, a note's `sort_order` and a transport's position
  share one scale. Notes take fractions and negatives, and on a tie the place
  comes first.
- A stay is at index 0 on its check-in day.
- A transport's position is set per day: `reorder_reservations` with `dayId`. A
  flight with several legs takes none, only "Liiguta üles" in the Plaan view. On
  a day without a place its notes always come first.
- A boat is not a way to travel between two places, so TREK draws a drive across
  the water. Add the crossing as a `ferry` transport, or take the stop off the
  route with `set_assignment_route_excluded`.
- Walking is set per leg with `set_leg_transport_mode`; the rest is drawn as a drive.
- A picture on a place shows only as a small round thumbnail on the day. Large
  photos are in the trip's journal.
- TREK takes 300 requests a minute and then answers 429.

## Restoring a past trip

A past trip is restored as a record of what happened, not a plan. The trips in the work and the
ones finished are in the family's `content-status.json` (`scope`, `done`, and `exempt` for a rule
a trip cannot meet, with its reason and optionally one date). `npm run audit:content`, part of
`lint`, holds every `done` trip of the archive to the bar's mechanical rules
(`scripts/content-bar.ts`) and prints `<done>/<scope> done`; with no family part there is nothing
to audit.

The standard:

1. **True.** Every fact traces to a source or the traveller; what is unknown stays out. A step
   has a time only when a source gives one, rounded to 15 minutes: a photo's minute is not what
   anyone remembers.
2. **What happened**, with no instructions, estimates or planning residue.
3. **The day's real story:** a title that names the day, one `primary` step, `highlight` on what
   is remembered, logistics only where they explain the day.
4. **On the map:** each place visited has its own `place`, checked in Google Maps, never the
   hotel standing in for it.
5. **Stays:** every night has a named stay with coordinates, or a `night` step for a night on
   board.
6. **The road:** a real trace is kept; where there is none and the trip was driven, the road is
   routed; a trip without driving carries a `road` exemption.
7. **Money:** the total actually spent, or no budget at all. No `~`.
8. **Language:** natural Estonian first, matching English, each string true, needed and not
   repeated elsewhere on the page.

A kept trace is a road file in the family's `roads/` with a `routeKey` in the overlay.

Photo picks go in the family's `photo-picks/<trip>.json` as
`{ "hero": "<asset id>", "days": { "<ISO date>": ["<asset id>", ...] },
"stops": { "<stop id>": "<asset id>" } }`, Immich asset ids only, no coordinates or file names. A
day has one to three photos, the first the large one; it also opens the day's page in a band
twice as wide as tall, so it is one whose heads survive that crop. A base's photo, under `stops`,
shows the place itself, never a meal or a portrait: it stands over the base on Päevad and in its
pin on the map. Never a photo near home, a screenshot, or a photo of a document or screen
(boarding pass, passport, receipt, booking). The atlas build reads the picks
(`loadPhotoPicks()`), and `npm run photos` fetches each one's preview from Immich into
`dist/photos/` after the build (ADR-010 point 2). `"share": true` in the file puts all its photos
on the trip's plan share (ADR-017 point 1), faces included.

## The demo's invented answers

The public demo at khe.ee/trips/ ([ADR-018](decisions/018-the-public-demo-is-invented-trips.md)) is
made from saved, invented TREK answers in `content/demo/trek/`: `overlay.json` (trips 1 to 5, the
overlay's shape), `trip-<n>.json` (a trip as `get_trip_summary` answers it, with `dayDescriptions`,
`collab_notes`, `collab_links` and `journal`) and `weather.json` (the generator's cache for the stops).
They follow the conventions above, in Estonian only, with no booking code, member address or
picture. To change a demo trip, edit its read by hand and run `npm test`; `tests/demo-trek.test.ts`
compares the mapped trips with the old document in `content/demo/archive/` and
`npx tsx scripts/trek-compare.ts --reads content/demo/trek --overlay content/demo/trek/overlay.json
--archive content/demo/archive/trips.json --today 2026-12-09` lists what differs. `npm run
demo:weather` makes `weather.json` again, with the network, when a stop moves; `npm run demo:build`
needs neither the network nor TREK. The road files in `content/demo/` are from `npm run route -- --file`
on the old document: a trip whose stops move keeps its old road until it is routed again.
