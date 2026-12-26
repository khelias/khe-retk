import { describe, expect, it } from 'vitest';
import type { IndexHtmlTransformHook } from 'vite';
import { themeInitScript } from '@khelias/ui/theme';
import { THEME_STORAGE_KEY } from '../src/lib/theme';
import { themeHeadPlugin } from '../src/lib/theme-head';

// The theme rules are @khelias/ui's and tested there; this is the trips side of them.
describe('theme head', () => {
  it('stores the choice under the key trips has always used', () => {
    expect(THEME_STORAGE_KEY).toBe('khe-trips-theme');
  });

  it('puts the pre-paint script at the top of <head>', () => {
    const transform = themeHeadPlugin().transformIndexHtml as IndexHtmlTransformHook;
    expect(transform('', { path: '/index.html', filename: 'index.html' })).toEqual([
      { tag: 'script', children: themeInitScript(THEME_STORAGE_KEY), injectTo: 'head-prepend' },
    ]);
  });
});
