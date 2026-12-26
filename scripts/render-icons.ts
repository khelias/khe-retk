/*
 * Renders the installed app's PNG icons from their SVG masters in `install/`
 * with the Playwright Chromium the e2e tests already use:
 *
 *   npx tsx scripts/render-icons.ts
 *
 * `retk.svg` gives the 192 and 512 icons, `retk-maskable.svg` (the drawing
 * inside the maskable safe zone) the 180 apple-touch icon, which iOS rounds
 * itself, and the maskable 512.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const ICONS: { svg: string; png: string; size: number }[] = [
  { svg: 'retk-maskable.svg', png: 'icon-180.png', size: 180 },
  { svg: 'retk.svg', png: 'icon-192.png', size: 192 },
  { svg: 'retk.svg', png: 'icon-512.png', size: 512 },
  { svg: 'retk-maskable.svg', png: 'icon-maskable-512.png', size: 512 },
];

const browser = await chromium.launch();
try {
  for (const { svg, png, size } of ICONS) {
    const page = await browser.newPage({ viewport: { width: size, height: size } });
    const markup = readFileSync(new URL(`../install/${svg}`, import.meta.url), 'utf8')
      .replace(/width="\d+" height="\d+"/, `width="${String(size)}" height="${String(size)}"`);
    await page.setContent(`<!doctype html><style>html,body{margin:0}svg{display:block}</style>${markup}`);
    await page.screenshot({ path: fileURLToPath(new URL(`../install/${png}`, import.meta.url)), omitBackground: true });
    await page.close();
    console.log(`install/${png} ${String(size)}px from ${svg}`);
  }
} finally {
  await browser.close();
}
