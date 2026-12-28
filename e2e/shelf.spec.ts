import { test, expect, type Page } from '@playwright/test';

// The atlas home's shelf (ADR-016). The playwright config runs this spec on the
// atlas and on the demo, whose home is the same shelf in the family frame.
const DEC_2026 = new Date('2026-12-09T09:00:00Z');

const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(DEC_2026);
});

for (const width of [390, 820, 1440]) {
  test(`the shelf stays inside the width at ${String(width)}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/?lang=et');
    await expect(page.locator('.retk-cover').first()).toBeVisible();
    for (const fold of await page.locator('.retk-fold__head').all()) await fold.click();
    expect(await overflow(page)).toBeLessThanOrEqual(0);
  });
}

test('a folded year and a cover open from the keyboard', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === 'demo', 'the demo has no folded years');
  await page.goto('/?lang=en');
  const fold = page.getByRole('button', { name: /^2019/ });
  await expect(fold).toHaveAttribute('aria-expanded', 'false');
  await fold.focus();
  await page.keyboard.press('Enter');
  await expect(fold).toHaveAttribute('aria-expanded', 'true');
  const cover = page.locator('.retk-fold').first().getByRole('link', { name: /Kraków/ });
  await expect(cover).toBeVisible();
  await cover.focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/krakov-2019\?lang=en$/);
});

test('the next trip leads the shelf with the days left and its plan unfinished', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === 'demo', 'the demo has its own trips');
  // Lapland is over.
  await page.clock.setFixedTime(new Date('2026-12-20T09:00:00Z'));
  await page.goto('/?lang=et');
  const next = page.locator('.retk-shelf__now > li').first();
  await expect(next).toContainText('110 päeva pärast');
  await expect(next).toContainText('kava pooleli');
});

// The demo's clock stands at 9 December 2026, 11:40 (ADR-018), whatever the device says.
test('the demo shelf leads with Lapland under way on its frozen date and opens its Täna', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'demo', 'only the demo has a frozen clock');
  await page.clock.setFixedTime(new Date('2027-07-20T22:30:00Z'));
  // A phone opens a trip day on Täna; a computer on Kava.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/?lang=et');
  await expect(page.locator('.site-header')).toBeVisible();
  const now = page.locator('.retk-shelf__now > li').first();
  await expect(now).toContainText('Praegu reisil · päev 5/8');
  // The build hashes it into assets/; the dev server serves it where it lies.
  await expect(now.locator('img')).toHaveAttribute('src', /\/lapland-forest-sled(-[\w-]+)?\.jpg$/);
  await now.getByRole('link').click();
  await expect(page).toHaveURL(/\/lapland-2026\?lang=et$/);
  await expect(page.locator('.retk-today__word')).toHaveText('Täna');
  await expect(page.getByRole('link', { name: 'KHE.ee avaleht' })).toHaveAttribute('href', /^https:\/\/khe\.ee\/\?lang=et$/);
  await expect(page.locator('.retk-dayview__facts').first()).toContainText('Kolmapäev, 9. detsember');
});

test('the covers of a row have pictures of one height, whatever their names', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/?lang=et');
  await expect(page.locator('.retk-covers').first()).toBeVisible();
  for (const row of await page.locator('.retk-covers').all()) {
    const heights = await row.locator('.retk-cover__art').evaluateAll((art) => art.map((one) => Math.round(one.getBoundingClientRect().height)));
    expect(new Set(heights).size, heights.join(' ')).toBe(1);
    expect(heights[0]).toBeGreaterThan(200);
  }
});

test('the demo opens in the theme chosen on khe.ee', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'demo', 'the atlas and a share keep their own choice');
  await page.emulateMedia({ colorScheme: 'light' });
  await page.addInitScript(() => { window.localStorage.setItem('khe-theme', 'dark'); });
  await page.goto('/?lang=et');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.getByRole('button', { name: 'Tume teema' })).toHaveAttribute('aria-pressed', 'true');
});

test('a phone takes the small covers of the demo, and only those near the screen', async ({ browser }, testInfo) => {
  test.skip(testInfo.project.name !== 'demo', 'the atlas has no small copies');
  const context = await browser.newContext({ baseURL: testInfo.project.use.baseURL, viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 });
  const page = await context.newPage();
  await page.goto('/?lang=et');
  await expect(page.locator('.retk-cover__photo').first()).toBeVisible();
  await page.waitForLoadState('networkidle');
  const photos = await page.evaluate(() => performance.getEntriesByType('resource').map(({ name }) => name).filter((name) => name.endsWith('.jpg')));
  expect(photos.length).toBeGreaterThan(0);
  for (const photo of photos) expect(photo).toContain('/covers/');
  await expect(page.locator('.retk-covers .retk-cover__photo').first()).toHaveAttribute('loading', 'lazy');
  await context.close();
});
