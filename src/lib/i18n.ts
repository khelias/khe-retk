import type {
  CostBand,
  DayLoad,
  MealSlot,
  MoneyStatus,
  ResourceKind,
  StopWeather,
  TripPhase,
} from '@/data/types';
import type { Locale, Localized, Text } from './locale';

/** Where a trip stands against today, as the hero and the atlas say it. */
export const phaseLabel: Record<TripPhase, Localized> = {
  upcoming: { et: 'Tulemas', en: 'Upcoming' },
  live: { et: 'Käimas', en: 'Under way' },
  past: { et: 'Käidud', en: 'Travelled' },
};

/** Localized display labels for the `CostBand` enum (`TripResource.cost`). */
export const costLabel: Record<CostBand, Localized> = {
  low: { et: 'Madal', en: 'Low' },
  'low-medium': { et: 'Madal-keskmine', en: 'Low-medium' },
  medium: { et: 'Keskmine', en: 'Medium' },
  'medium-high': { et: 'Keskmine-kõrge', en: 'Medium-high' },
  high: { et: 'Kõrge', en: 'High' },
};

/** Localized display labels for the `DayCard.load` enum. */
export const loadLabel: Record<DayLoad, Localized> = {
  rest: { et: 'Puhkepäev', en: 'Rest day' },
  easy: { et: 'Kerge päev', en: 'Easy day' },
  active: { et: 'Tegus päev', en: 'Active day' },
  heavy: { et: 'Pikk päev', en: 'Long day' },
};

/**
 * Render a trip-data `Text` value: an explicit `{ et, en }` pair, or a bare
 * string for content that reads the same in both languages (times, prices,
 * proper nouns). There is no English-keyed lookup: every translatable string
 * is authored bilingually, in `trips.json` or inline.
 */
export function t(value: Text | null | undefined, locale: Locale): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value;
  return value[locale] ?? value.en;
}

const monthShort: Record<Locale, readonly string[]> = {
  et: ['jaan', 'veebr', 'märts', 'apr', 'mai', 'juuni', 'juuli', 'aug', 'sept', 'okt', 'nov', 'dets'],
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
};

/** A moment as "7. dets 14:20" / "7 Dec 14:20", in the device's own time. */
export function dayTimeLabel(moment: Date, locale: Locale): string {
  const month = monthShort[locale][moment.getMonth()] ?? '';
  const clock = `${String(moment.getHours()).padStart(2, '0')}:${String(moment.getMinutes()).padStart(2, '0')}`;
  return `${String(moment.getDate())}${locale === 'et' ? '.' : ''} ${month} ${clock}`;
}

/** Format an ISO `YYYY-MM-DD` date as a short "month year" label. */
export function monthYear(iso: string, locale: Locale): string {
  const [year, month] = iso.split('-');
  const index = Number(month) - 1;
  const name = monthShort[locale][index];
  return name ? `${name} ${year ?? ''}`.trim() : (year ?? '');
}

/** What a night step prints in place of a time, from its `night` flag. */
export const nightWord: Text = { et: 'öö', en: 'night' };

export function nightText(count: number, locale: Locale): string {
  if (locale === 'et') return `${count} ${count === 1 ? 'öö' : 'ööd'}`;
  return `${count} ${count === 1 ? 'night' : 'nights'}`;
}

/** `3 reisi`, `1 trip`. */
export function tripCountText(count: number, locale: Locale): string {
  if (locale === 'et') return `${count} ${count === 1 ? 'reis' : 'reisi'}`;
  return `${count} ${count === 1 ? 'trip' : 'trips'}`;
}

/** Which day of a trip: `päev 5/8`, `day 5 of 8`. */
export function tripDayText(day: number, of: number, locale: Locale): string {
  return locale === 'et' ? `päev ${day}/${of}` : `day ${day} of ${of}`;
}

/** Localized display labels for the `TripResource.kind` enum. Each names the
 *  verb the link performs, so a day's action row reads as a set of things you
 *  can do rather than a list of anonymous URLs. */
