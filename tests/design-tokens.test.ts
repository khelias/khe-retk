import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ACCENT } from '../src/lib/trip-helpers';
import { cssBlock as cssBlock_ } from './css-block';

// DESIGN.md copies the light token values out of styles.css, and `ACCENT` in
// trip-helpers.ts copies the accent, so the copies can drift. These checks
// keep them in step.
// happy-dom replaces the global URL, which node:fs does not accept.
const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const design = readFileSync(resolve(repo, 'DESIGN.md'), 'utf8');
const css = readFileSync(resolve(repo, 'src/styles.css'), 'utf8');
const retkCss = readFileSync(resolve(repo, 'src/retk/retk.css'), 'utf8');

function designColors(): Map<string, string> {
  const frontmatter = /^---\n([\s\S]*?)\n---\n/.exec(design)?.[1];
  if (frontmatter === undefined) throw new Error('DESIGN.md has no frontmatter');
  const lines = frontmatter.split('\n');
  const start = lines.indexOf('colors:');
  if (start === -1) throw new Error('DESIGN.md frontmatter has no colors: block');
  const colors = new Map<string, string>();
  for (const line of lines.slice(start + 1)) {
    const match = /^ {2}([\w-]+):\s*(.+)$/.exec(line);
    if (match === null) break;
    colors.set(match[1]!, match[2]!.trim().replace(/^(["'])(.*)\1$/, '$2'));
  }
  return colors;
}

const cssBlock = (selector: string, source = css) =>
  cssBlock_(source, selector, source === css ? 'styles.css' : 'retk.css');

const normalise = (value: string) => value.replace(/\s+/g, '').toLowerCase();

describe('DESIGN.md colour tokens', () => {
  const colors = designColors();
  const root = cssBlock(':root');

  it('parses both sources', () => {
    expect(colors.size).toBeGreaterThanOrEqual(12);
    expect(root.size).toBeGreaterThanOrEqual(12);
  });

  it('match the light values in the first :root block', () => {
    for (const [name, value] of colors) {
      if (name.startsWith('retk-')) continue;
      // `primary` is DESIGN.md's alias for the accent, not a second hue.
      const property = name === 'primary' ? 'accent' : name;
      expect(root.get(property), `--${property}`).toBeDefined();
      expect(normalise(root.get(property)!), `--${property}`).toBe(normalise(value));
    }
  });

  it('match the retk light values in retk.css', () => {
    const retk = cssBlock('.retk', retkCss);
    const named = [...colors].filter(([name]) => name.startsWith('retk-'));
    expect(named.length).toBeGreaterThanOrEqual(8);
    for (const [name, value] of named) {
      const property = retk.get(name);
      expect(property, `--${name}`).toBeDefined();
      // `--retk-trip` reads the trip's own value and falls back to the default.
      const actual = /#[0-9a-f]{6}/i.exec(property!)?.[0] ?? property!;
      expect(normalise(actual), `--${name}`).toBe(normalise(value));
    }
  });

  it('document every colour mapped for Tailwind in @theme inline', () => {
    const mapped = [...cssBlock('@theme inline').entries()]
      .filter(([name]) => name.startsWith('color-'))
      .map(([name, value]) => /^var\(--([\w-]+)\)$/.exec(value)?.[1] ?? name);
    expect(mapped.length).toBeGreaterThan(0);
    for (const token of mapped) expect(colors.has(token), `${token} missing from DESIGN.md`).toBe(true);
  });

  it('give the maps the same accent as --accent', () => {
    // Six-digit hex: the KML export converts it to `aabbggrr` by position.
    expect(ACCENT).toMatch(/^#[0-9a-f]{6}$/i);
    expect(normalise(ACCENT)).toBe(normalise(root.get('accent') ?? ''));
  });

  it('agree with the explicit light theme block', () => {
    const light = cssBlock(':root[data-theme="light"]');
    expect(light.size).toBeGreaterThan(0);
    for (const [name, value] of light) {
      if (!root.has(name)) continue;
      expect(normalise(value), `--${name}`).toBe(normalise(root.get(name)!));
    }
  });

  it('give the system-dark block the values of [data-theme="dark"]', () => {
    const forced = cssBlock(':root[data-theme="dark"]');
    const system = cssBlock(':root:not([data-theme="light"])');
    expect(forced.size).toBeGreaterThan(0);
    expect(new Map([...system].map(([name, value]) => [name, normalise(value)])))
      .toEqual(new Map([...forced].map(([name, value]) => [name, normalise(value)])));
  });

  it('describe the label the stylesheet sets', () => {
    // One label style, two tokens: DESIGN.md's `label` is their copy.
    const label = /\n {2}label:\n((?: {4}.+\n)+)/.exec(design)?.[1] ?? '';
    const field = (name: string) => new RegExp(`${name}: (.+)`).exec(label)?.[1]?.trim();
    expect(parseFloat(field('fontSize') ?? '')).toBe(parseFloat(`0${root.get('label-size') ?? ''}`));
    expect(field('fontSize')).toMatch(/rem$/);
    expect(field('fontWeight')).toBe(root.get('label-weight'));
  });

  it('keep print light over every theme block', () => {
    // Specificity, not file order, decides it; e2e/smoke.spec.ts prints each theme.
    const print = css.slice(css.indexOf('@media print'));
    expect(/^\s*(:root[^{]*?)\s*\{/m.exec(print)?.[1]).toBe(':root:root:root');
  });
});
