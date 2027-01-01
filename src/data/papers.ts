import type { Text } from '../lib/locale';
import type { DayEvent, StoredTrip, TripResource } from './types';

/*
 * A person's papers on a shared trip (ADR-017): a link is no place for an ESTA, a passport, a visa
 * or a policy. The build refuses a site that says them (`scripts/share-build.ts`), and the reader,
 * which serves a plan as it is written now, leaves out what says them (`server/reader.ts`).
 */

/** The words, the Estonian ones too. The checklist is not read: "Viisa pole vaja" there says no more
 *  than the page's own rules. */
const PAPERS = new RegExp(
  [
    '(?<![\\p{L}\\p{N}])(?-i:ESTA)(?![\\p{L}\\p{N}])',
    'passports?(?![\\p{L}])',
    // Estonian only: the English "pass" (a park pass) is no paper of ours.
    '(?<![\\p{L}])pass(?:i|id|idega|ide|ile|is|ist|iga|il)(?![\\p{L}])',
    // The compounds that hold what is written in the papers; a passikontroll is a place, not a paper.
    '(?<![\\p{L}])\\p{L}*(?:passi|viisa|poliisi)(?:number|numbr|nr|koopia|andme|taotlus|pilt|pildi)\\p{L}*',
    '(?<![\\p{L}])reisipass\\p{L}*',
    // "Pass" alone only before what can be nothing but its number, and no pass of a lift or a day.
    '(?<![\\p{L}])(?<!(?:ski|day|park|annual|city)[\\s-])pass(?:\\s*nr\\.?\\s*:?\\s*[a-z]{0,2}\\d{6,9}|\\s*:?\\s*[a-z]{1,2}\\d{6,8})(?!\\d)',
    '(?<![\\p{L}])visas?(?![\\p{L}])',
    '(?<![\\p{L}])viisa(?:t|d|de|ga|le|st|l|s)?(?![\\p{L}])',
    '(?<![\\p{L}])polic(?:y|ies)(?![\\p{L}])',
    // A compound ends in it: kindlustuspoliis.
    'poliis(?:i|id|e|iga|ile|ist|il|ide|idega)?(?![\\p{L}])',
  ].join('|'),
  'giu',
);
/** An address that names the papers' own pages, or the reader's path for TREK's pictures. */
const PAPER_ADDRESS = /esta\.cbp\.dhs\.gov|\/api\/trek(?![\p{L}])/iu;
/** The whole address in a text, with the space before it. */
const PAPER_ADDRESS_IN_TEXT = new RegExp(`\\s*\\S*(?:${PAPER_ADDRESS.source})\\S*`, 'giu');
const WEB = /https?:\/\/\S+/gi;
/** A title that may be the number its note's text names. */
const NUMBER = /\d{5,}/;

/** Every string leaf, which is where authored content ends up regardless of the
 *  shape around it. */
export function strings(value: unknown, into = new Set<string>()): Set<string> {
  if (typeof value === 'string') into.add(value);
  else if (Array.isArray(value)) for (const item of value) strings(item, into);
  else if (value !== null && typeof value === 'object') {
    for (const item of Object.values(value)) strings(item, into);
  }
  return into;
}

/** The papers' words in a value's text, not in a link's address, where a page called "policies" is
 *  harmless. */
const wordsIn = (value: unknown): string[] =>
  [...strings(value)]
    .flatMap((text) => [...text.replace(WEB, ' ').matchAll(PAPERS)].map((match) => match[0].toLowerCase()));

const addressIn = (value: unknown): boolean => [...strings(value)].some((text) => PAPER_ADDRESS.test(text));

/** The papers' words in the text a shared trip carries beyond its days, and any such address in the
 *  trip's data. */
export function paperWords(shared: StoredTrip): string[] {
  const own = { summary: shared.summary, budgetNote: shared.budgetNote, notes: shared.notes, resources: shared.resources };
  return [...new Set(wordsIn(own)), ...(addressIn(shared) ? ['address'] : [])];
}

export type LeftOut = Partial<Record<'note' | 'link' | 'field' | 'address', number>>;

/**
 * The trip without what says a paper's word: a note card or a link goes as a whole, with every
 * pointer to it; the summary, the budget's footnote and every note's words elsewhere are taken out,
 * since a note written in TREK may become any of them; and a paper's address anywhere else is cut.
 * A name or a title is not read, but for a step's, which may be a note's own.
 * This reads more than `paperWords`, whose refusal would stop a whole deploy. `left` counts what
 * went, for a log that must not repeat the words.
 */