export const resourceKindLabel: Record<ResourceKind, Localized> = {
  navigate: { et: 'Navigeeri', en: 'Navigate' },
  ticket: { et: 'Piletid', en: 'Tickets' },
  official: { et: 'Ametlik leht', en: 'Official site' },
  info: { et: 'Lisainfo', en: 'More info' },
};

/** The same kinds as the heading of a shelf of links in the practical hub,
 *  where a verb for one link would be wrong for several. */
export const resourceShelfLabel: Record<ResourceKind, Localized> = {
  ...resourceKindLabel,
  official: { et: 'Ametlikud lehed', en: 'Official sites' },
};

/** Localized display labels for the `MealCard.slot` enum: the pocket of the
 *  day a meal fills, which is what a meal row shows when it has no time. */
export const mealSlotLabel: Record<MealSlot, Localized> = {
  breakfast: { et: 'Hommikusöök', en: 'Breakfast' },
  lunch: { et: 'Lõuna', en: 'Lunch' },
  dinner: { et: 'Õhtusöök', en: 'Dinner' },
  supplies: { et: 'Toidupood', en: 'Groceries' },
};

const weekdayShortNames: Record<Locale, readonly string[]> = {
  et: ['P', 'E', 'T', 'K', 'N', 'R', 'L'],
  en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
};

/** Weekday letter for an ISO `YYYY-MM-DD` date. Parsed as UTC so the label does
 *  not shift a day for readers west of Greenwich. */
export function weekdayShort(iso: string, locale: Locale): string {
  const index = new Date(`${iso}T00:00:00Z`).getUTCDay();
  return weekdayShortNames[locale][index] ?? '';
}

/** Day of the month, unpadded, for the itinerary rail. */
export function dayOfMonth(iso: string): string {
  return String(Number(iso.slice(8, 10)));
}

/** Short month label for an ISO date, e.g. `okt`. */
export function monthShortOf(iso: string, locale: Locale): string {
  const index = Number(iso.slice(5, 7)) - 1;
  return monthShort[locale][index] ?? '';
}

/** `2026-12-09` as `09.12` in both locales. The map's day chips and the KML
 *  export use it: padded, the KML names sort into day order inside a month. */
export function paddedDate(iso: string): string {
  return `${iso.slice(8, 10)}.${iso.slice(5, 7)}`;
}

/** Compact day reference, e.g. `9.12` in Estonian and `9 Dec` in English. Used
 *  wherever the practical hub points back at the day something belongs to. */
export function shortDate(iso: string, locale: Locale): string {
  const day = dayOfMonth(iso);
  if (locale === 'et') return `${day}.${String(Number(iso.slice(5, 7)))}`;
  return `${day} ${monthShortOf(iso, locale)}`;
}

/** A span of days in the short numeric form: `5.–12.12`, `28.12–3.1`; in English
 *  `5–12 Dec`, `28 Dec–3 Jan`. One day is `shortDate`'s. */
export function shortDateRange(from: string, end: string, locale: Locale): string {
  if (from === end) return shortDate(from, locale);
  if (from.slice(0, 7) !== end.slice(0, 7)) return `${shortDate(from, locale)}–${shortDate(end, locale)}`;
  return `${dayOfMonth(from)}${locale === 'et' ? '.' : ''}–${shortDate(end, locale)}`;
}

/** A span of days as text, from ISO dates: `5.–12. dets 2026`, `28. dets – 3. jaan
 *  2027`; in English `5–12 Dec 2026`, `28 Dec – 3 Jan 2027`. An unspaced en
 *  dash inside one month, a spaced one between months; `year: false` for a
 *  list whose heading already carries the year. */
export function formatDateRange(from: string, end: string, locale: Locale, options: { year?: boolean } = {}): string {
  const day = (iso: string) => (locale === 'et' ? `${dayOfMonth(iso)}.` : dayOfMonth(iso));
  const year = (iso: string) => (options.year === false ? '' : ` ${iso.slice(0, 4)}`);
  const dayMonth = (iso: string) => `${day(iso)} ${monthShortOf(iso, locale)}`;
  if (from === end) return `${dayMonth(from)}${year(from)}`;
  const sameYear = from.slice(0, 4) === end.slice(0, 4);
  if (sameYear && from.slice(5, 7) === end.slice(5, 7)) return `${day(from)}–${dayMonth(end)}${year(end)}`;
  return `${dayMonth(from)}${sameYear ? '' : year(from)} – ${dayMonth(end)}${year(end)}`;
}

