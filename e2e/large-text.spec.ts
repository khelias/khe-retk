import { expect, test, type Page } from '@playwright/test';
import { readDemoReads } from '../scripts/demo-reads';
import { mapReads } from '../scripts/trek-sources';
import { DEMO_TODAY } from '../src/data/demo-copy';
import type { StoredTripsDocument } from '../src/data/types';
import { t } from '../src/lib/i18n';
import { atlasDocument } from './atlas';

// A shared trip page and the demo at large text, which a phone user turns up: the page must stay inside
// the phone's width and must not slide sideways after a tap. Run by the share and demo projects only (the
// look-back is what they serve). LIVE_BASE_URL points it at a live site instead of the dev server, e.g.
// https://khe.ee/r/<slug>/ for a share site; the spec navigates relative to its base, never a root path,
// since a share site lives under /r/<slug>/.
// The demo's own trips, mapped from the saved reads its dev server and build read.
const demoReads = await readDemoReads();
const LIVE_BASE_URL = process.env.LIVE_BASE_URL;
const titleOf = (document: StoredTripsDocument, id: string) => t(document.trips.find((trip) => trip.id === id)?.title, 'et');
const DEMO_DOCUMENT = { schemaVersion: 0, trips: mapReads(demoReads.reads.map(({ raw }) => raw), demoReads.overlay, DEMO_TODAY) } as StoredTripsDocument;
// The share site is its look-back's one page; the demo's look-back, of its invented Lapland, is at its own address.
const SHARED = { path: '?lang=et', heading: titleOf(atlasDocument(), 'baltikum-2026') };
const DEMO = { path: 'lapland-2026/tagasivaade?lang=et', heading: titleOf(DEMO_DOCUMENT, 'lapland-2026') };
const tripOf = (projectName: string) => (projectName === 'demo' ? DEMO : SHARED);

// 390 px at 150 % text, and 260 px wide: Safari's 150 % page zoom on a 390 px phone.
const WIDTHS = [
  { name: '390 px at 150 % text', width: 390, rootFont: '150%' },
  { name: '260 px wide', width: 260, rootFont: '100%' },
] as const;

function entry(path: string): string {
  return LIVE_BASE_URL ? new URL(path, LIVE_BASE_URL).href : path;
}

/** Nothing sticks out sideways, and the page has not slid. */
async function expectInsideTheWidth(page: Page, when: string): Promise<void> {
  // An anchor jump or a smooth scroll settles: the scroll position holds still for a moment.
  let last = [NaN, NaN];
  await expect.poll(async () => {
    const now = await page.evaluate(() => [window.scrollX, window.scrollY]);
    const still = now[0] === last[0] && now[1] === last[1];
    last = now;
    return still;
  }, { intervals: [150], timeout: 5000 }).toBe(true);
  const { scrollWidth, innerWidth, scrollX } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
    scrollX: window.scrollX,
  }));
  expect(scrollWidth, `${when}: scrollWidth`).toBeLessThanOrEqual(innerWidth);
  expect(scrollX, `${when}: scrollX`).toBe(0);
}

/** The page at a width and root font size. */
async function atLargeText(page: Page, width: number, rootFont: string, path: string): Promise<void> {
  await page.setViewportSize({ width, height: 800 });
  await page.addInitScript((font) => {
    const style = document.createElement('style');
    style.textContent = `html { font-size: ${font} !important; }`;
    document.documentElement.append(style);
  }, rootFont);
  await page.goto(entry(path));
}

for (const { name, width, rootFont } of WIDTHS) {
  test(`the shared trip page stays inside the width at ${name}`, async ({ page }, testInfo) => {
    const trip = tripOf(testInfo.project.name);
    await atLargeText(page, width, rootFont, trip.path);
    await expect(page.getByRole('heading', { level: 1, name: trip.heading })).toBeVisible();
    await expectInsideTheWidth(page, 'on load');

    // The look-back has nothing to press on a shared page; the stamps scroll inside their own row.
    await page.locator('.retk-memory__most, .retk-memory__days').last().scrollIntoViewIfNeeded();
    await expectInsideTheWidth(page, 'at the end of the page');
  });

  // The demo's Täna: the trip page's own views, which a share of the look-back never shows.
  test(`the demo's Täna stays inside the width at ${name}`, async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'demo', 'only the demo has Täna');
    await atLargeText(page, width, rootFont, 'lapland-2026?lang=et');
    await expect(page.locator('.retk-today__word')).toBeVisible();
    await expectInsideTheWidth(page, 'on load');
  });
}
