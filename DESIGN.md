---
version: alpha
name: KHE Trips roadbook
description: A trip page is a travel book that is also usable while travelling, not a dashboard.
colors:
  bg: "#f4f0e8"
  surface: "#fbf8f2"
  surface-2: "#ede7db"
  ink: "#1c211f"
  muted: "#667067"
  line: "rgba(28, 33, 31, .14)"
  rule: "rgba(28, 33, 31, .08)"
  deep: "#23302c"
  deep-ink: "#f2ede3"
  accent: "#b55231"
  accent-strong: "#93411f"
  accent-soft: "rgba(181, 82, 49, .1)"
  on-accent: "#fff"
  primary: "#b55231"
  retk-ground: "#FBF6EF"
  retk-surface: "#FFFFFF"
  retk-ink: "#1E1612"
  retk-ink-2: "#6B5B50"
  retk-line: "#E2D4C5"
  retk-chip: "#F1E4D6"
  retk-nav: "#1E1612"
  retk-nav-ink: "#D2C5B8"
  retk-brand: "#E8743B"
  retk-on-brand: "#1E1612"
  retk-trip: "#B8482A"
typography:
  display:
    fontFamily: Iowan Old Style
    fontSize: 4rem
    fontWeight: 600
    lineHeight: 1.02
    letterSpacing: -0.015em
  heading:
    fontFamily: Iowan Old Style
    fontSize: 2rem
    fontWeight: 600
    lineHeight: 1.1
    letterSpacing: -0.015em
  body:
    fontFamily: Familjen Grotesk
    fontSize: 16px
    lineHeight: 1.6
  label:
    fontFamily: Familjen Grotesk
    fontSize: 0.8125rem
    fontWeight: 500
    lineHeight: 1.3
rounded:
  focus: 3px
  checkbox: 4px
  sm: 6px
  bed: 7px
  emblem: 8px
  md: 10px
  lg: 12px
  full: 999px
spacing:
  content: 1080px
  content-wide: 1240px
components:
  link:
    textColor: "{colors.ink}"
  map-action-primary:
    backgroundColor: "{colors.accent}"
    textColor: "#ffffff"
    rounded: "{rounded.full}"
---

# KHE Trips roadbook

The atlas draws **retk** (see Retk below,
[ADR-015](docs/decisions/015-the-trip-page-is-views-in-its-own-look.md),
[ADR-016](docs/decisions/016-the-atlas-home-is-a-shelf-of-trip-covers.md)):
its home, the shelf, also on the demo's home, and its trip page with the
look-back, which the share sites and the demo's trip show in the family frame.
The roadbook this file describes stays only on paper, as the printed A4 plan.

## Overview

A trip page is a **roadbook**: a travel book that happens to be useful while
travelling, not a dashboard. A warm paper ground, near-black ink, one
terracotta accent, sage as the secondary voice,
editorial serif for what you read and sans for what you look up. Surfaces stay
flat: hairline rules do the separating, and a rounded corner or a shadow is
reserved for things you can actually press.

