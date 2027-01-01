# Architecture

The design and data-model decisions behind the trip page, with the reasons
and the traps that broke it before. `AGENTS.md` holds the short rules and points here; read the relevant section before changing that area.

**The code and one family's trips are apart.** A private atlas adds a folder of its own, `family/`
or wherever `FAMILY_DIR` names (`scripts/family.ts`): `trek-overlay.json`, `photo-picks/`, `assets/`
(stock photos), `roads/`, `archive/` (the trips before TREK), `content-status.json`, `capture.json`
and its own `tests/`. The build, the scripts and `vitest.config.ts` find it there, in this checkout
or another; without one the tests and the demo run on invented trips alone, and `npm test` never
shows the code's own tests a family folder.

## Page design

### The atlas's trip page

In the atlas build a trip page is a set of **views in its own look**
([ADR-015](docs/decisions/015-the-trip-page-is-views-in-its-own-look.md)),
all in `src/retk/` under a `.retk` root (`RetkTrip.tsx`). `App.tsx` hands a
trip path to `parseTripRoute` (`routes.ts`) and renders `RetkTrip`, in the
demo too ([Demo build](#demo-build)); a look-back share site shows only the
look-back (below), since its server has no sub-paths. The exception is a trip shared as its plan
([ADR-017](docs/decisions/017-a-trip-can-be-shared-whole-as-its-plan.md)): its
site is this page behind a shelf with its one cover, at the same view
addresses without the trip id (`planRoute`, [Share builds](#share-builds)).
Each view has an address: `/<trip>` opens Täna on a trip day,
Mälestus for a trip that is over (`tripPhase` past, so the flight-home day is
still a trip day) and Päevad otherwise, then `/paevad`, `/paev/<dayId>`,
`/kaart`, `/info` and Mälestus at `/tagasivaade`. An old `/<trip>#day-<date>` link lands on that day's view.
A trip without days opens on Info, and its nav has no Päevad or Kava.

- **Phone** (below 1024px, `useWide`): a pill nav at the foot with Täna on a
  trip day, Mälestus first for a trip that is over, Päevad, Kaart and Info. Täna shows the day's photo, or else the base's, with
  "Täna" and the base, the date, km, the day's weather, the next step on a dark
  card with its way there, then the day. Päevad is the trip's band in its
  colour, under the trip's hero photo, shown whole, when it has one, and a
  row per day with its km (`dayDistances` in `trip-map.ts`),
  each base's photo with its stay's name before its first day (`openerPhoto`); a row opens the day
  view, which has the day's own photo on top (`DayCard.photo`, by `photoKey`),
  or else its base's, and under the title the day's weather in one row, which
  opens a sheet (`Weather.tsx`, see [Weather](#weather)). A tap on any photo opens
  it whole over the screen (`PhotoViewer` in `Photo.tsx`, through `OpenPhoto`),
  a picked one with the rest of its day's to swipe through. A stay's name at
  its base and on the day's night line, and a base's pin on the map, open the
  stay's sheet (`OpenStay`, see below); the
  sheet has the way to the stay (`stayQuery`: its `mapQuery`, else its point, which is all a trip from TREK has)
  and links its Booking or Airbnb page, on the stay's own dates and for the
  trip's `party` wherever a stay is linked (`StayCard.href`, set at load by `stayHref`), a meal's pick its map
  place, and a step
  with more to show carries a chevron (one with only its label is no button).
  On a phone the day view ends on the day's map, when it has places or ports,
  with the day's drive as a Google Maps link under it, and the
  day before and after (`DayEnd`), and a sideways swipe off the map turns the
  day (`DaySwipe`); a step's sheet shows the meal it carries, its picks linked. Kava has its day rail and map beside it. A free day, whose steps are all
  `optional`, lists them in its row and opens them. Kaart and the day maps are
  one component (`TripMap.tsx`, lazy, [Map](#map)). Kaart (`RetkMap.tsx`) is
  that map across the screen, over it a toggle where the trip has more than
  one view (Täna on a trip day with a stretch of road; Kohapeal and Kogu
  teekond on a trip with a way there, that is flights or `ports`), under it on
  a trip day the steps left today, the bases in order, each with its stay's name, which opens its sheet, and each framing itself and
  its own steps when tapped, and the whole trip as a Google Maps link. Info (`Info.tsx`) has the nights as a bar with the stays (each a
  row of its name, nights and alert that opens its sheet as
  a step's row does: address, times, details, the way there and the stay's
  own page; tonight's raised), the money as a bar
  by budget row, each row opening a sheet of the sums it adds up
  (`BudgetRow.moneyIds`) or, for an estimate, what it counts, then what is
  still to pay by date and the deposits, the checklist,
  the trip-wide notes as chips and the trip-wide links.
- **Computer**: a dark bar with Kava, Kaart and Info, and Mälestus first for a trip
  that is over. Kava
  is the day list, the day, and its map (the day's, as on a phone; the whole
  trip is Kaart's), the map the widest column at the screen's height,
  with a 16:9 photo and larger type than on a phone for the day. Kaart is the
  phone's `RetkMap` across the page, the bases in a column beside it, its
  sheets modal.
- **A day** (`Days.tsx`) is a timeline: a time column, a dot and line per
  row, rows behind in grey, now ("Praegu") and next ("Järgmisena") in the
  trip colour by the same `timelineMarks` the roadbook uses, the optional
  steps folded under "Kui aega jääb", meals and the night as chips, and at
  its end what belongs to no step: the day's notes, its before-you-go links
  and its ferry or flight. On Täna the next step's detail stands on its card
  alone, cut to three lines, and its row keeps the time and the name; the card opens the step.
- **A step** opens `StepSheet.tsx`, a native `<dialog>`: modal over the view
  on a phone, a panel over the Kava map on a computer. **A stay** opens
  `StaySheet` (in `Info.tsx`) the same way from its Info row, its photo or a
  day's night line, through the `OpenStay` context, always modal: in the
  middle of the screen from 700px. Both are `Sheet.tsx`, a history entry of
  their own (`retkStep` in `history.state`), so Back closes them, and focus
  returns to the row they came from. Where no sheet can open (the
  look-back), a stay's photo and name link its own page.

Only Täna's rows and the Kaart's steps left read the minute (`useMinutes`);
the page reads the date. Print is the roadbook's plan whatever view is open
(see [Print](#print)).

### Mälestus, the look-back

Mälestus (`MemoryPage.tsx`) is how a trip that is over reads: the hero (the
trip's hero photo, else its drawn cover) with the dates and title, the stats
band in the trip colour, Teekond as a static SVG of the road and the bases (no
MapLibre, so it reads offline) with a stamp per base, Päevad with a day's
photos (one to three: one large, the rest under it, a photo that fails to
load closes up) where picked and the other days as rows, "Rekordid" (the longest
drive, the longest stay, each only where it exists), and in the atlas the
total with "Raha täpsemalt" to Info, "Jaga sõpradega" (the Web Share API with
the trip's `khe.ee/r/<slug>/` address, a copied link where there is none, only
for a shared trip) and "Ava kava" to Päevad. A trip without days has no Päevad.
Its facts come from `tripMemory` (`memory.ts`), which reads only what the
share filter keeps but the total: `tests/memory.test.ts` asserts, for every
trip, that the shared trip gives the same look-back as the trip without its
money. The photos are the trip's picks (see [Installed app](#installed-app)),
each one's drawing or nothing standing in when it fails to load.

A day with a journal entry (`Trip.journal`, a TREK trip's) stands on its own
with it: title, words and photos, under the day's picks. A trip without a
journal looks as it did. A link carries the journal only where the trip's
`share.journal` opts in (ADR-017 point 1), plan share or look-back, and then
the words only, never the entry's photos.

A look-back share site renders the same component in the family frame, with
the drawn cover and no photos, money or buttons ([Share builds](#share-builds)).
A plan share that is over opens on it inside the trip page, with the total,
and "Raha täpsemalt" and "Ava kava" lead to its own Info and Päevad.

### The roadbook

The roadbook is the old page, now only on paper: the printed A4 plan
(`RetkTrip`'s print plan, see [Print](#print)), in plan view. It is a travel
book that is also usable while travelling. It runs hero → route → day by day → lodging register → practical
hub, in that order, because that is the order the page is used in (where are we
going, what happens today, where do we sleep, what do I need to look up). The
route sits directly under the hero, before a fortnight of itinerary; on a
trip day the page reads from today instead (below,
[ADR-005](docs/decisions/005-todays-next-step-is-marked-in-place.md)). The
itinerary is one continuous editorial timeline (a shared hairline down the
page, the date in the margin, one dominant line per day), not a stack of cards.

The first day at each base opens its chapter with one photograph, the base's
`photoKey` from the asset registry, captioned with the base name; the days
that follow at the same base carry none, so a fortnight has as many pictures
as it has beds (`openerPhoto` in `trip-resources.ts`). Stock photos until the
trip has been travelled: once it has photo picks, `withTripPhotos`
(`src/data/photos.ts`) puts the picked hero over Päevad, a day's first pick on
its day view, and the photo picked for a base at the base and on the map.
A photo that does not load leaves its place out (`PickedPhoto`).

Each itinerary day may carry a `load` (`rest` / `easy` / `active` / `heavy`),
rendered as quiet text rather than a chip. **A day is one timeline, in clock
order**, with no main-event block, and no logistics drawer. Events may carry a `kind`
(`primary` / `logistics` / `optional`): the schema asks exactly one `primary`
of a day with roles, except a free day, all `optional`. A day with roles sorts by
the clock and sets that row larger, in serif, holding the only accent in the
list; an `optional` row is marked by a dotted gutter and the word "Valikuline"
("Optional") over its label, so an alternative sits next to what it is an
alternative to instead of being filed as an extra outing, and a label such as
"Basseini asemel: …" does not read as a change of plan.
A step of a focused day other than the `primary` one may carry `highlight`:
plan view ignores it and still has one lead row, recap keeps the step
(`isRemembered` in `trip-helpers.ts`). The schema refuses it on the `primary`
step and on a day without roles, where recap keeps every row anyway.
Days without event roles keep their authored order, because their times are not
all parseable, and keep their part-of-day words in recap for the same reason. A row is time, body and toggle. A step shows its time, label
and links, and its detail clamped to two lines; a toggle at the row's end
opens the rest, because a day of paragraphs is unreadable on a phone at the
moment it is needed. A rule that governs one step (`DayEvent.noteIds`) sits
under that step with its title always visible and its body behind the same
toggle; a rule for the whole day sits under the day's meta line, before the
steps, not at its foot. The toggle is in the row only where it opens
something: a rule's body, or text the clamp hides. The section finds those in
one pass (`watchClamps` in `ItinerarySection.tsx`: `data-clipped` on the row,
set outside React state, run again by a `ResizeObserver` when the width
changes and by a `MutationObserver` when rows or their text do), so a wide
screen, where most details fit, shows few toggles. Under the detail the way
there ("Navigeeri") is the step's one control, outlined; its other links are
text links. The day's head is one line of facts (base, pace, weather), none
of them a control, with "Kaardil" and "Päeva sõit" at its end. Wherever the
pointer is coarse every control is 44px high (`@media (pointer: coarse)`), by
the pointer and not by the width. Meals are rows of the
same timeline (see [Data model](#data-model)), set no louder than a logistics
step. Within ten days of today a day's weather line
links the stop's forecast instead of showing twenty-year normals, which by
then say less than the forecast does.

The route's base list is the map's legend, one line per base: number, name,
dates, nights and the altitude from 1000 m, with one caveat line saying the
days' temperatures are averages. Each day shows its own stop's averages or
forecast link, so the legend does not repeat them.

**Trips are switched from the atlas** (ADR-003), from the shelf. The reference trips are the
demo's invented ones (`content/demo/`): `lapland-2026` for the views and the planning data,
`norra-2025` for a road with photos, `baltikum-2026` for a shared trip. The tests' atlas
(`tests/fixtures/atlas.ts`, `ATLAS_FIXTURE=1` on a dev server) adds older ones with little in
them, `praha-2024` among them for days without event roles; every day in the data has a date
since schema v23.
The home page (`/`) is the **shelf**
([ADR-016](docs/decisions/016-the-atlas-home-is-a-shelf-of-trip-covers.md),
`src/retk/Shelf.tsx`, its grouping in `shelf-groups.ts`), in the retk look
under the atlas's own header: the block mark, the language
and theme switches, then the offline line. On top are the trip under way
("Praegu reisil · päev 5/8", today's base and km) and the next trip ahead
(the days left, the dates, "kava pooleli" while planning); then the trips by
year, newest first, a trip further ahead than the next in its year. The three latest years are open,
each with its latest trip leading at double width and the rest two to a row,
three from 600px and four from 1024px; the fourth latest year is a folded row
and all earlier years one folded range ("2016–2019 · 2 reisi · 6 ööd"), each
a button with `aria-expanded` that opens in place. A cover (`Cover.tsx`) is the
trip's `heroArt` drawn on its colour with the short title, the places its title
adds ([Naming a trip](AGENTS.md#naming-a-trip)), months, nights and, where a
road route exists, the road km (`tripKm`), and links to the trip. There is no
world map and no line of trips; an address no trip has lands on the shelf.

The header mirrors the shared KHE site header from `khe-sites`
(`.site-header__brand.brand-mark`, `.site-header__context`, `.language-switcher`),
themed to this app's palette (the block mark is the family's, always Home red); it is the shared trait described in
[DESIGN.md, Family](DESIGN.md#family). The demo's photos are licensed files
with credits ([Demo build](#demo-build)).

## Map

**The map is the day plan drawn on the ground, and a door into Google Maps.**
Every pin is a step's `place` (`{ query, coords }`) and every bed is a stay's
`coords`, so there is no second list of places to keep in step (`mapPlaces` is
legacy: trips rebuilt from a location history).

### The screen's map

The retk views draw one map, `src/retk/TripMap.tsx`, without a frame, zoom
buttons or a place list. What it shows is its scope (`MapScope`), and
`scopeLines`, `scopeMarks`, `scopeBases` and `scopeFrame` in `trip-map.ts`
decide the rest:

| Scope | Where | What it shows and frames |
| --- | --- | --- |
| whole | Kaart ("Kohapeal" or "Kogu reis") | the road behind and ahead, every place; frames the trip, or its main group when flown between bases |
| today | Kaart on a trip day | the same, framed on today's stretch, flights and boat trips |
| base | Kaart, a base tapped | the same, framed on the base and its steps |
| journey | Kaart ("Kogu teekond") | the whole way from home and back: airports and ports only, no base pins |
| day | a day view, Kava | the day's stretch in ink (in the trip colour only today), the rest of the road faint, its places, flights, boat trips and ports, and the bases it wakes and sleeps at; takes two fingers, so one scrolls the page |

**A mark says what it is by its glyph, never by a colour** (ADR-015 point 4
keeps the trip colour for today): a `plane` place is a plane with its code, a
`boat` place a boat, a `walk` place footprints, anything else a dot; hollow
when optional. Its short name is `place.name` (schema v31), else the query's
part before the first comma (`shortName`). An airport's code is on its DOM
mark, so it stays offline. The other names are a MapLibre symbol layer in the
basemap's own font, so a name that would collide drops; invisible icons
reserve the room of the pins, their names and the marks. The plain offline
style has no glyphs, so there the names are left out. Steps at one spot (the
drive to an airport and the flight from it) draw one mark, the most telling.

**A leg has a start.** `place.from` (`{ query, coords, name? }`, v31) is where
a flight or boat to the place starts; it gets a mark of its own. A boat place
with a `from` draws a dash-dot line from it, thinner than the road so it never
reads as the dotted road ahead; without one there is no line. A day's
`transport.ports` (v31) lists the airports or harbours that day passes, in
order. The legs between them are drawn on that day's map, and with the flights
make the whole way (`journeyLegs`) of the journey scope; the framed group, the
road cut, the look-back and print never see them. A look-back share drops the
transport box and so the ports; a plan share keeps them.

A trip without a road (by ferry, or a flown one with no drives authored) gets
a dashed line from base to base instead, with the bases named beside their
pins (`tripLine` and `nameSide`), as does a trip flown between its bases.

### The printed plan's map

`MapSection.tsx` is the roadbook's map and is now only printed
([Print](#print)), as the whole trip. Its day view (the stepper in the card's
head, a day's numbered pins, beds and legend) is still in the file, but nothing
passes it a day.

### Places and links

The day's drive is one Google link under its map. In the roadbook it sits on
each day in the itinerary ("Päeva sõit") next to a "Kaardil" button, on a day
with pins of its own; the day's base is plain text. A step reached on foot, by transit, by boat or by plane says so in its
`place.mode` (`walk` or `transit`, schema v21, `boat`, v27, `plane`, v30; driving when absent): its
Navigate and the map popup ask Google Maps for that mode (Google cannot route
a boat and a flight is not asked for, so such a place opens as itself and its popup has no directions; a flight step has
no Navigate at all, its place being where it lands), the day's drive
(`dayStops`) and the whole-trip route (`tripRouteUrl`) skip the place, and
its pin stays. A step by rideshare has no `place` and carries a navigate
resource (a map search) instead. The whole-trip view links the trip as
one Google route through the beds in order. Google takes the fastest road
between two stops and allows nine in between, so a place marked `via` (schema
v14) is added only where that road is not the one driven, such as a mountain road
beside a tunnel. Past the nine the list is cut, so a long trip can lose its last beds. The same applies to a day: a drive whose point is the road needs a step
with a place on it, or the day link and the drawn line take the shortcut. `npm run route` fails, and
writes nothing, when a day's road is far longer than the straight line between
its stops (`road - straight > max(150 km, 2 x straight)`): OSRM takes some car
ferries, and where it has none it
drives round the sea without saying so. Such a crossing is authored so no car
leg crosses water: a sailing day with no bed and a single port location is not routed at
all, and its sailing is not drawn. The KML file for Google My Maps is setup
done once, so it sits in the practical hub (closed, not printed), not under the
map.
`src/lib/trip-map.ts` derives all of it, the drawn road line included, so the
map, the links and the KML cannot disagree. A `place.query` must resolve to the
right spot in Google itself; check it there, because a name that is right in
OpenStreetMap can land on a street of the same name. On a phone a bottom jump bar (Today/Days/Map/Stays/Essentials) replaces
scrolling; its "Days" opens the day list, and nothing sticks under the header.

### Flights

A step with `place.mode: 'plane'` is a flight, its place where it lands. It
splits the day: the morning bed, the driven places and the evening bed are cut
there, and the day's drive is the first part that goes anywhere, so a fly-in day
drives from the airport landed at and a fly-out day to the one flown from.
A long flight that is only the day's transport box (`ports`, a TREK transport
reservation) splits it the same way: the first place nearer the arrival port than
the departure port starts the drive again, so a step at the airport landed at, or
the bed, is no drive from the airport left (`withFlights`). The flights drawn stay
the steps' own.

A boat crossing does the same: a `boat` place with a `from`, on a day that
sleeps in another bed than it woke in, on the boat's far side (`isCrossing`).
The drive ends at the pier, the maps cut the road there, and the look-back and
the printed map draw the crossing as they draw a flight. Make the step a
`highlight`, or a shared look-back loses it and the cut with it. A ferry off an
island towards a bed further away than the pier left is not seen as a crossing;
its next step is `transit` or a flight, or it stays in the drive. Without a `from`
the ferry stays in the drive, as OSRM routes it. A boat trip back to the same
bed splits nothing.

A flight is drawn from data, never from the road file: from its landing
place's `from` (the airport flown from), else where the day was before it, to
where it lands (`tripFlights`), thin and dashed, and in the KML as a dated line
of its own. The road cut and the framed group below go by where the day was,
never by `from`. `npm run route` keeps the gap in the road file, so no
day's stretch or km holds a flight, and the maps cut the line (`roadPieces`)
only at an edge with one end within 5 km (a third of a shorter crossing) of a
flight's or a crossing's start and the other
within 5 km of its landing, or of that night's bed when the way there from the
airport was not the day's drive. That needs no day spans, which a share build
has none of. A long jump with no `plane` place (a trip rebuilt from a location history) stays a
solid line: nothing says it was flown.

Where flights part the bases into groups, the whole-trip view frames the group
with the most nights, its steps and its airports (`frameGroup`), and the flights
run off the edge; a base tapped under the map frames it wherever it is. A flight
day's own map frames both ends. The whole-trip Google link is the same group's:
from the airport landed at, through its beds, to the one flown out of. A trip
without a flight is drawn, framed and linked as it would be without any of this.

### Basemap

**Basemap tiles come from OpenFreeMap, via MapLibre GL.** Keyless and
account-free, so nothing secret ships in the bundle. Both maps (the printed
plan's route map, the trip page's map) go through `src/lib/basemap.ts`,
which owns the style URL per theme, the KHE ground/water tint, and the
`name:<locale>` label override. Attribution must stay on: suppressing it is
what got the previous CARTO raster basemap watermarked. Because the style is
vector, swapping the tile source (e.g. for a self-hosted Protomaps PMTiles
file on the homelab) is a change to that one module. MapLibre is heavy and
lazy-loaded from all three call sites; keep it that way, and note that
`basemap.ts` must call `setWorkerUrl` with a bundled `?worker&url` import,
because Vite does not otherwise emit MapLibre's worker chunk (the map then
silently renders no tiles).

**A map without its basemap still shows the trip.** The route line is drawn on
`style.load`, which never fires when the style cannot be fetched. `guardBasemap`
therefore switches to a bundled style, the plain ground tint, on an error before
the first style has loaded or after 8 seconds without one, and the line and the
markers draw on that. The map asks for its basemap again when the browser reports
the network back. A theme swap rebuilds the style instead of diffing it, so
`style.load` fires every time.

## Installed app

**The private atlas installs as retk and reads without a network**
([estate ADR-041](https://github.com/khelias/khe-architecture/blob/main/decisions/041-installed-apps-stay-on-their-paths-with-a-worker-each.md)).
`install/plugin.ts` runs only when the build has no `TRIPS_DATA` and neither
the share nor the demo flag, so what it adds cannot reach a public site, and
`scripts/site-check.ts` fails a share or demo build that holds a manifest or a
worker. Its sources sit outside `public/` and `src/assets/` for the same reason:
both reach every build.

**The build is in the precache.** The worker saves every file of the build; the
trips are not in it, but in the reader's answer, kept as below. The install is all or nothing: a file it cannot
fetch fails it, and the previous worker keeps its whole copy. A new worker takes
over at once and keeps the previous build's files, because a page still open on
that build loads its lazy chunks from them after the deploy has deleted them
from the server. A page two builds behind has lost those files too, so a lazy
file that fails to load reloads the page into the current build.

**A navigation asks the network first and waits 3 seconds.** A redirect, a 401
or a 403 is how Cloudflare Access, the login before the private atlas, turns a device away, and the worker then
answers with the saved shell, marked with `data-trips-signin` on `<html>`. The
app shows one line with a sign-in link. That link carries `?signin=1`, on which
the worker lets Access's redirect through to the login page, and answers a block
or a missing network with the saved shell again, since an installed window has no
way back from an error page. No answer to a navigation is stored, so a redirect or a block page cannot replace
the shell. `/cdn-cgi/` never passes through the worker, nor `/api/` but for the
reader's two addresses.

**TREK's trips are kept as read.** `/api/trips` is network first with the same
3 seconds, and the answer is kept in a cache of its own when it is the reader's
(JSON, 200, not redirected). An install reads it too, after the precache, when the
device has no copy in the build's shape, so an update that changed the shape does
not leave the road without trips. No network, a slow road, a
reader that fails or Access in the way get that copy. A picture under
`/api/trek/` is kept as the picked photos are.

**The installed app asks the phone to keep its copy.** WebKit evicts an origin's
storage when the device runs short unless its mode is persistent, and grants
persistence on heuristics that include running as a home screen app. Once the worker is
ready the registration asks `navigator.storage.persist()` if `persisted()` is false,
and never in a browser tab, which has no worker. What an iPhone home screen app is
granted is not verified from here.

**One line says when the trips on screen are the saved copy.** The worker marks a shell it
answers from the saved copy (the network gave none, was slower than 3 seconds, or
failed) with `data-trips-saved` on `<html>`, as it marks the sign-in shell. With that mark or
with `navigator.onLine` false, the atlas home and Info show "Ühenduseta · reisid seisuga
7. dets 14:20" (English "Offline · trips as of 7 Dec 14:20"): the moment is TREK's
last read, else, before any read, the build's own date (`__SAVED_AT__`, the commit date of the
family's part or, without one, of `src/data/`, which in a shallow checkout is the commit built), in the device's time. A page the worker
answered with the sign-in shell shows the sign-in line only. Ink and muted text, per ADR-015.

**A render error leaves a way back.** `ErrorBoundary` sits above `App` in `main.tsx`, so
a screen that throws shows "Seda lehte ei õnnestunud näidata." with a reload button and,
in the atlas build only, a link to the atlas home (a share site has none to
go back to, and the demo offers the reload alone), where an installed window has no browser bar. Its language comes from
`routeLocale()`, because `App`'s effect that sets it never runs when the first render
throws. It catches render errors only: a trip document that fails validation at module load
is stopped by the tests before a deploy.

**Tests.** `e2e/offline.spec.ts` opens the atlas home and, for every trip, its start, Päevad, Kaart,
Info and Mälestus at `/tagasivaade`, the days (all of the reference trips', the first and last of the
others), a step sheet and Täna (with the clock set to a trip day) cold, offline and with
Access down, at a phone's width, each with its heading and no `pageerror`.
`e2e/large-text.spec.ts` (the share and demo projects) keeps the look-back inside the width at
150 % text and at 260 px, from its top to its end, and the demo's Täna on load.

**A trip's photos come from Immich at deploy and are saved as they are viewed.**
The picks are the family's `photo-picks/<trip>.json` (a hero and one to three a day, each day an
array of asset ids, none twice), which the generated asset registry carries and
`loadPhotoPicks()` (`src/data/photos.ts`) reads in the atlas build alone: a share or demo
build's registry holds none, and `share:build` fails on any pick id; the demo's own licensed photos come in its build
alone ([Demo build](#demo-build)), and a plan share's in its own
([Share builds](#share-builds)). `npm run photos` (`scripts/photos.ts`) fetches each
pick's preview into `dist/photos/<id>.jpg` after the build, with `IMMICH_URL` and `IMMICH_API_KEY`: it fails under `CI`
without them, when Immich does not answer or refuses the key, and when no
photo is saved; a missing photo warns and is left out, and the page shows the
drawing. Being after the build, the photos are not in the precache: the worker
asks the network first for `/photos/` and keeps each photo it is given in a
cache of its own, up to 128 MB, oldest out first, as the tiles below
(`install/photo-cache.ts`), so a look-back viewed once reads offline. A 404
is passed through, so a photo withdrawn from the picks shows the drawing.
The server answers `/photos/` with `private, max-age=86400` on a hit and `no-store`
on a miss (ADR-010 point 2).

**Map tiles are saved as they are viewed, up to 100 MB, oldest out first.**
OpenFreeMap answers every file with `Access-Control-Allow-Origin: *`, so the
worker can read and store them. A tile's cache key leaves out the planet's date,
which the host moves every few days, so a saved tile still answers offline under
a newer style. Each tile's size is in its stored address, which lets the worker
add up the cache from `cache.keys()` without opening a response. The style,
TileJSON, fonts and sprites are a small fixed set kept in a cache of their own,
outside the cap. An area never viewed shows the plain map with the route.

**Installed, the header is the product view** (estate ADR-035 point 11): an inline script
of the atlas's own sets `data-khe-view="product"` when the app runs standalone,
since the one in `@khelias/ui` rejects the root path ([ADR-014](docs/decisions/014-the-installed-atlas-opens-without-an-access-sign-in.md) point 2). The rooms
menu would be gone there, but no page of the atlas draws the family header now.

## Data model

**Every trip is TREK's** and reaches the page through the reader. The atlas bundles an empty
document (`src/data/trips-document.ts`); what a family's trips were before TREK is its own
`archive/` (`trips.json` and `moved-trips.json`), which its checks read and
`ATLAS_FIXTURE=family` shows on a dev server. A document is
`{ schemaVersion, trips }`, loaded via the async seam `loadTrips()` in `src/data/trips.ts`, validated
against the zod schema in `src/data/schema.ts`, and resolved through the asset
registry, `@/data/assets` (photo/route keys -> bundled URLs). A trip
TREK holds comes from the reader instead (ADR-019), and `loadTrips()` is the
one place the two meet, without touching a component. The reader maps a
`get_trip_summary` read and the trip's overlay entry with `fromTrek`
(`src/data/trek/`): the read schema strips every field it does not name,
booking codes are scrubbed from every string, and a change in TREK's answers
fails the parse rather than drawing a half-read trip. The journal comes from
`get_trip_journal` and `list_journey_entries`: written entries on the trip's
days, without drafts, TREK's placeholders, anything written at home or an
entry's location, the words
without their Markdown and only the photos linked from Immich, which the reader
fetches with the Immich key. When TREK will not give it, the trip is still read
and keeps the journal it last had.

What TREK has no named field for is held by conventions the mapper reads, listed in
[docs/trek.md](docs/trek.md#conventions-the-reader-understands): a day note's body in its
`time`, the day's description as its subtitle, note cards and Collab, a base for a day with
no night, supplies, an optional step's price, a deposit, the footnote in the trip's
description. The days' own descriptions and Collab's links come from calls of their own
(`trek://trips/<id>/days` and `list_collab_links`), each refused on its own without
failing the trip; the token asks for `collab:read` and is asked again without it when TREK
turns the client's request away. A plan share leaves Collab's notes and links out unless its
`share.collab` says otherwise, in the one filter both share paths use.

In the atlas `loadTrips()` asks `/api/trips` and waits at most 5 seconds. A trip
the reader sends is the page's trip; the atlas bundles none (`src/data/trips-document.ts`
is empty), so with no answer, or a shape this build does not know, the shelf is empty
and shows its offline line. On the dev
server `READER_URL` names a reader to proxy `/api` to.

The reader (`server/`, one file with no dependencies beside it) reads only the
trips the overlay names, at most once a minute and only when asked, and keeps the
last good copy of each on disk: TREK failing or slow serves that copy, never an
empty document. What sits within `HOME_TRIM` of home is left out before mapping,
and a trip that still shows it is not served. Weather and roads are made in the
background at the free services' pace and join the trip on a later read. It
serves `/api/trips` (`no-store`) and, by their exact paths, the pictures a trip
shows; nothing else of TREK is reachable through it. For a trip whose overlay `share`
has `plan` it also answers `/share/<slug>.json`, the share's trip as its page shows it
(the share filter, what names someone's papers left out (ADR-017 point 4), never the journal, the places' pictures on the share's own address
`/r/<slug>/t/p-<file>` and the hero left to the drawn cover) with `max-age=60`, and
`/share/<slug>/t/<picture>`, the pictures that document names. Both are public and
limited (1200 requests a minute, all slugs): the public site's server sends
`/r/<slug>/trip.json` and `/r/<slug>/t/...` to them. A plan share's page asks for
`trip.json` on open (`fetchShared`) and keeps what it was built with when there is no
answer, as on the edge copy, which has no reader and so no TREK pictures. A trip the reader
routes (no `routeKey`, as for a trip still being planned) shows the reader's road, so while
a changed drive waits for the router (a few seconds a drive) its page draws the line from
base to base, as the atlas does; the road it was built with shows only where the reader
does not answer.

Bump `SCHEMA_VERSION` (schema-version.ts) when the stored shape
changes. Each trip carries optional per-trip section arrays (`stats`,
`itinerary`, `stays`, `meals`, `money`, `resources`, `budget`, `notes`, `checklist`,
plus map fields: `stops`, `route`, `routeCoordinates`, legacy `mapPlaces`;
the map's pins are `DayEvent.place` and its beds `StayCard.coords`);
the views and the printed plan render present sections and skip absent ones. `status`,
`TripResource.cost`, `TripResource.kind`, `DayCard.load` and `DayEvent.kind`
are enums; their localized labels live in `costLabel` /
`resourceKindLabel` / `loadLabel` in `i18n.ts`. The stored `status` is the
reader's, from the dates on the day it read TREK (`statusOf`): the hero, the atlas stats, the map pins and their legend say where a
trip stands from its dates (`tripPhase`: upcoming, under way, travelled;
`phaseLabel`). A trip has no send-off of its own (schema v34 dropped `closing`): the
look-back ends with the page's own "Head reisi!", in both languages.

**Every practical link is authored exactly once, in `resources`.** A
`TripResource` is one row - `{ id, kind, label, url | mapQuery, detail?,
price?, deadline?, cost?, kids?, days? }` - and it reaches a day by one of two
bindings, never by being retyped:

- `DayEvent.resourceIds` when it belongs to **one step** of the day
  ("navigate, at 10:15, to the visitor centre"). On a step it renders as the
  kind's **verb only** - "Pilet", "Navigeeri" - never the label, because the
  step above already names the place. Repeating it is what turned a day into
  two overlapping lists, one timed and one linked. There is no
  `DayEvent.link`: an inline URL on an event is the drift vector that put four
  registry URLs into one trip's data verbatim. The one derived link: a step
  with a `place` navigates by that place's query, the one the day map and its
  Google route use, and a `navigate` resource on the same step is not shown
  beside it (it keeps its detail in the practical hub).
- `TripResource.days` when it belongs to the **whole day** with no step of its
  own - a park alert read before setting off. These render as one quiet
  run-in line at the foot of the day; when that line wants rows, its entries
  want steps.

Both directions are derived in `src/lib/trip-resources.ts`, so neither
binding has to be repeated: `resourcesForDay` unions them, `dayResidue`
subtracts what a step took, `daysForResource` is the reverse join the
practical hub cites dates from, and `tripWideResources` is what belongs to no
day at all. Notes, stays and meals join by date the same way (`NoteCard.days`,
`StayCard.days`, `MealCard.days`), so a rule that governs three days is
written once and appears on all three. A note that governs one step has an
`id` and is named by that step's `noteIds` (the note must list the step's
date, the schema checks it); it then renders under the step and no longer on
the day (`stepNotes`, `notesForDay`). The practical hub shows on screen only
the notes that belong to no day, and every note in a print-only index.

**Every entity has an id** (schema v21): days, steps, stays, meals, notes,
money items and checklist items, plus the resources, stops and map places that
had one. An id is unique per kind within its trip, never changed and never
reused: a TREK trip's is TREK's own id behind a kind prefix (`fromTrek`, as `r123` or
`meal-45`), an older trip's 8 random characters of `[a-z0-9]` or a hand-written kebab-case
name (`ID_PATTERN` in `src/lib/ids.ts`); the schema
refuses a duplicate in a kind and allows the same id on two kinds
([ADR-006](docs/decisions/006-edits-are-named-operations-re-run-by-the-server.md)
point 4). The id, not the position or the date, keys a day's anchor when it has
no date (`dayKey`, a shape the schema still reads), a map pin (the step's id), the React rows and a checklist
tick (`khe-trips-check-v2:<tripId>`, translated once from the old index key,
which stays in place). A step's `time` is its start, `HH:MM` with an optional
leading `~`, or a part of the day, and its optional `end` is `HH:MM` after the
start; the schema refuses a range in `time`. An end-only value (`–11:00`)
stays in `time`, sorts at its hour and has no `end`. The page prints
`time–end` through `timeLabel`, in the day row, the tomorrow line, the map
popup and the KML names.

**Every day in the data has a date, and a step's time is optional** (schema
v23). The older shape, a day with only `dnum`, `mon` and `dow`, is still valid and
still read until the legacy paths go (`tests/fixtures/legacy-trip.ts` holds
one for the tests), but a data test keeps new dateless days out. A step's `time` may be absent when no source gives one, and
prints nothing; an `end` needs a `time`, and the schema refuses one without. A
`night` step has no time: `timeLabel` prints the night word (`öö` / `night`)
from the flag, in the day row, the retk day, the step sheet, Täna, the map
popup and the KML names.

**A trip may carry its own colour** (schema v22): `color`, a six-digit hex
for the light theme, shared like the title. The retk trip page derives the
dark value and the text on it (`tripColors` in `src/retk/colors.ts`), so
only one value is stored; a trip without one takes `#B8482A`.

**A meal is on the timeline, but it is not a step.** `meals` is a third
binding: a `MealCard` is `{ slot, resourceId, alternatives?, note?, time?,
days }`, it names places by registry id and never repeats them, and
`dayTimeline` in `trip-resources.ts` merges it into the day at render time. A
step that names a meal's pick in `resourceIds` carries that meal on a line of
its own under the label (one meal per step, the earliest slot first, and the
schema allows it only on a date the meal lists); every other meal is a row,
placed by its `time`, or with no time shown at its slot's place in the day
(breakfast first, lunch at noon, dinner at six, the shop run after the last
timed step). A step never links an eatery itself (`stepOwnResources`): the
meal's line or row does, and in recap where we meant to eat is planning. A
`time` is written only when a step, a note or the travelled
record gives one: invented hours are what once buried a day's four real
times under a dozen made-up ones. A meal never becomes a `DayEvent`, because
a step with a `place` is a map pin and a route waypoint
(`road-route-*.json`), and where the day eats must move neither. The today
view counts a timed meal as a row to head for. Keep `note` to the one thing
that would change what you do (a closing time, a crowd, a park with no food
of its own); hours and descriptions belong on the resource. The practical
hub lists eateries only in its printed index. Day identity is the ISO `date` -
do not add a parallel `id` field - but `resourceIds` resolves by resource id,
so it works on legacy days that have no date to join on.

**Every sum lives in one money register.** `money` holds `MoneyItem`s,
`{ label, amount, status, date?, how?, stayId?, resourceId? }`, with `status`
one of `paid`, `due`, `optional` and `deposit`; `amount` is free text with
its currency, since one may read "100 EUR (US$110)" or "10 EUR per 24
hours". A thing to do by a date that costs money if missed (buy the tickets,
cancel the booking we no longer need) is a `due` item. A stay's free
cancellation is its own `StayCard.cancelBy` (`YYYY-MM-DD` or
`YYYY-MM-DDTHH:MM`, local), not a `kv` row. The practical hub's "Raha"
reads `moneyTodo` (every `due` item and every cancellation still
open, by date), then deposits, optional sums and, closed, what is paid; a
`due` item whose date has gone says "tähtaeg möödas", since the page cannot
know it was paid; the line under today's subtitle shows what is paid today.
**A stay's sums live on the stay.** A stay lists its own items, in place of
`price`, which only a trip without a register still reads, as rows of what,
amount and where it stands, with its free cancellation under them while it is
still open. The hub's register and the stay use one row (`MoneyRow`), so they
read alike. On screen the hub leaves out a stay's paid and optional sums, the
rule of ADR-001's fourth point (the hub does not repeat the days) applied to
stays; a deposit still out and a sum still to pay stay in the hub, and print
has every row, so the paper register is whole. The budget is a plain table
with the authored total: its amounts are ranges in two currencies, and bars
drawn from them claimed a scale they do not have. A ticket's `deadline` shows with its sum. The
ticket list stays as the printed booking index. Planning layer: share and
demo builds drop `money` and `cancelBy`, a plan share (ADR-017) excepted. The budget stays the plan's
estimate and the checklist its own list, untouched mid-trip because its
ticks are stored by item id.

**Dates are computed, never authored as text** (schema v19). A trip has its
`startDate` and `nights`; its last day is `startDate` plus `nights`, or its
last dated itinerary day when that is later (`tripLastDay`: a flight home over the
night lands a day after the last bed), and the hero
writes the range from the two when the trip has a day plan, the month and
year when it has none. A base has its `from` and `nights`, and the day it is
left is the next base's `from`; a stay's span runs from the first of its
`days` (the nights slept) to the morning after the last. The schema refuses
bases that do not chain, a stay with a gap or with a night count other than
its days, a count of nights that is not a whole number and a day that does
not exist, and
`formatDateRange` in `i18n.ts` is the one place a span becomes text, in the
page's language. Where a trip stands against today (`tripPhase`) comes from
the same dates.

**`Stop.weather` is generated, never authored.** `scripts/weather-normals.ts`
writes it from the Open-Meteo ERA5 archive, over the nights slept at the base
(numbers stored before schema v19 were fetched for the span then authored as
text, which for some bases ran a day longer, until the next run): `basis: 'normal'` is the mean of
the same calendar window across twenty years for a trip still ahead,
`observed` is what actually fell once the trip has been travelled, and the
page labels which. Do not hand-edit the numbers and do not add prose about
the weather to the data - the wet share is turned into words by
`weatherCharacter()` in `i18n.ts`, so it stays localized and stays honest.
Two things the script depends on: ERA5's ~25 km grid is hopeless in the
mountains, so every stop is resolved against a 90 m elevation model and the
archive is asked to downscale to that height (without it a high viewpoint comes
back with the weather of the valley its grid cell is centred on);
and a stop's `coords` are therefore a weather input as well as a map marker,
so a marker dropped loosely "near" a place will quietly produce the wrong
climate. A day spent away from its bed names the base whose weather governs
it in `DayCard.weatherStopId` rather than carrying numbers of its own.

### Weather

A day's row shows a drawn sky, the day's and the night's degrees and where they
come from ("tavaliselt sel ajal", "mõõdetud" or "prognoos"); its sheet adds
the rain, and a link to the data's source. From today to nine days ahead
(`forecastForDay`) the page asks Open-Meteo for the live forecast itself
(`src/lib/forecast.ts`): no key, no server of ours, CC BY 4.0 and free for a
site without ads. The base's point, rounded to about a kilometre, and the
reader's address are what reaches it, on a plan share too, as with its map
tiles. It is the one thing a trip page fetches
besides map tiles and photos, and nothing depends on it: without an answer
(offline, the service down) the row keeps the stored averages. The demo never
asks, since its stops carry no `forecastUrl` and its clock stands still. The
printed plan keeps its line of normals and its forecast link. The browser tests
cannot reach the service (`playwright.config.ts`); one that wants a forecast
routes its own.

## Print

**The trip page is a printable document, not just a screen.** `styles.css`
ends with an `@media print` block that turns a trip into an A4 plan for the
car: site chrome and dead controls hidden, light palette forced (the dark
tokens ink a whole sheet), a 10.5pt root so a fortnight fits in ~17 pages,
`break-inside: avoid` on the small units only, and link hrefs spelled out.
Five non-obvious constraints, each of which silently broke the PDF before:
- Collapsible blocks must collapse by **class**, never the `hidden`
  attribute. Tailwind's preflight ships `[hidden] { display: none !important }`
  in `@layer base`, and for important declarations the cascade *reverses*
  layer order - an unlayered `!important` is the weakest of all - so no print
  rule can reopen it, and every collapsed section printed as a bare heading.
  `Disclosure` therefore keeps its body in the DOM behind `.is-collapsed`.
- `break-inside: avoid` belongs on the small units (`.dayrow`, `.stay`,
  `.transport`, `.daynote`; the print block has the list), **not** on `.day`. A roadbook day is far
  taller than the old card, and avoiding a break inside it pushed whole days
  onto fresh sheets and left ~40% of every page blank.
- A4 is ~794 CSS px, so every `@media (max-width: 900px)` phone rule applies
  in print. Multi-column registers (`.stay__grid`, `.route__grid`) need an
  explicit print grid, or the PDF silently gets the stacked mobile layout.
- Chrome's print dialog has "Background graphics" **off** by default, so
  anything whose meaning lives in a background colour (map markers and key,
  the dark `.transport` panel) needs `print-color-adjust: exact` or an
  explicit light restyle.
- `MapSection` passes `canvasContextAttributes: { preserveDrawingBuffer:
  true }`; without it WebGL has discarded its buffer by the time printing
  rasterises, and the map prints blank while its HTML markers still draw.
- MapLibre only resizes through an async observer, which gets no turn before
  the print snapshot, so the canvas arrives at its screen size. The stage is
  therefore a fixed pixel height (`480px`, `400px` on a phone, `340px` in the
  wide layout's column; no `vh`/`rem`, which both shift on paper), and the
  print rule keeps the stage at that screen size and scales it to the sheet
  with `zoom`: down when it is wider than the sheet, up by at most 1.3 and
  centred when it is narrower (the wide column, a phone). The size is
  `--map-px-w` and `--map-px-h`, which `MapSection`
  publishes **only outside print** - measuring under `zoom` is a feedback
  loop that collapses the map to nothing. The map is drawn at a pixel ratio
  of at least 2, so the scaled-up canvas stays sharp. The same observer also calls
  `instance.resize()`, because the map mounts inside a grid column that has
  not laid out when the lazy chunk arrives, and MapLibre fixes its canvas size
  at construction (the route map otherwise renders 48px wide in a 661px
  stage). MapLibre's own `trackResize` is off: its observer does not skip
  print, redraws the canvas at the zoomed-out stage width, and the sheet
  then shows only the western half of the route.

Nothing may be wider than the sheet: Chrome then shrinks the whole plan to
fit, and every page prints smaller than the 10.5pt root. A `white-space:
nowrap` line of prose did that for months (the stay price, now money rows),
and the plan printed on 23 sheets instead of 31.

What the screen shortens, print restores: a step's detail prints unclamped
with its notes in full and no toggle, a day's weather prints its normals
rather than the forecast link, and the hub prints every note once as an index
(`.print-only` / `.screen-only` utilities in `styles.css`).

The wide layout is `screen` only, so paper is one column whatever window it
is printed from, and the day bar, the day list, the map stepper's buttons and
the links to other trips are not printed. `capture` prints the car copy from
a 1024px window, where the map is as wide as the page and so as wide as the
sheet; printed from the wide layout it is the column's map, scaled up and
centred.

A plan printed on a trip day prints the days before the route (ADR-005), with
the same content: the folded past days and today's rows done print in
sequence without their toggle, and the line under today's subtitle, the row
marks and the lower hero are screen only.

The atlas's retk page prints the same plan: `RetkTrip` mounts `PrintPlan`
(the roadbook's hero, route, days, stays and hub, light), and the view is
hidden on paper. The text sections mount while printing (`usePrinting`, the
`print` media query or `beforeprint`), in time for the snapshot. The route
map would not be: the browser's own print snapshot waits for nothing, and a
map that starts loading at `beforeprint` prints as its markers on a blank
card. So on a computer (`useWide`) the plan's route map mounts once the page
is idle (`useIdle`), on screen `visibility: hidden`, `height: 0`, `contain:
paint` and `--print-sheet-px` wide, so it has drawn at the size the print
rule expects; a print in the page's first seconds may still beat it. On a
phone it mounts only while printing, so no second map loads tiles on mobile
data, and a print from the phone may get there first.
A page-wide locator for a map element in `e2e/` therefore finds two maps on
a computer: scope it to `getByRole('main')`.

When changing map or trip-page layout, re-check the PDF, not just the screen.

## Design system

**Warm design system, hand-written CSS.** `styles.css` imports Tailwind and
maps design tokens to CSS variables in `@theme inline { ... }`; light and
dark follow `prefers-color-scheme`, and the shared header toggle overrides
it with `data-theme` on `<html>`, which an inline script from
`src/lib/theme-head.ts` sets before first paint. The demo shares its choice with
khe.ee's other pages (`khe-theme`); the atlas and a share keep their own. The
single-scroll sections use hand-written class selectors. Tailwind utilities
remain available; there is no component library, and the one overlay, the
phone's day list, is a native `<dialog>`. Path alias `@/*` maps to `src/*`.

The palette, type, radii and the one-accent rule are in
[DESIGN.md](DESIGN.md), checked against `styles.css` by
`tests/design-tokens.test.ts` and rendered live at `/design-preview.html` on
the dev server.

The atlas's trip page has its own sheet, `src/retk/retk.css`, scoped to a
`.retk` root so the other builds do not change (ADR-015, estate ADR-035
point 15): Bricolage Grotesque from `src/fonts/`, its own light and dark
grounds, ink, lines and nav, and two colours with fixed jobs. The trip
colour (`Trip.color`, a default when unset) marks now and today; `colors.ts`
derives its dark-theme value and the text on it, and `tripColorStyle` sets
them as `--retk-trip*` on the root. The brand orange fills the primary
action and the active nav item. Its base rules for links and buttons have
no specificity (`:where(.retk)`), so a component's own class wins; the
roadbook pieces it reuses (the checklist, the money rows) take its ink
through the variables they read. `tests/retk-colors.test.ts` holds the
contrast of every trip's colour in both themes, and `tests/design-tokens.test.ts`
holds `DESIGN.md`'s `retk-*` tokens against `retk.css`.

## Share builds

**A shared build removes what it must not show; it never hides it.**
`src/data/share.ts` filters the stored document - a component can only hide
a field, and anything still in the bundle is readable in devtools by whoever
holds the link. A share page is the look-back, and `tripMemory` reads nothing
the filter drops but the atlas's total: `tests/memory.test.ts` asserts, for
every trip, that the shared trip gives the same look-back as the trip without
its money, so a look-back that starts reading a dropped field fails there.
Which rows of a day survive is `recapEvents` in `src/lib/trip-helpers.ts`.
Stops, stays and days lose their `photoKey`, since the look-back draws none, and
`heroImageKey` stays for the page's `og:image` alone. A surviving step keeps no link to
an eatery any meal names, even an `info` one: the meal register is planning,
and so is where the step meant to eat. Every function in that module is an **allowlist**: a field
added to `StoredTrip` fails the build until it is classified, because a field
nobody thought about must not ship by default.

A trip document is not the only data source: the asset registry is a second one the filter
cannot see. `trips.ts` imports it by its aliased path `@/data/assets`, which `vite.config.ts`
points at a module `scripts/asset-registry.ts` generates with the exports of
`src/data/assets.ts` (empty itself). For the atlas it holds every file of the family's
`assets/`, `roads/` and `photo-picks/`. For a build from a filtered document (`TRIPS_DATA`,
share and demo) it is written from the document: only the photos the document
references, no photo picks and no route polylines or day spans, but for a document that keeps
a `routeKey` (a hand-made one, not a share): its `road-route-<key>` files
from beside it, which `npm run route -- --file <document>` writes, and
`npm run weather -- --file` fills its weather. A shared document inlines its
route (`withInlineRoute` in `share.ts`), so a shared day map has its pins and
beds but no highlighted stretch. A share
keeps only a roles day's `primary` row and its highlights, and their `place`
with them, so a shared day's drive link and the whole-trip link are built from
those places and beds only, and a step marked `highlight` is published with
its label and place: mark one on a shared trip knowing that. The ids of days
and steps ship too, and a step's `end` and its place's `mode`: ids are random,
not planning data, and the leak checks skip strings under 12 characters and
look for hyphenated, dated or capitalised ones, which a random id is not. The private atlas
bundles every photo of its `assets/`, so those are stock and
**private imagery never goes there**: it comes from Immich at deploy.

Nothing that sits on top of home may ship. `scripts/home-trim.ts` finds a point within the
radius in every coordinate of a document, as a number pair or in text (`lat,lng`,
`lat=..&lon=..`), and in every `road-route-*.json` polyline, which a shared document inlines;
the demo build and the tests of a private atlas's own data run it, and the reader leaves such
points out. `npm run trim:home` removes
imported `routeCoordinates` points of the archive at source and reports the rest with a
non-zero exit. A road polyline is
not trimmed, because its `.days.json` spans index into it by vertex; a hit
there means a bed or step it was routed from is at home, and the fix is to
move that and rerun `npm run route`. The coordinate lives in a gitignored
`home-trim.local.json` or in `HOME_TRIM`, never in a repo. A git worktree reads the main
checkout's file, and a config that is present but malformed (a string coordinate, a radius of
zero) fails instead of skipping.

A trip is shareable only through `share: { slug }` in the data, and a trip
that has not happened yet needs `allowUpcoming` on top - sharing it also
announces the dates the house is empty.

A share build sets `VITE_SHARE_BUILD=1`, which `build-mode.ts` folds to a literal:
no atlas, no links to other trips, and the single trip renders at `/`
whatever the path. Someone sent one link should land on that trip, not on a
browsable index of where the family has been. The trip renders as its
look-back (`Memory` in `MemoryPage.tsx`) in the family frame under the family
header, with its drawn cover and no photos, total or buttons: the filter has
already removed the money, and photos stay in the family atlas.

**A trip with `share.plan` is shared whole**
([ADR-017](docs/decisions/017-a-trip-can-be-shared-whole-as-its-plan.md)), so
what this section says about removing the planning layer and about the
look-back does not apply to it. `toPlanTrip` carries every stored field but
`share`, the stops', stays' and days' stock photos with it, under an allowlist guard
of its own; the journal only where `share.journal` says so, and never for a TREK
trip's plan share. `share:data` also reads the trips the overlay names from the
reader's `/api/trips` (`TRIPS_API_URL`) while it names any,
and fails the deploy unless all of them come; the site checks compare each site with
the trip as read (`output/share-source.json`). `share:build` builds it with `VITE_SHARE_PLAN=1`: the base is the atlas's
`Shelf` with the one cover, the cover opens
`RetkTrip` at `reis`, its views sit right under the base and its way back
leads to the shelf (`planRoute`, `planPath`), and the build copies
`index.html` to each view's path (`planViewPaths`: `reis`, `paevad`, `kaart`, `info`,
`tagasivaade`, `paev/<id>`), which the share server's `try_files $uri $uri/`
and the edge copy serve as they are. For that site the check skips the planning
fields and strings, keeps the other trips' titles, photo picks, install files,
asset base and head, and fails unless every planning field the trip has is in
the shipped document and the budget's total in the built bytes. On either kind
of site another trip's title is not looked for when the shared trip says the
word itself (`otherTripProse`: a city's trip, on another flown
through that city's airport); summaries always are.

**A plan share carries the family's photos when the trip's picks file has
`"share": true`** (ADR-017 point 1). `scripts/share-photos.ts` copies what
`npm run photos` left in `dist/photos/`, so it runs after that step, into
`output/share/<slug>/photos/` as `01.jpg` and on, leaves out a day or base the trip
no longer has, refuses a file with anything but its picture and colour profile
(EXIF, XMP, a comment), and writes the picks by those names into `photos.json`. `vite.config.ts`
(`SHARE_PHOTOS`) makes the module for `public-photo-urls.ts` from it, as it does for
the demo, so Vite hashes them into `assets/`, `loadPhotoPicks()` hands them to the
same pages as in the atlas, and the check for pick ids and a `photos/` folder holds as
it is. The picked hero is then the `og:image`. A photo that was not fetched is
left out with a warning; with none it fails under `CI`, and elsewhere the site is built
without photos. Taking `plan` off the share takes the photos off too.

The share build also writes its trip into the static `<head>`
(`src/data/share-head.ts`, applied by a build-only plugin in `vite.config.ts`
that exists only when `VITE_SHARE_BUILD=1` and `TRIPS_DATA` are set). Link
preview scrapers read the HTML as served and never run the app, so without it
every shared link would preview as the generic atlas. The head is Estonian,
because the page defaults to it and a static file carries one language. The
`og:image` is the hero photo's own hashed asset (the picked one where the share has
photos), found in the bundle by its
source path; a trip whose hero photo is not in the bundle fails the build.
Scrapers such as WhatsApp drop a relative `og:image`, so `npm run share:build`
takes `SHARE_BASE_URL` and makes it absolute as `<base><slug>/assets/...`;
without it the URL is root-relative.

`SHARE_BASE_URL` also sets where the site is served: its path plus the slug is
the Vite `base`, so a site deployed at `khe.ee/r/<slug>/` loads
`/r/<slug>/assets/...`. A look-back share does not care about the path
(the one trip renders wherever it is, and the locale switch keeps
`pathname`), and a plan share reads its view from the path below the base, so
the base is the only thing that has to follow. A wrong one is a white page, which
the leak check cannot see, so `share:build` also fails when `index.html`
references an asset outside the base. Each site still writes its own
`robots.txt`, but that only counts when a site is served at a host root; under
`/r/` it is `khe.ee/robots.txt` (`Disallow: /r/`, in `khe-sites`) and the
landing nginx's `X-Robots-Tag` that keep crawlers out.

Traps, each hit once:

- The asset registry leak was found by building a share site, not by reading
  code: one trip's site carried another trip's polyline inlined into
  `index.js`. Pruning unreferenced photos found nothing to remove, because
  a registry written by hand genuinely references them all. Stubbing the polyline imports
  fixed the line but kept the registry's keys, so every share site still
  carried an upcoming trip's id and its photos' file names. A module generated
  from the document works where pruning did not: it is written from what the
  document references, so the other trips never appear in it to be removed.
- The home-trim guard skips when no coordinate is configured, because a
  machine that cannot know where home is must not report the data clean. It
  first read its config relative to `import.meta.url`, which is not a `file:`
  URL under vitest, so it skipped itself and passed against data that still
  had home points in it. It is now checked both ways round. Skipping is for a
  repo with no home to guard: where a private atlas's own data is tested, `HOME_TRIM` is a
  repository secret, and under `CI` a skip fails, so a missing secret cannot turn the
  check off.
- `npm run share:build` checks the built bytes: it reads the planning fields
  off the source trip and greps the served site for them and for every other
  trip's title. The grep skips values under 12 characters (prices, dates,
  amounts collide with the app's own text), so the shipped document is also
  checked for any planning field at all (`planningFieldsLeft`), whatever its
  value. It deliberately does not ask the filtered document what was
  dropped; a check that did would have nothing to look for on the day the
  filter stops filtering. Verified both ways: a filter that let `notes`
  through was reported and exited non-zero. The record half it compares
  against is the source trip with the planning fields cut out of a copy, not
  every string minus the planning ones: an official link can be named
  exactly like the itinerary step it belongs to, and subtracting by value
  reported the surviving step as a leak. The same run checks the static head.

## Demo build

The public demo at `khe.ee/trips/`
([ADR-018](docs/decisions/018-the-public-demo-is-invented-trips.md)) is the
atlas with an invented family's trips to real places. **Nothing of the
family's reaches it**, and it shows every view: the shelf, and per trip Täna,
Päevad, a day, Kaart, Info, Kava and Mälestus at `/<trip>/tagasivaade`.

The trips are saved, invented TREK answers in `content/demo/trek/`
(`overlay.json` and `trip-<n>.json`, the shape of `tests/fixtures/trek/`), in
Estonian only, with the road files of the three trips that have one beside them
in `content/demo/`. `npm run demo:data` (`scripts/demo-reads.ts`) maps each
answer with the reader's own `fromTrek` at the demo's date, gives the stops
their saved weather (`content/demo/trek/weather.json`, in the generator's cache
format, made once by `npm run demo:weather` with the network, the live forecast
link left out, since it would show some other day's weather beside the frozen
one) by the key the reader's generator would ask with (`withSavedWeather`), so
the build reaches no network and no TREK and a stop with no saved weather stops
it. It writes the document
into `output/demo/` with the road files, no share filter, and
refuses a `heroImageKey` or `photoKey`, which would name a photo of a family's
`assets/`, a `forecastUrl`, a `share` (no share site is built from the
demo), and a read that holds a
booking code, a member's address, a picture or a reader address
(`demoReadProblems`, `scripts/demo-reads.ts`). The home check reads the saved
files too, since git publishes what the mapper drops. The hand-written document the answers were made from is
`content/demo/archive/trips.json`; `scripts/trek-compare.ts --overlay
content/demo/trek/overlay.json` and `tests/demo-trek.test.ts` hold the answers
against it. A change to a demo trip is made in its read: edit
`trip-<n>.json`, keep the conventions of [docs/trek.md](docs/trek.md), and rerun
`npm run demo:weather` only when a stop moves.

The photos are `content/demo/photos.json`: each trip's hero and one to three a
day by file name under `content/demo/photos/`, the shape of
a family's `photo-picks/`, and per file its author, licence (CC0, CC BY, CC BY-SA
or the Unsplash License, `src/data/demo-photos.ts`), licence link and source.
In the demo build `vite.config.ts` swaps `src/data/public-photo-urls.ts`, empty
elsewhere, for a module generated from it that imports each picked file, so
Vite hashes it into `assets/` and no source path ships; `loadPhotoPicks()`
hands the shelf, the covers and Mälestus the same `TripPhotos` as the atlas's
picks, and `withTripPhotos` puts them on Päevad, the days and the bases as it
does the atlas's. Each hero is also in `content/demo/covers/` at 800 px,
which a phone takes for the covers on the shelf. The credits
close the trip's Info, one line a photo, "suurust muudetud". `tests/demo-photos.test.ts` fails on a file without full credits, with
another licence, wider than 1600 px or carrying Exif.

`VITE_DEMO_BUILD=1` makes `buildMode` (`build-mode.ts`) `demo`: the home page is the
atlas's shelf under the family header, which says "Väljamõeldud pere" under the
name (estate ADR-035 point 11), with the frozen date at the shelf's end, and a trip
path goes through `parseTripRoute` to `RetkTrip`, as in the atlas. There is no worker, manifest or
sign-in line; a path that names no demo trip goes
home and the address bar says `/trips/`. The clock stands still:
`useToday()` and `useMinutes()` (`src/lib/use-now.ts`) return `DEMO_TODAY`
and `DEMO_MINUTE` (`demo-copy.ts`, 2026-12-09 at 11:40) as wall-clock values,
so every time zone and month sees the same day; `tests/demo-clock.test.tsx`
renders the shelf and Täna in Pago Pago and Tokyo in July. Routing is
base-aware (`routeSlug` strips `import.meta.env.BASE_URL`, `routePath` adds
it), so the same code serves `/` in the atlas and `/trips/` in the demo.

`npm run demo:build` builds under `--base /trips/` into `output/demo/site`
with a static head of its own (title `retk · KHE`, an Estonian description,
khe-sites' `share/trips.jpg` as the link preview, `noindex` kept), writes a copy of `index.html` at every view and day of every
trip (`tripViewPaths`), so a reload answers on the edge copy too, and
fails on any coordinate or road point within the home radius (where `HOME_TRIM` gives one),
on an asset outside `/trips/` (the
khe.ee consent banner excepted), a missing consent banner, a manifest or
worker, and the private atlas's head. It writes no `robots.txt` (ADR-018
point 6). Whether anything of a real family's is in it cannot be told from here: the private
repo searches this repo and the built demo before either is published (ADR-018 point 3).
