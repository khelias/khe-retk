import type { Plugin } from 'vite';
import { themeInitScript } from '@khelias/ui/theme';

/** Puts the inline script that applies a stored theme before first paint at the top of
 *  `<head>` of every page Vite serves or builds (atlas, share, demo, dev). */
export function themeHeadPlugin(storageKey: string): Plugin {
  return {
    name: 'khe-theme-head',
    transformIndexHtml: () => [{ tag: 'script', children: themeInitScript(storageKey), injectTo: 'head-prepend' }],
  };
}