The tokens live in `src/styles.css`. This file describes them, and
`tests/design-tokens.test.ts` fails when the two disagree.
`design-preview.html` (dev server only: `npm run dev`, then
`/design-preview.html`) renders every token live from the CSS, in both themes.
Page order and the itinerary timeline are in
[ARCHITECTURE.md, Page design](ARCHITECTURE.md#page-design).

## Colors

The frontmatter holds the **light** theme. The page follows the system
setting: dark comes from `prefers-color-scheme` through
`:root:not([data-theme="light"])` inside `@media`, and the shared header
toggle from `@khelias/ui` (estate ADR-014 point 6) overrides the system with
`data-theme` on `<html>`, set before first paint and stored until a choice
equals the system again, which clears it. The dark values live only in
`styles.css`, in the system-dark block and in `:root[data-theme="dark"]`,
which `tests/design-tokens.test.ts` keeps equal; the print overrides in
`@media print` name both dark selectors, so print stays light.

- **Paper** `bg`, with `surface` for raised controls and `surface-2` for image
  wells and pressed states.
- **Ink** `ink` for text, **sage** `muted` (`#667067`) for the secondary voice:
  dates, captions, metadata. Sage is a text colour, not a second accent.
- **Hairlines** `line` (section rules, control borders) and the fainter `rule`
  (between the rows of a list).
- **Deep** `deep` (`#23302c`) with `deep-ink` on it: the trip hero ground and
  the one deliberately dark panel, the ferry / flight `transport` box.
- **Accent** `accent`, terracotta, the single accent. `accent-strong` is its
  text-weight version (links, the day's lead row, totals, deadlines);
  `accent-soft` is a tint for link underlines and the current header button.
  `primary` holds the same value as `accent`, so that no tool invents a second
  primary hue.

Two token names carry history: `--accent` used to be `--sun`, `--deep` used to
be `--sea`.

## Typography

Two stacks:

- `--serif`: Iowan Old Style, Palatino, Book Antiqua, Georgia, system fonts.
  Everything you read in the atlas: the hero title, section and day titles,
  lodging names, prices. The atlas is a play area and keeps its own type
  ([estate ADR-035](https://github.com/khelias/khe-architecture/blob/main/decisions/035-family-shell-and-design-check-with-its-exceptions.md) point 1).
- `--sans`: Familjen Grotesk, the family's type, from
  `@khelias/ui/font.css`. Everything you look up: body text, times,
  labels, controls, and the shell: the header and its title.

`display` is the trip hero `h1` at `clamp(2.3rem, 5.6vw, 4rem)` (4rem is the
cap, 2.05rem under 420px). `heading` is `.section__title` at
`clamp(1.5rem, 2.6vw, 2rem)`. `body` is 16px / 1.6 sans. `label` is what
names a thing rather than says it: the eyebrow, the day mark's weekday and
month, a shelf's sub-head, a disclosure's toggle. One style: sans 500,
0.8125rem, sentence case, muted, no tracking (`--label-size`,
`--label-weight`; the test holds this file's `label` to them). On screen
nothing is smaller than 0.8125rem; the map's own marker and popup type is the
one exception. In a day a step's label is 1rem, its detail 0.9rem and its
time 0.875rem. Paper has its own sizes: print sets a 10.5pt root, keeps a
row's label at 0.9rem, its detail at 0.82rem and its time and links at
0.8rem, the sizes the A4 plan was laid out in, and spells a link's address
out at 0.68rem. The
header's rooms menu and title are the family's (see Family). Times, dates and
amounts use `font-variant-numeric: tabular-nums`.

## Layout

Content is one centred frame, `width: min(var(--frame), 100%)` with
`clamp(1rem, 4vw, 2rem)` side padding, shared by the hero, the day bar, trip
content and landing; the header has the same width and the package's own
padding. `--frame` is 1080px, and 1240px from 1100px, where a trip's route and
days sit side by side: the route a sticky column of 26rem, on the left before
and after a trip and on the right on a trip day (ADR-003). Sections are
separated by space (`clamp(2.6rem, 5vw, 4.2rem)`) and
a title hairline. The itinerary is one continuous timeline with the date in
the margin. From 768px a day bar sticks under the header, opaque, with one
rule under it; below 768px a bottom navigation bar appears instead, whose
"Päevad" opens the days as a sheet over the bottom of the screen. `body` has
`overflow-x: hidden`, so anything wider than the viewport is clipped rather
than scrollable: nothing may be wider.

## Elevation & Depth

Flat. The one shadow token, `--shadow` (`0 1px 2px` at 5 % ink), sits only on
the map's popups, and map pins carry their own small drop shadow so they read
against tiles: on a map nothing else lifts a mark, and each such line says so
to the design check (`design-lint-allow shadow`). The two picture scrims, under
the hero's type and under a day opener's caption, are the only gradients.
The sticky header and day bar and the phone's bottom bar are opaque over one
rule, with no blur and no shadow (see Family). Nothing on the page is a card.

## Shapes

A radius says "you can press this" or "this is a picture":

- `focus` 3px: the focus ring's corner.
- `checkbox` 4px: the checklist box.
- `sm` 6px: stay thumbnails, map tooltips and popups, the focus
  ring on checklist rows.
- `bed` 7px: the bed marker on the map, a rounded square so it is not read as
  a numbered pin.
- `emblem` 8px: trip emblems, mobile nav items and the step control.
- `md` 10px: the day opener photo, the route map card, the transport panel.
- `lg` 12px: the top corners of the phone's day list.
- `full` 999px: pill controls (language switcher, header buttons, map actions,
  the map stepper, day bar chips, the link to all trips).
- `50%` circles: map pins, legend swatches.

## Components

- **Link** (`.lnk` and every link in a register): `ink` text, no
  text-decoration, a 1px `line` bottom border; `accent-strong` with a
  `currentColor` border on hover and focus. A link is not the thing that
  needs attention, so it does not hold the accent at rest.
- **Map action** (`.mapaction`): a pill with a 1px `line` border, 700 0.82rem
  sans, at least 2.5rem tall. The primary one (`.mapaction--primary`) is
  filled `accent` with white text and turns `accent-strong` on hover; one per
  group.
- **Step control** (`.steplink--go`): the way to a step, "Navigeeri" with its
  icon, in a 1px `line` box with an 8px corner. A step has one; its other
  links are text links. On today's next step it is filled `accent`, the day's
  one filled button, and full width on a phone.
- **Row toggle** (`.dayrow__more`): a chevron at the end of a row whose
  detail holds more than its two lines show; a row without more has none.
- **Finger-sized targets**: every control is at least 44px high wherever the
  pointer is coarse, whatever the width.
- **Focus ring**: `outline: 2px solid var(--accent)`, `outline-offset: 2px`,
  3px corner, on every focusable link and button.
- **Lists** (bases, bookings, notes, money, checklist): rows split by a 1px
  `rule` hairline, with no background and no box. A sum is one row, what,
  amount and where it stands, on a stay and in the hub alike; the budget is a
  plain table with its total under a rule.
- **Language switcher**: the family's pill group (see Family).

## Do's and Don'ts

- Do give `accent` to the one thing that needs attention in a group: the
  day's lead row, today and its next step (and then not the lead row), a
  deadline, a sum due, a warning, and one filled button. Not to links, labels
  or icons. A second hue anywhere on the page is a bug, not a feature.
- Don't set a label in capitals or track it out; that is the family's
  best-known tell (estate ADR-035).
- Do separate information with space and a hairline.
- Do add a new colour as a token in `styles.css`, in both themes, and here.
- Don't put information in a card, a card inside a card, or a pill around
  static metadata; a day's `load` and similar facts are quiet text, not chips.
- Don't give a shadow or a radius to something that cannot be pressed and is
  not a picture.
- Don't make dark opt-in again: the page follows `prefers-color-scheme`, and
  the toggle is only an override (estate ADR-035 point 2, ADR-014 point 6).
- Don't hard-code a hex in new component CSS. The map markers and legend
  (`.mappin`, `.mapbed`, `.maplegend`) still carry theirs (`#b75a3a`,
  `#3d4a44`, `#1c211f`, `#8d968d`), waiting for a map change with its own
  print check; white text on photos and the hero is deliberate. Where a CSS
  variable cannot reach (MapLibre paint, the KML export), the accent is
  `ACCENT` in `src/lib/trip-helpers.ts`, held equal to `--accent` by
  `tests/design-tokens.test.ts`.

## Family

The KHE sites and apps are one family of rooms
([estate ADR-035](https://github.com/khelias/khe-architecture/blob/main/decisions/035-family-shell-and-design-check-with-its-exceptions.md)),
and the family's values live in
[khe-sites `DESIGN.md`](https://github.com/khelias/khe-sites/blob/main/DESIGN.md).
This app is the Trips room: its accent is `trips` (`#b55231`, the `accent`
above) and its text accent `trips-text` (`#93411f`, `accent-strong`), with
`#ea946d` and `#e8926a` in dark.

The header is the shared chrome: `<SiteHeader>` and its CSS from the
`@khelias/ui` package (khe-ui). It sits on the family paper, not this app's
cream, in both themes: opaque, no rule under the row, no blur, the red block
mark (Home red in every room) aligned flush with the content column and `.ee`
in `trips-text`, filled chip buttons (no outline) whose pressed
button is paper on ink, the app's own header button ("Add trip") the same chip
at 44px with the current page paper on ink, the demo's note under the name
in muted ink and its link to the app's code (in the menu on a phone, and again as
the package's footer at the shelf's end), the menu with
Retk current on the family surface, then retk's icon and the name Retk in the
family's Familjen Grotesk. These are the package's defaults, and
`src/styles.css` sets only the accent, the column's width and the layer on
`.site-header`. The rest of
the page, the atlas and the roadbook, is application content and keeps this
file's own palette and type, inside the family's shell rules: no capitals or
tracking, no blur, no shadow off the map. `khe-design-lint` holds them, and
its baseline is empty.

## Retk

The atlas's own look, from the design canvas: the shelf and the trip page
(estate ADR-035 point 15, [ADR-015](docs/decisions/015-the-trip-page-is-views-in-its-own-look.md),
[ADR-016](docs/decisions/016-the-atlas-home-is-a-shelf-of-trip-covers.md)).
It lives in `src/retk/retk.css`, scoped to a `.retk` root, so `styles.css`
and the other builds do not change. The `retk-*` colours above are its light
theme; `tests/design-tokens.test.ts` holds them to the stylesheet, and
`tests/retk-colors.test.ts` keeps the two dark blocks equal and every pair
in both themes at 4.5:1. The dark values below are written only here and in
the stylesheet.

- **Type:** Bricolage Grotesque, self-hosted from `src/fonts/` with its OFL
  (latin and latin-ext, weight 200 to 800, width 75 to 100 %). Titles are
  800 at a narrower width; labels are sentence case with no tracking.
- **Road light:** ground `#FBF6EF`, surface `#FFFFFF`, ink `#1E1612`,
  secondary `#6B5B50`, hairline `#E2D4C5`, chip `#F1E4D6`.
- **Road dark:** ground `#17120F`, surface, chip and nav `#2A211C`, hairline
  `#3A2F28`, ink `#F6EFE6`, secondary `#BFB3A5`.
- **Two colours with fixed jobs:** the trip colour (`Trip.color`, default
  `#B8482A`) marks now and today; its dark value is derived in
  `src/retk/colors.ts` to pass 4.5:1 on the dark ground and surface, and it
  is text on the ground and the surface only, never on a chip. The brand
  orange `#E8743B` fills the primary action and marks the active nav item,
  always under `#1E1612`. `tests/retk-colors.test.ts` checks every text pair
  in both themes, every trip's colour included.
- **Covers** (`src/retk/Cover.tsx`): every trip has a colour and a `heroArt`
  motif. The motif is drawn flat in shades of the trip colour, with a few
  fixed drawing colours (sun `#F2B84B`, pale sun or moon `#FFE7B3`, snow and
  trim `#F6EFE6`, leaves `#2F7A45`, trunk `#5A3B24`, the Falu-red cottage
  `#A63A2C`, the aurora `#9BE3B8`). The title sits on a flat band, the trip
  colour darkened by at least a third until white reads at 4.5:1
  (`coverColors`), whatever the theme. A trip the demo does not open has a
  neutral cover: ink on the chip colour, no drawing. A picked photo
  replaces the drawing on the shelf and the look-back's hero, the band kept;
  a trip without one shows its stock hero photo on the atlas shelf (not the
  demo's); the drawing returns when the photo fails. On the shelf the picture
  has its own height and the band grows with its text, so a long name never
  eats the photo and a row's pictures align.
- **A day's weather** (`src/retk/Weather.tsx`): one row on the chip colour with
  a small drawing, the day's degrees large and the night's quiet, opening a
  sheet. The drawing is a cover in small, on the trip colour with the sun and
  the snow white of the covers: sun, cloud over it, or rain under that. The
  sheet's ten rain drops are filled in the trip colour, on the ground.
- **The look-back** (`src/retk/MemoryPage.tsx`): the stats band is the trip
  colour under white numbers, the road a line in the trip colour, and a
  stamp per base (ring, tag, disc or diamond, slightly tilted) in shades of
  the trip colour, as the covers. A day's photos are full width with the 12px
  radius: one photo as one, two or three as one large (4:5 on a phone, 4:3
  from 600px, 3:2 from the computer breakpoint, the header left and the photos right) with the
  rest under it, square for a pair of small ones and 3:2 for a lone second
  one, so no cell stands half empty; days without photos are hairline rows.
- **Shapes:** radii up to 12px (`999px` for pills), as the design check
  allows; the canvas's larger corners become 12. A photo's scrim is a flat
  translucent band, never a gradient. The phone nav's shadow is the one
  shadow, on its own `design-lint-allow` line.
