import { z } from 'zod';

/**
 * What the reader takes from TREK: the fields of `get_trip_summary` that the
 * mapping reads, and nothing else. `z.object` strips unknown keys, so this is
 * the first allowlist; a field TREK renames or retypes fails the parse, and the
 * reader then keeps serving its last good read.
 */
const id = z.number().int();
const text = z.string().nullish();
const num = z.number().nullish();

const place = z.object({
  id,
  name: z.string(),
  lat: num,
  lng: num,
  address: text,
  notes: text,
  image_url: text,
  website: text,
  place_time: text,
  end_time: text,
  category: z.object({ name: z.string() }).nullish(),
  price: num,
  currency: text,
  tags: z.array(z.object({ name: z.string() })).default([]),
});

const assignment = z.object({
  id,
  order_index: z.number(),
  notes: text,
  assignment_time: text,
  assignment_end_time: text,
  accommodation_id: id.nullish(),
  route_excluded: z.union([z.boolean(), z.number()]).nullish(),
  leg_transport_mode: text,
  incoming_leg_transport_mode: text,
  place,
});

/** A day note: its title is `text`, and its body is `time`, which TREK's own field name hides. */
const note = z.object({ id, text: z.string(), time: text, icon: text, sort_order: z.number().nullish() });

const day = z.object({
  id,
  day_number: z.number().int(),
  date: z.string(),
  title: text,
  assignments: z.array(assignment).default([]),
  notes: z.array(note).default([]),
});

const accommodation = z.object({
  id,
  place_id: id.nullish(),
  start_day_id: id,
  end_day_id: id,
  check_in: text,
  check_out: text,
  confirmation: text,
  notes: text,
  place_name: z.string(),
  place_address: text,
  place_image: text,
  place_lat: num,
  place_lng: num,
});

const endpoint = z.object({
  sequence: z.number().int(),
  name: z.string(),
  code: text,
  lat: num,
  lng: num,
  local_time: text,
  local_date: text,
});

/** A booking's metadata is JSON in a string. Unknown keys are kept, for the
 *  scrub to find a reference code under any of them. */
const metadata = z.preprocess(
  (value) => {
    if (typeof value !== 'string') return value;
    try {
      return JSON.parse(value) as unknown;
    } catch {
      return null;
    }
  },
  z
    .looseObject({
      flight_number: text,
      airline: text,
      legs: z
        .array(z.looseObject({ from: text, to: text, flight_number: text, dep_time: text, arr_time: text }))
        .nullish(),
    })
    .nullish(),
);

const reservation = z.object({
  id,
  day_id: id.nullish(),
  accommodation_id: id.nullish(),
  assignment_id: id.nullish(),
  title: z.string(),
  type: z.string(),
  reservation_time: text,
  reservation_end_time: text,
  confirmation_number: text,
  notes: text,
  url: text,
  metadata,
  day_plan_position: num,
  day_positions: z.record(z.string(), z.number()).nullish(),
  endpoints: z.array(endpoint).default([]),
});

const budgetItem = z.object({
  id,
  category: z.string(),
  name: z.string(),
  total_price: z.number(),
  currency: text,
  note: text,
  expense_date: text,
  reservation_id: id.nullish(),
  place_id: id.nullish(),
  sort_order: num,
  payers: z.array(z.object({ user_id: id })).default([]),
});

const budget = z.object({
  items: z.array(budgetItem).default([]),
  by_category: z.record(z.string(), z.number()).default({}),
  total: z.number().default(0),
  currency: z.string().default('EUR'),
});

/** A Collab note and a Collab link (`collab_notes` of the summary, `list_collab_links`). */
const collabNote = z.object({ id, title: z.string(), content: text });
export const trekCollabLinksSchema = z.object({
  links: z.array(z.object({ id, title: z.string(), url: z.string() })),
});

const todo = z.object({ id, name: z.string(), description: text, sort_order: num, due_date: text });

const person = z.object({ email: text });

const flag = z.union([z.boolean(), z.number()]).nullish();

const journalEntry = z.object({
  id,
  type: text,
  entry_date: z.string(),
  title: text,
  story: text,
  location_lat: num,
  location_lng: num,
  is_draft: flag,
  dismissed: flag,
  sort_order: num,
  photos: z.array(z.object({ provider: text, asset_id: text, sort_order: num })).default([]),
});

/** What `trek://trips/<id>/days` answers, as far as read: the day's own description is its `notes`. */
export const trekDaysSchema = z.array(z.object({ id, notes: text }));
/** What `get_trip_journal` and `list_journey_entries` answer, as far as read. */
export const trekJournalLinkSchema = z.object({ link: z.object({ journey_id: id }).nullable() });
export const trekJournalSchema = z.object({ entries: z.array(journalEntry) });
export type TrekJournalEntry = z.infer<typeof journalEntry>;

export const trekReadSchema = z.object({
  trip: z.object({
    id,
    title: z.string(),
    description: text,
    start_date: z.string(),
    end_date: z.string(),
    cover_image: text,
    currency: text,
  }),
  members: z
    .object({ owner: person.nullish(), collaborators: z.array(person).default([]) })
    .nullish(),
  days: z.array(day).default([]),
  accommodations: z.array(accommodation).default([]),
  reservations: z.array(reservation).default([]),
  budget: budget.nullish(),
  todos: z.array(todo).default([]),
  /** Collab's notes, from the summary. Empty while the reader's client lacks `collab:read`. */
  collab_notes: z.array(collabNote).default([]),
  /** Not the summary's: the reader adds Collab's links, one call a trip. */
  collab_links: trekCollabLinksSchema.shape.links.default([]),
  /** Not the summary's: the days' own descriptions by day id, from `trek://trips/<id>/days`, since the
   *  summary's `notes` of a day is the list of its day notes. */
  dayDescriptions: z.record(z.string(), z.string()).default({}),
  /** Not the summary's: the reader adds the trip's journal entries. */
  journal: z.array(journalEntry).default([]),
});

/** One trip as `get_trip_summary` answers it, with its journal, stripped to what is read. */
export type TrekRead = z.infer<typeof trekReadSchema>;
export type TrekDay = TrekRead['days'][number];
export type TrekAssignment = TrekDay['assignments'][number];
export type TrekReservation = TrekRead['reservations'][number];
export type TrekAccommodation = TrekRead['accommodations'][number];
