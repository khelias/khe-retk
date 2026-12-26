import type { Text } from '@/lib/locale';

export type Coords = readonly [number, number];

/* -------------------------------------------------------------------------- */
/*  Map (MapLibre) source types                                               */
/* -------------------------------------------------------------------------- */

export type PlaceType =
  | 'logistics'
  | 'view'
  | 'base'
  | 'kids'
  | 'nature'
  | 'walk'
  | 'optional';

/** A typed marker on the route map. Everything here reaches the reader through
 *  the marker tooltip; a `note` field carried prose that no component rendered,
 *  so it was dropped in schemaVersion 5 (same reasoning as `Stop` above). */
export interface MapPlace {
  id: string;
  stopId: string;
  type: PlaceType;
  /** Rendered in the marker tooltip, so it is localized. */
  title: Text;
  /** Rendered as the permanent marker label on trips without numbered stops. */
  shortTitle: Text;
  /** Locale-neutral date, e.g. `9.12`. */
  day: string;
  coords: Coords;
  time: Text;
}

export type RouteCoordinates = readonly Coords[];

/** A numbered base on the route map. Only the fields the UI actually reads live
 *  here: an earlier design carried prose (headline, moments, note, mood, stay)
 *  that no component has rendered since the atlas redesign, so it was dropped in
 *  schemaVersion 4 rather than left to drift out of sync with `stays` and
 *  `notes`, which do render. `git log -S` recovers it if a future base detail
 *  view wants it back. */
export interface Stop {
  id: string;
  /** Rendered as the numbered-stop tooltip, so it is localized. */
  shortName: Text;
  /** ISO day the base is reached. With `nights` it gives the day it is left,
   *  which is the next base's `from`; nothing authors the span as text. */
  from: string;
  nights: number;
  coords: Coords;
  /** Missing only on a base the reader has not yet measured (ADR-019). */
  weather?: StopWeather;
  /** Chapter-opener photo (imported asset URL), shown on the first day at this base. */
  photo?: string;
}

/** Measured weather for a base, written by `scripts/weather-normals.ts` from
 *  the Open-Meteo ERA5 archive. Never a forecast - no forecast reaches a trip
 *  a year out - but never invented either: `normal` is the mean of the same
 *  calendar window across `years`, `observed` is what actually fell on those
 *  dates once the trip has been travelled. The page labels which. */
export interface StopWeather {
  /** Mean daily maximum, whole °C. */
  high: number;
  /** Mean daily minimum, whole °C. */
  low: number;
  /** Share of days with at least 1 mm of rain, 0..1. The page turns this into
   *  words rather than printing the number. */
  wet: number;
  /** Metres above sea level, from a 90 m elevation model. ERA5's grid is far
   *  too coarse for the mountains, so this is both what the archive downscales
   *  to and what explains a cold pass to the reader. */
  elevation?: number;
  basis: 'normal' | 'observed';
  /** The years averaged, e.g. `2006-2025`. Only on `normal`. */
  years?: string;
  /** Live forecast for this point: NOAA in the US, yr.no elsewhere. */
  forecastUrl?: string;
}

/* -------------------------------------------------------------------------- */
/*  Single-scroll trip page: section render models                            */
/* -------------------------------------------------------------------------- */

/** Inline SVG emblem shown in day cards / stay cards / hero. */
export type EmblemKey =
  | 'ferry'
  | 'waterpark'
  | 'cottage'
  | 'zoo'
  | 'home'
  | 'hotel-house'
  | 'hotel-building'
  | 'sun'
  | 'canyon';

/** Visual role inside a focused day plan. Days without roles keep the legacy timeline. */
export type DayEventKind = 'primary' | 'logistics' | 'optional';

