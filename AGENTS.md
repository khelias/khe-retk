# khe-retk

Workspace-wide rules (push, review, docs, estate ADRs) are in [khe-workspace
`AGENTS.md`](https://github.com/khelias/khe-workspace/blob/main/AGENTS.md).

retk, a trip atlas: a shelf of trip covers, and per trip a set of views (Täna,
Päevad, a day, Kaart, Info, Kava, Mälestus) in its own look. One code base makes three builds:

| Build | What it shows | Where |
|---|---|---|
| atlas | every trip, all views, installable | a private instance, behind a login |
| share | one trip's look-back, or its whole plan with `share.plan` | `khe.ee/r/<slug>/` |
| demo | an invented family's trips, all views, clock frozen | `khe.ee/trips/` |

TREK holds the trips and this app only reads them, through a small reader
([ADR-019](docs/decisions/019-trips-are-read-from-trek.md)). Print is the
roadbook's A4 plan for the car. Reference trips in the tests' invented atlas:
`lapland-2026` and `norra-2025`, and `praha-2024` for days without event roles.

**This repo is public, and every trip in it is invented.** The instance's own trips,
photos and roads are in a private repo, khe-trips, which also holds its deploy. No
real trip, place of one, date, person, booking or home coordinate comes here, in a
file, a commit message or a pull request: a commit that names one cannot be taken
back. The private repo's search runs in the workspace's commit check for this repo
and finds what does.

Read before changing an area: [ARCHITECTURE.md](ARCHITECTURE.md) (page design,
map, data model, print, share and demo builds, installed app, with the traps),
[DESIGN.md](DESIGN.md) (tokens, type, radii),
[docs/trek.md](docs/trek.md) (editing trips, the conventions the reader
understands, restoring a past trip) and [docs/decisions/](docs/decisions/).

## Stack

React 19, Vite 8, MapLibre GL, Zod 4, Tailwind v4 with hand-written CSS (no
component library), Vitest with happy-dom, Playwright. Node 26 (`.nvmrc`),
strict TypeScript with `noUncheckedIndexedAccess`, `@/*` is `src/*`.

- TypeScript is two packages on purpose: `@typescript/native` (TS 7) supplies
  `tsc`, and `typescript` is aliased to `@typescript/typescript6` because
  typescript-eslint does not support TS 7 yet. A plain Renovate bump of
  `typescript` to 7 breaks lint.
- The one server is the reader (`server/`), TypeScript on Node with no database.
- `@khelias/ui` is pinned exactly and never automerged by Renovate
  ([estate ADR-014](https://github.com/khelias/khe-architecture/blob/main/decisions/014-shared-ui-packages.md)).
- The shelf and the trip page (`src/retk/`) draw their own look; the look-back
  share sites and the demo carry the family header
  ([estate ADR-035](https://github.com/khelias/khe-architecture/blob/main/decisions/035-family-shell-and-design-check-with-its-exceptions.md)
  point 15). `npm run lint` ends with `khe-design-lint` against
  `khe-design-lint-baseline.json`; a shadow takes a `design-lint-allow` line
  with its reason.

## Commands

`npm run dev` / `build` (app into `dist/`, reader into `dist-reader/`) / `lint` /
`typecheck` / `test` / `test:e2e` (`npx playwright install` the first time).

- **A plain `npm run dev` shows no trips**, since the atlas bundles none:
  `ATLAS_FIXTURE=1 npm run dev` shows the tests' invented atlas,
  `READER_URL=<reader> npm run dev` a reader's trips. `test:e2e` starts its own servers on
  5190-5194 and stops when one is taken. The worker exists only in a production build.
- **`FAMILY_DIR` names a folder of real trips**, kept outside this repo: `family/`
  by default, which is gitignored, and an empty value for none (`scripts/family.ts`,
  with what the folder holds in [ARCHITECTURE.md](ARCHITECTURE.md)). Vite, Vitest and
  every script find it only through that; the tests, the demo and a plain build need none.
- `LIVE_BASE_URL=<site>/ npm run test:e2e -- --project=share` checks a live
  site's large text only; the rest of the project still reads the local server.
- `npm run capture -- <dir>` takes the visual regression sweep and the A4 PDF;
  it needs a dev server with the same trips (`ATLAS_FIXTURE=1 npm run dev -- --port 5179`, or
  `BASE_URL`). `PDF_ONLY=1`
  makes only the PDF, `ONLY=<regexp>` only the shots it names.
- `npm run demo:build` builds and checks the demo, `share:build` the share sites of
  `FAMILY_DIR`'s trips, into `output/`. Change a
  demo trip as [docs/trek.md](docs/trek.md#the-demos-invented-answers) says.
- `npm run route -- --file <document>` and `weather -- --file <document>` are for
  a document given by hand or a restored trip's road; the reader does TREK's own.
  They take `--dry` and `--trip <id>`. `route` writes the road files beside the
  document.
- `npm run trim:home` needs `FAMILY_DIR` and the gitignored `home-trim.local.json` or `HOME_TRIM`.
- `npx tsx scripts/trek-compare.ts --reads <dir> | --live <url> | --saved <file>`
  lists what a TREK trip lacks against its entry in `--archive`; it always exits 0.

## Layout

```
content/demo/  the demo's invented TREK answers and licensed photos
src/retk/      the shelf, the trip page and the look-back, with their retk.css
src/components/  the app shell and the printed plan (trip/, sections/)
src/data/      schema, types, loadTrips(), the share filter (share.ts), the demo;
               trek/ maps a TREK trip to a stored trip
src/lib/       dates and text, joins (trip-resources), the map, theme, clock
install/       the installed app: manifest, service worker, caches, kill-switch
server/        the reader
scripts/       build, check and data scripts
tests/, e2e/   Vitest and Playwright; fixtures in tests/fixtures/, all invented
design-preview.html  dev-only token preview, in English
```

## Rules

1. **No `any`.** Trip data uses the types in `src/data/types.ts`; new
   parameters and props are typed explicitly.
2. **One source per trip** (ADR-019): TREK, read through the reader and loaded
   only through `loadTrips()`; photo picks only through `loadPhotoPicks()`. A new
   trip is made in TREK and gets an entry in the instance's `trek-overlay.json`; all are
   edited only in TREK ([docs/trek.md](docs/trek.md)). Bump
   `SCHEMA_VERSION` when the stored shape changes.
3. **Author every fact once and join it.** A practical link is one
   `TripResource` in `resources`, bound to a step by `DayEvent.resourceIds` or
   to a day by `TripResource.days`; there is no `DayEvent.link`. Notes, stays
   and meals join by ISO date. A meal is a `MealCard`, never a `DayEvent`: it
   renders on the day's timeline (`dayTimeline`), inside a step that names its
   pick or as its own row, and carries a `time` only when one is known. A step
   with a `place` is a route waypoint, so never delete one to tidy meals. A
   focused day has one `primary` step, or none when every step is `optional`
   (a free day); another step worth remembering is
   marked `highlight`, which a shared trip keeps beside it. An
   amount and whether it is paid is one `MoneyItem` in `money` (a stay's by
   `stayId`), a stay's free cancellation its `cancelBy`; neither goes into
   `price`, `kv` or a step's prose. A date span is never text: the hero's
   comes from `startDate`, `nights` and the dated days, a base's from its
   `from` and `nights`, a stay's from its `days`. Every day, step, stay, meal,
   note, money item and checklist item has an `id`, unique in its trip and
   kind, never changed or reused, in lower-case kebab-case (`ID_PATTERN`).
   See [Data model](ARCHITECTURE.md#data-model).
4. **`Stop.weather` is generated** by `npm run weather`, or by the reader for a
   TREK trip, never hand-edited, and a stop's `coords` are a weather input as
   well as a marker.
5. **User-facing text is a `Text` value** rendered through `t(value, locale)`,
   authored as `{ et, en }` in data and as inline `{ et, en }` literals in
   components. There is no English-to-Estonian lookup: a bare English string
   ships untranslated.
6. **No setState inside `useEffect`.** Use lazy initial state or subscription
   callbacks. `react-hooks/set-state-in-effect` enforces it; do not suppress.
7. **Every map goes through `src/lib/basemap.ts`**, stays lazy-loaded, and
   keeps attribution on. A `place.query` must resolve to the right spot in
   Google Maps itself; check it there. See [Map](ARCHITECTURE.md#map).
8. **The trip page is also a printable document.** After changing map or
   trip-page layout, re-check the PDF, not just the screen; the traps that
   blanked it before are in [Print](ARCHITECTURE.md#print).
9. **Two colours with fixed jobs** in the retk look
   ([ADR-015](docs/decisions/015-the-trip-page-is-views-in-its-own-look.md)):
   the trip colour marks now and today and is the ground of the trip's
   cover (its `heroArt` drawn in shades of it), of a day's weather drawing and
   its rain drops, and of the look-back's stats band, and the brand orange fills the primary action and the active nav
   item under dark text. Any other hue is a bug, but for a cover's few fixed
   drawing colours (sun, moon, snow, leaves, a cottage) in `src/retk/Cover.tsx`; a
   surface (card, chip) groups only where the design has one. The printed
   roadbook keeps its one accent and no cards. See [DESIGN.md](DESIGN.md); a colour change updates it too, or
   `tests/design-tokens.test.ts` fails.
10. **A shared build removes what it must not show; it never hides it.** The
    filter in `src/data/share.ts` is an allowlist, so a new `StoredTrip` field
    fails the build until classified, and the look-back reads nothing it
    drops but the atlas's total (`tests/memory.test.ts` asserts it). A trip is shared only through `share: { slug }`,
    and an upcoming one also needs `allowUpcoming`. The journal ships only where
    `share.journal` opts the trip in. Notes, meals, `money`,
    the budget, the checklist and a stay's price, `cancelBy` and `kv` are
    planning and never ship, except from a trip marked `share.plan`, whose
    link is its whole plan
    ([ADR-017](docs/decisions/017-a-trip-can-be-shared-whole-as-its-plan.md)).
    See [Share builds](ARCHITECTURE.md#share-builds). The public demo holds
    no real trip at all
    ([ADR-018](docs/decisions/018-the-public-demo-is-invented-trips.md)): its
    trips are invented, its photos licensed with credits, and every commit is
    searched for private data before it is made. See [Demo build](ARCHITECTURE.md#demo-build).

## Naming a trip

A trip's name is where the travellers were. The test: would a grandparent know where
it is without the country?

1. **A known place stands alone:** a city, an island, a state or a region that
   holds the whole trip (`Rooma`, `Kreeta`, `Lapimaa`).
   `title` and `shortTitle` are the same.
2. **Otherwise the country, then one to three places** in the
   order visited: `Portugal: Lissabon ja Porto`.
   `shortTitle` is the part before the colon.
3. **Only the country** while the places are not known (`Norra`).
4. The places are where the days were spent. A night on the way, a stopover
   and a bed used only for sleeping do not count.
5. No year, season, companions, or word such as "reis" or "ring": the cover
   has the months and nights.

An `id` keeps its old form when a name changes, since it is the address.
`tests/trip-names.test.ts` holds the demo to this.

## Privacy

- The home coordinate of an instance lives in the gitignored `home-trim.local.json` or in
  `HOME_TRIM`, never in a file here. Without one the home checks say so and skip.
- The app stores no booking codes, passenger names, passport, payment or insurance details;
  the reader removes a booking code from every string before a browser sees it (ADR-019).
- A device that has installed the atlas keeps a full copy of all trips, readable
  without signing in ([ADR-014](docs/decisions/014-the-installed-atlas-opens-without-an-access-sign-in.md)).
- The demo and a share site carry no manifest and no worker; their builds check both.

## Kill-switch

`sw.js` stays at its URL for good: deleting it leaves the old worker running, because
the site would answer with `index.html`. If a deployed worker misbehaves, set
`installPlugin({ killSwitch: true })` in `vite.config.ts` and
publish the build. It has `install/kill-switch.ts` as its `sw.js`, and each device, on its next visit online,
removes the app's caches, saved trips and map tiles included, unregisters the worker and
reloads the page once. A device Access turns away gets it after its next sign-in. Then fix the
cause, remove the option and ship a normal build; to withdraw the app for good, leave the
option on. `e2e/offline.spec.ts` runs the worker of a real build with the option on.

## Deployment

This repo deploys nothing private. A push to `main` that passes `ci.yml` commits the demo's
pages to the branch `site`, which khe.ee's server fetches within minutes
([estate ADR-001](https://github.com/khelias/khe-architecture/blob/main/decisions/001-repo-per-product.md));
to go back, revert the commit. The private instance builds from the newest commit of `main`
whose CI passed, in its own repo
([estate ADR-054](https://github.com/khelias/khe-architecture/blob/main/decisions/054-trek-holds-the-familys-trips-and-trips-reads-them.md)
point 9). Lock file maintenance is off (`renovate.json` says why).

## Before pushing

1. The quality gate passes: lint, typecheck, test, build and test:e2e, as `ci.yml` runs them.
2. With `ATLAS_FIXTURE=1`, `/lapland-2026`, `/baltikum-2026` and `/praha-2024` (no event
   roles) look right, the page's own words in both languages.
3. The text of the commit and of the pull request says nothing about a real trip.
