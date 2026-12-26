import type { TrekRead } from './read';

/**
 * Removes every booking code and member address a TREK read holds from every
 * human string of the mapped trip, since a code can also be typed into a note,
 * a title or a link. The allowlist keeps the fields that hold them out; this
 * catches the same value anywhere else.
 */

/** A shorter value would wipe ordinary words and numbers. */
const MIN_LENGTH = 4;
const REPLACEMENT = '•••';

/** Keys whose strings are identifiers, dates or file names rather than text. */
const STRUCTURAL = new Set([
  'id', 'stopId', 'stayId', 'resourceId', 'resourceIds', 'moneyIds', 'route', 'days', 'date', 'from', 'startDate',
  'status', 'color', 'heroArt', 'heroImageKey', 'photoKey', 'routeKey', 'kind', 'slot', 'mode', 'icon', 'slug', 'end', 'photos',
]);

/** A year, a date or a clock time, which a field may hold beside its code. */
const ORDINARY = /^((19|20)\d\d|\d{4}-\d\d-\d\d|\d{1,2}[.:]\d\d([.:]\d{2,4})?)$/;

/** The codes a field holds: the whole field, each listed part and each word with
 *  a digit in it, so `ABC123 / DEF456` and `Booking 4123456789` both count. */
function codesIn(value: string): string[] {
  const parts = value.split(/[,;/|\n]+/);
  const words = value.split(/[\s,;/|]+/).filter((word) => /\d/.test(word));
  return [value, ...[...parts, ...words].filter((part) => !ORDINARY.test(part.trim()))];
}

/** Every reference under a booking's metadata, however deep. */
function referencesIn(node: unknown, named = false): string[] {
  if (typeof node === 'string' || typeof node === 'number') return named ? [String(node)] : [];
  if (Array.isArray(node)) return node.flatMap((item) => referencesIn(item, named));
  if (typeof node !== 'object' || node === null) return [];
  return Object.entries(node).flatMap(([key, value]) =>
    referencesIn(value, named || /confirm|booking|reference|locator|pnr|ticket/i.test(key)),
  );
}

/** Every secret value of a read: confirmation numbers of bookings and stays,
 *  reference fields of a booking's metadata, and member addresses. */
export function secretsOf(read: TrekRead): string[] {
  const codes: (string | null | undefined)[] = [
    ...read.reservations.map((reservation) => reservation.confirmation_number),
    ...read.accommodations.map((stay) => stay.confirmation),
  ];
  for (const reservation of read.reservations) codes.push(...referencesIn(reservation.metadata));
  const emails = [read.members?.owner?.email, ...(read.members?.collaborators ?? []).map((member) => member.email)];
  return [...new Set([
    ...codes.flatMap((code) => (code ? codesIn(code) : [])),
    ...emails.flatMap((email) => (email ? [email] : [])),
  ].map((secret) => secret.trim()))];
}

const escape = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Matches any secret, whatever its case and however it is spaced or dashed. */
function pattern(secrets: readonly string[]): RegExp | undefined {
  const sources = secrets
    .toSorted((a, b) => b.length - a.length)
    .flatMap((secret) => {
      const chars = [...secret.replace(/[\s-]+/g, '')];
      return chars.length >= MIN_LENGTH ? [chars.map(escape).join('[\\s-]?')] : [];
    });
  return sources.length > 0 ? new RegExp(sources.join('|'), 'giu') : undefined;
}

/** A link that holds a secret is left out whole: rewritten, it would lead
 *  nowhere or somewhere else. */
export function safeLink(secrets: readonly string[]): (url: string | null | undefined) => string | undefined {
  const found = pattern(secrets);
  const decoded = (url: string): string => {
    try {
      return decodeURIComponent(url);
    } catch {
      return url;
    }
  };
  // `match` rather than `test`: a global pattern keeps its place between tests.
  return (url) => (url && !(found && (url.match(found) ?? decoded(url).match(found))) ? url : undefined);
}

/** A copy of `value` with every secret replaced in every text string. */
export function scrub<T>(value: T, secrets: readonly string[]): T {
  const found = pattern(secrets);
  if (!found) return value;
  // A structural key keeps its plain strings; an object under it (a place's
  // `from`) is text all the same.
  const plain = (entry: unknown): boolean =>
    typeof entry === 'string' || (Array.isArray(entry) && entry.every((item) => typeof item === 'string'));
  const walk = (node: unknown): unknown => {
    if (typeof node === 'string') return node.replace(found, REPLACEMENT);
    if (Array.isArray(node)) return node.map(walk);
    if (typeof node !== 'object' || node === null) return node;
    return Object.fromEntries(
      Object.entries(node).map(([key, entry]) => [key, STRUCTURAL.has(key) && plain(entry) ? entry : walk(entry)]),
    );
  };
  return walk(value) as T;
}
