import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { cssBlock } from './css-block';
import { contrast, coverColors, DEFAULT_TRIP_COLOR, GROUNDS, tripColors } from '../src/retk/colors';
import atlas from './fixtures/atlas';

// happy-dom replaces the global URL, which node:fs does not accept.
const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const css = readFileSync(resolve(repo, 'src/retk/retk.css'), 'utf8');
const trips = (atlas as unknown as {
  trips: { id: string; color?: string }[];
}).trips;

/** A retk block's tokens, keyed without the `retk-` prefix. */
const block = (selector: string) =>
  new Map([...cssBlock(css, selector, 'retk.css')].map(([name, value]) => [name.replace(/^retk-/, ''), value]));

/** `var(--x, #fallback)` reads as its fallback, the default trip's value. */
const hex = (value: string | undefined) => (/#[0-9a-f]{6}/i.exec(value ?? '')?.[0] ?? '').toUpperCase();

const light = block('.retk');
const dark = block(':root[data-theme="dark"] .retk');

describe('retk colours', () => {
  it('give the system-dark block the values of [data-theme="dark"]', () => {
    expect(block(':root:not([data-theme="light"]) .retk')).toEqual(dark);
  });

  it('keep the helper grounds equal to the stylesheet', () => {
    expect([hex(light.get('ground')), hex(light.get('surface'))]).toEqual(GROUNDS.light);
    expect([hex(dark.get('ground')), hex(dark.get('surface'))]).toEqual(GROUNDS.dark);
  });

  it('use the default trip colours as the stylesheet fallbacks', () => {
    const colors = tripColors(undefined);
    expect(hex(light.get('trip'))).toBe(colors.light);
    expect(hex(light.get('on-trip'))).toBe(colors.onLight);
    expect(hex(dark.get('trip'))).toBe(colors.dark);
    expect(hex(dark.get('on-trip'))).toBe(colors.onDark);
    expect(colors.light).toBe(DEFAULT_TRIP_COLOR);
  });

  for (const [theme, tokens] of [['light', light], ['dark', dark]] as const) {
    it(`pass 4.5:1 for every text pair in ${theme}`, () => {
      const t = (name: string) => hex(tokens.get(name) ?? light.get(name));
      const check = (label: string, fg: string, bg: string) =>
        expect(contrast(fg, bg), `${label} ${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5);
      for (const ground of ['ground', 'surface', 'chip']) {
        check(`ink on ${ground}`, t('ink'), t(ground));
        check(`ink-2 on ${ground}`, t('ink-2'), t(ground));
      }
      check('nav-ink on nav', t('nav-ink'), t('nav'));
      check('on-brand on brand', t('on-brand'), t('brand'));
      for (const trip of [...trips.map((row) => row.color), undefined]) {
        const colors = tripColors(trip);
        const mark = theme === 'light' ? colors.light : colors.dark;
        const on = theme === 'light' ? colors.onLight : colors.onDark;
        // The trip colour is text on the ground and the surface only, never on a chip.
        for (const ground of ['ground', 'surface']) check(`trip on ${ground}`, mark, t(ground));
        check('text on the trip colour', on, mark);
      }
    });
  }

  it('give every trip a colour and a cover band its white title reads on', () => {
    for (const trip of trips) {
      expect(trip.color, trip.id).toBeDefined();
      const cover = coverColors(trip.color);
      expect(cover.fill, trip.id).toBe(trip.color?.toUpperCase());
      expect(contrast(cover.onBand, cover.band), `${trip.id} title on ${cover.band}`).toBeGreaterThanOrEqual(4.5);
      // The band is a darker shade, never the fill itself.
      expect(contrast(cover.band, cover.fill), `${trip.id} band against fill`).toBeGreaterThan(1.3);
    }
  });

  it('store a trip in its own colour', () => {
    expect(trips.find((trip) => trip.id === 'norra-2025')?.color).toBe('#2e6b4a');
  });
});