export interface DayEvent {
  /** Stable for good (a generated or a hand-written kebab-case name), unique
   *  among the trip's steps: what a sync operation names the step by. */
  id: string;
  /** When the step starts: `HH:MM`, optionally with a leading `~`, or a part
   *  of the day. The end is `end`, never a range written here. Absent when no
   *  source gives one; a `night` step has none, its word comes from the flag. */
  time?: Text;
  /** `HH:MM` the step ends, after its start; needs a `time`. Until it, the step is not past;
   *  without it, a step is past 15 minutes after it starts. */
  end?: string;
  /** Set for the "öö" / overnight marker row. */
  night?: boolean;
  label: Text;
  sub?: Text;
  /** Emphasise the label (rendered bold). */
  strong?: boolean;
  /** Separates the day's one main experience from practical timings and optional extras. */
  kind?: DayEventKind;
  /** One of the day's bigger things beside its main one. Plan view still has
   *  one lead row; recap, and so a shared page, keeps the main experience and
   *  the highlights, since a day often held more than one thing worth
   *  remembering. Not set on the `primary` step, which is one already. */
  highlight?: boolean;
  /** The registry entries this step carries, by `TripResource.id`. A step
   *  renders only the resource's *verb* - "Piletid", "Navigeeri" - because the
   *  step already names the thing, and printing the label again is what turned
   *  a day into two overlapping lists. The URL and the wording stay authored
   *  once, in `resources`. Resolves by id, so it works on legacy days that have
   *  no `date` to join on. */
  resourceIds?: readonly string[];
  /** Where the step happens. Drives the day map, the Google Maps links and
   *  the KML export; `query` is what Google Maps is asked for, `coords` is
   *  where the pin goes. */
  place?: EventPlace;
  /** Rules that govern this step, by `NoteCard.id`. A bound note renders
   *  under the step it governs, not at the end of the day, and its `days`
   *  must include this step's date. */
  noteIds?: readonly string[];
}

/** How a place is reached when it is not by car: Google Maps is asked for
 *  that mode, and the day's driving route skips the place. Google has no boat
 *  directions, so a place reached by boat opens as the place itself. A `plane`
 *  place is where a flight lands: it splits the day's drive, the maps draw the
 *  flight to it, and its step offers no way there, since the way a reader
 *  needs is to the airport flown from. */
export type TravelMode = 'walk' | 'transit' | 'boat' | 'plane';

export interface EventPlace extends PlaceStart {
  /** Absent means driving. */
  mode?: TravelMode;
  /** The whole-trip Google route must pass here. Between two beds Google
   *  takes the fastest road, which may skip a mountain
   *  road driven on purpose; a `via` place is what keeps the route on the road driven. */
  via?: boolean;
  /** Where a flight or a boat to this place starts: the map marks it and
   *  draws the leg from it. */
  from?: PlaceStart;
}

export interface PlaceStart {
  query: string;
  coords: Coords;
  /** The short name a map shows beside the place, an airport's code
   *  ("HER"); without one the query's part before its first comma. */
  name?: Text;
}

/** An airport or harbour a day passes. */
export interface Port extends PlaceStart {
  mode: 'plane' | 'boat';
}

/** Ferry / flight callout box inside a day card. */
export interface TransportBox {
  title: Text;
  /** Glyph on the box header. Defaults to `'ferry'`. */
  icon?: 'ferry' | 'plane';
  rows: readonly { k: Text; v: Text }[];
  /** The airports or harbours passed, in order, each named by its code: the
   *  day's map and the map of the whole way draw a leg from each to the
   *  next. */
  ports?: readonly Port[];
}

/** How demanding a day is, so the timeline shows pace at a glance. */
export type DayLoad = 'rest' | 'easy' | 'active' | 'heavy';

export interface DayCard {
  /** Stable for good, unique among the trip's days. Names the day in the
   *  page's anchors and in sync operations; `date` stays what the other
   *  entities point at and what tells the page which day is today. */
  id: string;
  /** ISO `YYYY-MM-DD`. A day's stable identity: `TripResource.days`,
   *  `StayCard.days` and `NoteCard.days` point at this, and it is what tells
   *  the page which day is today. Every day in `trips.json` has one; a document
   *  whose days carry only the `dnum` / `mon` display pair is still read. */
  date?: string;
  /** Weekday letter, e.g. "E". Optional for numeric-only days. */
  dow?: Text;
  /** Day-of-month or day index shown large in the rail. Derived from `date`
   *  when absent; the schema requires one of the two. */
  dnum?: Text;
  /** Short month label, e.g. "juuli". */
  mon?: Text;
  /** Ferry/transport day styling. */
  ferry?: boolean;
  emblem?: EmblemKey;
  title: Text;
  subtitle?: Text;
  events: readonly DayEvent[];
  transport?: TransportBox;
  /** Links this day to a map stop. */
  stopId?: string;
  /** The day's own photo (imported asset URL), shown on top of the day in
   *  place of its base's. */
  photo?: string;
  /** Pace of the day, rendered as a chip on the day card. */
  load?: DayLoad;
  /** The base whose weather governs this day, when that is not the base you
   *  sleep at: a mountain viewpoint is far colder than the bed in the
   *  valley. Names a `Stop`, so the numbers stay in one place. */
  weatherStopId?: string;
}

export interface StayKV {
  k: Text;
  v: Text;
  href?: string;
}

