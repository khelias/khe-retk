/** The retk trip page's colour helpers (ADR-015 point 4): a trip's colour is
 *  stored for the light theme only, and its dark value is derived here so it
 *  reads on the dark ground. Framework-free, so the tests import it as is. */

/** The trip colour when a trip stores none. */
export const DEFAULT_TRIP_COLOR = '#B8482A';

/** Grounds the trip colour sits on as text, per theme: the page and the
 *  raised surface. Kept equal to `retk.css` by `tests/retk-colors.test.ts`. */
export const GROUNDS = {
  light: ['#FBF6EF', '#FFFFFF'],
  dark: ['#17120F', '#2A211C'],
} as const;

const INK_LIGHT = '#1E1612';
const INK_DARK = '#FFFFFF';
const MIN_CONTRAST = 4.5;

type Rgb = readonly [number, number, number];

function parseHex(hex: string): Rgb {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (match === null) throw new Error(`expected a six-digit hex colour, got ${hex}`);
  const value = parseInt(match[1]!, 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

function toHex([r, g, b]: Rgb): string {
  return `#${[r, g, b].map((part) => Math.round(part).toString(16).padStart(2, '0')).join('').toUpperCase()}`;
}

function channel(part: number): number {
  const c = part / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string): number {
  const [r, g, b] = parseHex(hex);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/** WCAG contrast ratio of two six-digit hex colours. */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/** Mix `hex` toward `target` by `amount` (0 to 1). */
function mix(hex: string, [tr, tg, tb]: Rgb, amount: number): string {
  const [r, g, b] = parseHex(hex);
  return toHex([r + (tr - r) * amount, g + (tg - g) * amount, b + (tb - b) * amount]);
}

/** The first mix toward `target`, from `from` percent on, that passes on every ground. */
function passing(hex: string, target: Rgb, grounds: readonly string[], from = 0): string {
  for (let step = from; step <= 100; step += 1) {
    const candidate = mix(hex, target, step / 100);
    if (grounds.every((ground) => contrast(candidate, ground) >= MIN_CONTRAST)) return candidate;
  }
  return toHex(target);
}

export interface TripColors {
  /** The trip colour as text and marks on the light grounds. */
  light: string;
  /** The same on the dark grounds, derived. */
  dark: string;
  /** Text on a fill of the trip colour, per theme. */
  onLight: string;
  onDark: string;
}

const derived = new Map<string, TripColors>();

/** A trip's colours in both themes, each passing 4.5:1 on its grounds. A
 *  stored colour too light for the light ground is darkened, never refused.
 *  Derived once per colour, since a page renders it on every view. */
export function tripColors(stored: string | undefined): TripColors {
  const base = (stored ?? DEFAULT_TRIP_COLOR).toUpperCase();
  const known = derived.get(base);
  if (known) return known;
  const light = passing(base, [0, 0, 0], GROUNDS.light);
  const dark = passing(base, [255, 255, 255], GROUNDS.dark);
  const colors = {
    light,
    dark,
    onLight: contrast(INK_DARK, light) >= MIN_CONTRAST ? INK_DARK : INK_LIGHT,
    onDark: contrast(INK_LIGHT, dark) >= MIN_CONTRAST ? INK_LIGHT : INK_DARK,
  };
  derived.set(base, colors);
  return colors;
}

/** The custom properties a trip's `.retk` root carries. */
export function tripColorStyle(stored: string | undefined): Record<string, string> {
  const colors = tripColors(stored);
  return {
    '--retk-trip-light': colors.light,
    '--retk-trip-dark': colors.dark,
    '--retk-on-trip-light': colors.onLight,
    '--retk-on-trip-dark': colors.onDark,
  };
}

/** `hex` mixed toward black by `amount` (0 to 1): the cover's darker shades. */
export function shade(hex: string, amount: number): string {
  return mix(hex, [0, 0, 0], amount);
}

/** `hex` mixed toward white by `amount` (0 to 1): the cover's lighter shades. */
export function tint(hex: string, amount: number): string {
  return mix(hex, [255, 255, 255], amount);
}

export interface CoverColors {
  /** The cover's ground: the stored trip colour as it is. */
  fill: string;
  /** The band the title sits on, darker than the fill. */
  band: string;
  /** Text on the band. */
  onBand: string;
}

const BAND_TEXT = '#FFFFFF';
const covers = new Map<string, CoverColors>();

/** A trip cover's colours (ADR-015 point 4): the trip colour as its ground
 *  and a band darker by at least a third, dark enough for white text at
 *  4.5:1, whatever the theme. */
export function coverColors(stored: string | undefined): CoverColors {
  const fill = (stored ?? DEFAULT_TRIP_COLOR).toUpperCase();
  const known = covers.get(fill);
  if (known) return known;
  // At least a third darker, so the band reads as a band on any fill.
  const colors = { fill, band: passing(fill, [0, 0, 0], [BAND_TEXT], 35), onBand: BAND_TEXT };
  covers.set(fill, colors);
  return colors;
}