export function withoutPapers(shared: StoredTrip): { trip: StoredTrip; left: LeftOut } {
  const left: LeftOut = {};
  const count = (kind: keyof LeftOut) => { left[kind] = (left[kind] ?? 0) + 1; };
  const says = (value: unknown): boolean => wordsIn(value).length > 0 || addressIn(value);
  // A list with nothing left is no list: the page heads an empty one all the same.
  const some = <T,>(rows: T[] | undefined): T[] | undefined => (rows && rows.length > 0 ? rows : undefined);
  const dropping = <T extends { id: string }>(rows: readonly T[] | undefined, kind: 'note' | 'link', flagged: (row: T) => boolean = says) => {
    const gone = new Set<string>();
    const left = rows?.filter((row) => {
      if (!flagged(row)) return true;
      gone.add(row.id);
      count(kind);
      return false;
    });
    return { kept: some(left), gone };
  };
  const untitled = (event: DayEvent): boolean =>
    says(event.label) || (says(event.sub) && [...strings(event.label)].some((text) => NUMBER.test(text)));
  // A removed title is copied into its step's links and its day's subtitle, which go with it.
  const titles = strings((shared.itinerary ?? []).flatMap((day) => day.events.filter(untitled).map((event) => event.label)));
  const notes = dropping(shared.notes, 'note');
  const resources = dropping<TripResource>(shared.resources, 'link', (row) => says(row) || [...strings(row)].some((text) => titles.has(text)));
  const linked = (id: string) => !resources.gone.has(id);
  // A text the page can do without is taken out; one it needs is left as `empty`.
  const optional = (value: Text | undefined, gone = says(value)): Text | undefined => {
    if (!gone || value === undefined) return value;
    count('field');
    return undefined;
  };
  const needed = (value: Text, empty = ''): Text => optional(value) ?? empty;

  const trip: StoredTrip = {
    ...shared,
    notes: notes.kept,
    resources: resources.kept,
    summary: needed(shared.summary),
    budgetNote: optional(shared.budgetNote),
    // A stay's note is one text, a row a line: it goes whole, or a number would outlive its name.
    stays: shared.stays?.map((stay) => {
      const gone = says([stay.alert, stay.kv]);
      if (gone) count('field');
      return { ...stay, meta: needed(stay.meta), alert: gone ? undefined : stay.alert, kv: gone ? [] : stay.kv };
    }),
    itinerary: shared.itinerary?.map((day) => ({
      ...day,
      subtitle: optional(day.subtitle, says(day.subtitle) || day.events.some(untitled)),
      events: day.events.map((event) => {
        // A step keeps its place in the day, so its title is a mark and not a blank. The place
        // under it may carry the same words, so it is asked for by its coordinates.
        const gone = untitled(event);
        if (gone) count('field');
        return {
          ...event,
          label: gone ? '…' : event.label,
          place: gone && event.place ? { ...event.place, query: event.place.coords.join(','), name: undefined } : event.place,
          sub: optional(event.sub, says([event.label, event.sub])),
          noteIds: event.noteIds?.filter((id) => !notes.gone.has(id)),
          resourceIds: event.resourceIds?.filter(linked),
        };
      }),
    })),
    // TREK's to-do with a description has it as `text`, under its name.
    checklist: shared.checklist?.map((item) => {
      const gone = item.strong !== undefined && says([item.strong, item.text]);
      if (gone) count('field');
      return { ...item, text: gone ? '…' : item.text, note: optional(item.note) };
    }),
    // A meal is its pick: without the pick's link there is nothing to name.
    meals: some(shared.meals
      ?.filter((meal) => linked(meal.resourceId))
      .map((meal) => ({ ...meal, note: optional(meal.note), alternatives: meal.alternatives?.filter(linked) }))),
    money: shared.money?.map((item) => ({
      ...item,
      how: optional(item.how, says([item.label, item.how])),
      resourceId: item.resourceId !== undefined && linked(item.resourceId) ? item.resourceId : undefined,
    })),
  };

  // An address in any other row: a `url` goes, and it is cut out of any other text.
  const clean = JSON.parse(JSON.stringify(trip), (key, value: unknown) => {
    if (typeof value !== 'string' || !PAPER_ADDRESS.test(value)) return value;
    count('address');
    return key === 'url' ? undefined : value.replace(PAPER_ADDRESS_IN_TEXT, '').trim();
  }) as StoredTrip;
  // With nothing taken out, the trip itself: the rewrite above only adds empty keys.
  return Object.keys(left).length === 0 ? { trip: shared, left } : { trip: clean, left };
}