export interface StayCard {
  /** Stable id, so a day can name its stay without repeating its details. */
  id: string;
  name: Text;
  url?: string;
  meta: Text;
  nights?: number;
  /** Total for the stay, e.g. `222 EUR`. A trip with a `money` register
   *  writes the stay's sums there (`MoneyItem.stayId`) instead. */
  price?: Text;
  /** Last moment to cancel free of charge, local time: `YYYY-MM-DD` or
   *  `YYYY-MM-DDTHH:MM`. */
  cancelBy?: string;
  checkIn?: Text;
  checkOut?: Text;
  /** The single thing that would ruin the stay if forgotten. Shown with the
   *  day as well as in the directory, from this one field. */
  alert?: Text;
  /** Everything else worth knowing, as label/value rows. */
  kv: readonly StayKV[];
  /** Google Maps search query for the "Vaata kaardil" link. */
  mapQuery?: string;
  /** Where the bed is, for the day map. */
  coords?: Coords;
  emblem?: EmblemKey;
  /** Optional banner photo (imported asset URL). */
  photo?: string;
  /** `url` on the stay's nights and for the trip's party (`stayHref`).
   *  Resolved at load, never stored. */
  href?: string;
  /** ISO dates of the itinerary days spent here (`DayCard.date`): the nights
   *  slept, from which the register writes the stay's span. */
  days?: readonly string[];
}

/** Which pocket of the day a meal fills. `supplies` is the shop run that feeds
 *  the ones eaten at the base. */
export type MealSlot = 'breakfast' | 'lunch' | 'dinner' | 'supplies';

/**
 * Where a day eats.
 *
 * Authored once, bound by `days`, and rendered on the day's timeline: as a row
 * of its own in clock order, or inside the step that names its pick in
 * `resourceIds` (a lunch stop on a drive). It is never a `DayEvent`: a step
 * with a `place` is a map pin and a route waypoint, and a meal must move
 * neither. A meal without a `time` takes its slot's place in the day and
 * shows no time - an invented hour is worse than none (ADR-001).
 *
 * The place itself is never written here: `resourceId` and `alternatives` name
 * rows in `resources`, so hours, cost band and the map link stay in the one
 * registry that owns them.
 */
export interface MealCard {
  /** Stable, unique among the trip's meals. */
  id: string;
  slot: MealSlot;
  /** The pick, as a `TripResource.id`. A step may name it in `resourceIds`
   *  only on a date this meal lists; the meal then renders inside that step. */
  resourceId: string;
  /** What to eat instead, same-registry ids, in the order they are offered. */
  alternatives?: readonly string[];
  /** Why this one, or what would spoil it - crowds, closing time, a park with
   *  no food of its own. One sentence, not a review. */
  note?: Text;
  /** ISO dates of the itinerary days this meal belongs to (`DayCard.date`). */
  days: readonly string[];
  /** `HH:MM`, only when a step, a note or the travelled record gives it. */
  time?: string;
}

/** Where a sum stands. `due` is anything still to pay or do by its date (buy
 *  the tickets, cancel the booking we no longer need); `deposit` is held and
 *  comes back. */
export type MoneyStatus = 'paid' | 'due' | 'optional' | 'deposit';

/**
 * One sum of money and where it stands: the only place an amount and its
 * payment status are written (ADR-001). A stay's price line and the hub's
 * "to pay" list both read from here, so "what is still to pay" is a filter,
 * not a reading of five kinds of prose.
 */
export interface MoneyItem {
  /** Stable, unique among the trip's money items. */
  id: string;
  label: Text;
  /** Free text with its currency, e.g. `US$110` or `100 EUR (US$110)`. */
  amount: Text;
  status: MoneyStatus;
  /** ISO day it is paid, due or done by. */
  date?: string;
  /** Where and how: at the gate, online, at check-in. */
  how?: Text;
  /** The stay it belongs to (`StayCard.id`); its card shows it. */
  stayId?: string;
  /** The registry row it pays for, e.g. the ticket page. */
  resourceId?: string;
}

export interface BudgetRow {
  label: Text;
  sub?: Text;
  amount: Text;
  total?: boolean;
  /** The register's sums this row adds up (`MoneyItem.id`), which its sheet
   *  lists; a sum belongs to one row at most. */
  moneyIds?: readonly string[];
}

export interface CheckItem {
  /** Stable, unique among the trip's checklist items: what a tick is stored by. */
  id: string;
  /** Bold lead-in, e.g. "Mastercard". */
  strong?: Text;
  text: Text;
  /** Muted trailing hint. */
  note?: Text;
}