/** A day with its weekday, as an index names it: `K 9. dets`, `Wed 9 Dec`. */
export function weekdayDate(iso: string, locale: Locale): string {
  return `${weekdayShort(iso, locale)} ${formatDateRange(iso, iso, locale, { year: false })}`;
}

const longDates: Record<Locale, Intl.DateTimeFormat> = {
  et: new Intl.DateTimeFormat('et-EE', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }),
  en: new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }),
};

export const capitalize = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/** `Kolmapäev, 9. detsember`, `Wednesday 9 December`. */
export function longDate(iso: string, locale: Locale): string {
  return capitalize(longDates[locale].format(new Date(`${iso}T00:00:00Z`)));
}

/** A day and, when known, the clock time on it: `9.12 kell 18:00`. */
export function deadlineText(date: string, time: string | undefined, locale: Locale): string {
  if (!time) return shortDate(date, locale);
  return locale === 'et' ? `${shortDate(date, locale)} kell ${time}` : `${shortDate(date, locale)}, ${time}`;
}

/** Localized labels for `MoneyItem.status`. */
export const moneyStatusLabel: Record<MoneyStatus, Localized> = {
  paid: { et: 'makstud', en: 'paid' },
  due: { et: 'maksta', en: 'to pay' },
  optional: { et: 'valikuline', en: 'optional' },
  deposit: { et: 'tagatisraha', en: 'deposit' },
};

/** Whether the numbers are an average of past years or what actually fell. */
export const weatherBasisLabel: Record<StopWeather['basis'], Localized> = {
  normal: { et: 'keskmiselt', en: 'on average' },
  observed: { et: 'mõõdetud', en: 'measured' },
};

/** Day high over night low, the two numbers a traveller packs from. */
export function temperatureRange(weather: StopWeather): string {
  return `${String(weather.high)}° / ${String(weather.low)}°`;
}

/** The shares of rainy days from which a stay reads as wet, and up to which
 *  as dry and sunny. */
export const WET_SHARE = 0.5;
export const SUNNY_SHARE = 0.08;

/** Whichever of frost, cold mornings or a wide day-night swing applies. */
export function weatherExtra(weather: StopWeather): Localized | undefined {
  return weather.low <= 0
    ? { et: 'öösel miinuskraadid', en: 'frost at night' }
    : weather.low <= 3
      ? { et: 'külmad hommikud', en: 'cold mornings' }
      : weather.high - weather.low >= 14
        ? { et: 'suur päeva ja öö vahe', en: 'a wide day-night swing' }
        : undefined;
}

/**
 * The character of the weather, derived from the same measurements rather than
 * written by hand: how often it rains, and whichever of frost, cold mornings or
 * a wide day-night swing actually applies. At most two clauses, because this
 * sits inline in a metadata line.
 */
export function weatherCharacter(weather: StopWeather): Localized {
  const wetness: Localized =
    weather.wet >= WET_SHARE
      ? { et: 'sajune', en: 'wet' }
      : weather.wet >= 0.25
        ? { et: 'vahelduv, mõni vihmapäev', en: 'changeable, some rain' }
        : weather.wet <= SUNNY_SHARE
          ? { et: 'kuiv ja päikeseline', en: 'dry and sunny' }
          : { et: 'enamasti kuiv', en: 'mostly dry' };

  const extra = weatherExtra(weather);
  if (!extra) return wetness;
  return { et: `${wetness.et} · ${extra.et}`, en: `${wetness.en} · ${extra.en}` };
}

/** `keskmiselt 22° / 8° · kuiv`: the basis, the range and the character. */
export function weatherText(weather: StopWeather): Localized {
  const range = temperatureRange(weather);
  const basis = weatherBasisLabel[weather.basis];
  const character = weatherCharacter(weather);
  return {
    et: `${basis.et} ${range} · ${character.et}`,
    en: `${basis.en} ${range} · ${character.en}`,
  };
}