export type NoteIcon = 'car' | 'shield' | 'map' | 'luggage';

export interface NoteCard {
  /** Lets a step bind the note (`DayEvent.noteIds`). Unique within a trip. */
  id: string;
  title: Text;
  body: Text;
  icon?: NoteIcon;
  /** ISO dates of the days this rule actually governs (`DayCard.date`). A note
   *  with days renders on those days - under the step that binds it, or at the
   *  top of the day - and in the practical hub only in print; a note without
   *  them is trip-wide and is the hub's on screen. */
  days?: readonly string[];
}

/* -------------------------------------------------------------------------- */
/*  Practical resources                                                        */
/* -------------------------------------------------------------------------- */

/** Relative price band for an optional activity, so the plan can be read
 *  for cost without quoting a number that will be stale by the trip. */
export type CostBand = 'low' | 'low-medium' | 'medium' | 'medium-high' | 'high';

/** What a resource is *for*, which is what decides where it is rendered and
 *  which verb its button gets: directions, a ticket to buy, the operator's or
 *  park's own page, or background reading. */
export type ResourceKind = 'navigate' | 'ticket' | 'official' | 'info';

/**
 * One practical thing a traveller may need: a ticket, a map link, a park
 * notice page. This is the trip's single link registry. A resource listing the
 * days it belongs to is rendered against those days *and* in the practical
 * hub, from this one entry - which is the whole point, because the previous
 * shape (separate `tickets`, `links` and reward lists) meant the same URL
 * was typed two or three times and drifted.
 */
export interface TripResource {
  id: string;
  kind: ResourceKind;
  label: Text;
  url?: string;
  /** Google Maps search query, for `navigate` resources without a site. */
  mapQuery?: string;
  /** One line of practical detail: what to bring, why it is optional. */
  detail?: Text;
  /** Price as authored, e.g. `250 USD`. */
  price?: Text;
  /** When it has to be bought or decided, e.g. "buy when the calendar opens". */
  deadline?: Text;
  /** Relative cost band; the localized label comes from `costLabel`. */
  cost?: CostBand;
  /** Marks an activity chosen for the kids, so a day can say so. */
  kids?: boolean;
  /** ISO dates of the itinerary days this belongs to (`DayCard.date`). */
  days?: readonly string[];
}

/* -------------------------------------------------------------------------- */
/*  Trip                                                                       */
/* -------------------------------------------------------------------------- */

export interface TripStat {
  value: string;
  label: Text;
}

/** Where a trip stands against today, from its dates (`tripPhase`): what the
 *  page shows. */
export type TripPhase = 'upcoming' | 'live' | 'past';

/** The stored workflow status: the reader sets it from the dates (`statusOf`),
 *  and the shelf marks a plan in progress by it. */
export type TripStatus = 'planning' | 'live' | 'archived';

/** A trip's drawn motif: its cover on the atlas shelf (`src/retk/Cover.tsx`)
 *  and the roadbook hero of a trip without a photo (`HeroArt.tsx`). */
export type HeroArtKey =
  | 'beach-tropic'
  | 'beach-med'
  | 'beach-sunset'
  | 'city-dusk'
  | 'city-day'
  | 'mountains'
  | 'aurora'
  | 'pyramids'
  | 'mesa'
  | 'cottage'
  | 'tower'
  | 'arch'
  | 'harbour';

/** One entry of a trip's journal, as written in TREK (ADR-019). */
export interface JournalEntry {
  id: string;
  date: string;
  title?: Text;
  story?: Text;
  /** Immich-linked photos, as the reader's addresses. */
  photos?: readonly string[];
}

export interface Trip {
  id: string;
  status: TripStatus;
  /** World-atlas marker position. */
  coords: Coords;
  title: Text;
  shortTitle: Text;
  /** The trip's own colour on the retk trip page, a six-digit hex for the
   *  light theme; the dark value is derived (`tripColors`). */
  color?: string;
  subtitle?: Text;
  region?: Text;
  season: Text;
  /** ISO `YYYY-MM-DD` trip start, used to order the atlas list and a
   *  trip's neighbours and to tell past trips from upcoming ones. */
  startDate: string;
  nights: number;
  travelers?: Text;
  /** Who books: the adults and each child's age, for a stay's booking link. */
  party?: { adults: number; childAges: readonly number[] };
  /** Where each day's drive sits in `routeCoordinates`, as inclusive vertex
   *  indexes by ISO date. Resolved from the route registry, or stored beside an
   *  inline line the reader routed. */
  routeDaySpans?: Readonly<Record<string, readonly [number, number]>>;
  heroImage?: string;
  /** The trip's share site slug (`StoredTrip.share`), for the look-back's share button;
   *  the private atlas's only, since a shared document carries no `share`. */
  shareSlug?: string;
  journal?: readonly JournalEntry[];
  /** Themed hand-drawn hero scene for trips without a photo. */
  heroArt?: HeroArtKey;
  summary: Text;
  /** Sea-styled hero chip for the trip's transport spine (ferry / flights). */
  transportChip?: Text;

  /* Single-scroll sections (render in this order, absent sections skipped). */
  itinerary?: readonly DayCard[];
  stays?: readonly StayCard[];
  /** Where each day eats, bound to days the way stays are. */
  meals?: readonly MealCard[];
  /** Every sum and where it stands: paid, to pay, deposits, optional. */
  money?: readonly MoneyItem[];
  budget?: readonly BudgetRow[];
  budgetNote?: Text;
  notes?: readonly NoteCard[];
  checklist?: readonly CheckItem[];
  /** Tickets, navigation targets and official pages, in one registry. */
  resources?: readonly TripResource[];

  /* MapLibre map (trips with route coordinates). */
  stops?: readonly Stop[];
  route?: readonly string[];
  mapPlaces?: readonly MapPlace[];
  routeCoordinates?: RouteCoordinates;
  stats?: readonly TripStat[];
}

/* -------------------------------------------------------------------------- */
/*  Stored (JSON) shape                                                        */
/*                                                                             */
/*  `trips.json` is authored against these types: bundled assets are           */
/*  referenced by registry key so the document stays pure JSON. The loader in   */
/*  `trips.ts` resolves the keys into a render-ready `Trip` via `assets.ts`.    */
/* -------------------------------------------------------------------------- */

/**
 * Publishing metadata: present when this trip may leave the private atlas.
 *
 * The slug is the link people have already been sent, so it is authored once
 * and never regenerated. It lives on the stored shape rather than on `Trip`
 * because nothing on the page renders it.
 */
export interface ShareConfig {
  /** Unguessable path segment the shared build is served under. */
  slug: string;
  /** Sharing a trip that has not happened yet also announces an empty house,
   *  so it takes a second, deliberate opt-in. */
  allowUpcoming?: boolean;
  /** The link shows the whole plan, money and notes included, on the trip page
   *  itself instead of the look-back (ADR-017). */
  plan?: boolean;
  /** The link carries the journal too: the operator's word, per trip (ADR-017 point 1). */
  journal?: boolean;
  /** The link carries the trip's Collab notes and links too: the operator's word, per trip (ADR-019). */
  collab?: boolean;
}

/** A stay as stored in JSON: banner photo referenced by registry key. */
export type StoredStayCard = Omit<StayCard, 'photo' | 'href'> & {
  photoKey?: string;
};

/** A day as stored in JSON: its photo referenced by registry key. */
export type StoredDayCard = Omit<DayCard, 'photo'> & {
  photoKey?: string;
};

/** A base as stored in JSON: chapter-opener photo referenced by registry key. */
export type StoredStop = Omit<Stop, 'photo'> & {
  photoKey?: string;
};

/**
 * A trip as stored in JSON. `heroImageKey` replaces the hero photo import and
 * `routeKey` references the large route polyline in the registry; small
 * polylines may stay inline as `routeCoordinates`.
 */
export type StoredTrip = Omit<Trip, 'heroImage' | 'itinerary' | 'stays' | 'stops' | 'shareSlug'> & {
  heroImageKey?: string;
  routeKey?: string;
  itinerary?: readonly StoredDayCard[];
  stays?: readonly StoredStayCard[];
  stops?: readonly StoredStop[];
  share?: ShareConfig;
};

/** Root of a trips document (the reader's answer, the archive, a share's or the
 *  demo's): a schema-versioned wrapper around the trip array. v21: an `id` on
 *  every entity, `DayEvent.end`, `EventPlace.mode`. v22: `Trip.color`. v23: a
 *  date on every day in the data, `DayEvent.time` optional. v24: the cover
 *  motifs `mesa`, `cottage`, `tower`, `arch` and `harbour`. v27: the travel
 *  mode `boat`. v28: `DayCard.photoKey`. v29: `BudgetRow.moneyIds`. v30: the
 *  travel mode `plane`. v31: `EventPlace.name`, `EventPlace.from`,
 *  `TransportBox.ports`. v32:
 *  `Stop.weather` optional, `routeDaySpans` stored. */
export interface StoredTripsDocument {
  schemaVersion: number;
  trips: readonly StoredTrip[];
}
