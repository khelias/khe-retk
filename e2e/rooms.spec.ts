import { test, expect, type Locator } from '@playwright/test';

/** Whether an ellipsized text shows whole. */
const whole = (text: Locator) => text.evaluate((node) => node.scrollWidth <= node.clientWidth);

// The header's rooms menu (estate ADR-035 point 6) on the share and demo dev servers;
// the atlas draws its own header (ADR-016). The room's name is the pinned package's.
test('the rooms button opens the list with retk current', async ({ page }) => {
  await page.goto('/?lang=et');

  const rooms = page.locator('#khe-rooms');
  await expect(rooms).toBeHidden();
  await page.getByRole('button', { name: 'Retk, Toad' }).click();
  await expect(rooms).toBeVisible();
  await expect(rooms.getByRole('list').getByRole('link')).toHaveCount(11);

  const current = rooms.locator('[aria-current="true"]');
  await expect(current).toHaveCount(1);
  await expect(current).toHaveAttribute('data-khe-room', 'trips');
  // A share page and the demo lead it to the public demo.
  await expect(current).toHaveAttribute('href', 'https://khe.ee/trips/?lang=et');

  await page.keyboard.press('Escape');
  await expect(rooms).toBeHidden();
  await expect(page.locator('.site-header__rooms')).toBeFocused();
});

test('"Back" closes the menu, also after a trip, and does not stop on what was closed', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'demo', 'only the demo\'s shelf leads to a trip without this header');
  await page.goto('/?lang=en');
  await page.goto('/?lang=et');
  const menu = page.locator('#khe-rooms');
  const open = async () => {
    // The browser tells of an open menu a moment after it shows.
    const told = page.evaluate(() => new Promise<void>((done) => { document.addEventListener('toggle', () => { done(); }, { capture: true, once: true }); }));
    await page.locator('.site-header__rooms').click();
    await told;
    await expect(menu).toBeVisible();
  };
  await open();
  await page.goBack();
  await expect(menu).toBeHidden();
  await expect(page).toHaveURL(/lang=et/);
  await open();
  await page.keyboard.press('Escape');
  await page.locator('.retk-shelf__now a').first().click();
  await expect(menu).toHaveCount(0);
  await page.goBack();
  await open();
  await page.goBack();
  await expect(menu).toBeHidden();
  await expect(page).toHaveURL(/lang=et/);
  await page.goBack();
  await expect(page).toHaveURL(/lang=en/);
});

test('on a phone the header shows the app\'s logo and its whole name', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto('/?lang=et');
  const name = page.locator('.site-header__title-text');
  await expect(name).toHaveText('Retk');
  expect(await whole(name)).toBe(true);
  await expect(page.locator('.site-header__title .site-header__logo')).toHaveCSS('background-image', /^url\(/);
});

// Only the demo says it is one, in a note under the app's name (khe-ui ADR-006) that is whole
// beside the switches at the narrowest phone; the menu ends in the family's link, the shelf in the frozen date.
test('only the demo build says it is a demo', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/?lang=et');
  const note = page.locator('.site-header__demo-note');
  if (testInfo.project.name !== 'demo') {
    await expect(note).toHaveCount(0);
    await expect(page.locator('a[href="https://github.com/khelias/khe-retk"]')).toHaveCount(0);
    return;
  }
  const headerBottomIsHeaderH = () => page.evaluate(() => {
    const bottom = document.querySelector('.site-header')!.getBoundingClientRect().bottom;
    const probe = Object.assign(document.createElement('div'), { style: 'position:absolute;height:var(--header-h)' });
    document.body.append(probe);
    const headerH = probe.getBoundingClientRect().height;
    probe.remove();
    return Math.abs(bottom - headerH);
  });
  await expect(note).toHaveText('Väljamõeldud pere');
  // Polled, since the fallback font is wider until the typeface loads.
  await expect.poll(() => whole(note)).toBe(true);
  await expect(page.locator('.retk-shelf__end')).toHaveText('Demos on täna 9. detsember 2026.');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await expect.poll(headerBottomIsHeaderH).toBeLessThan(1);
  await page.locator('.site-header__rooms').click();
  const link = page.locator('.site-header__demo-link');
  await expect(link).toBeVisible();
  await expect(link).toHaveText('Pere sisselogimine →');
  await expect(link).toHaveAttribute('href', 'https://trips.khe.ee/?lang=et');
  // The app's own code: in the menu and at the shelf's end on a phone, in the header on a wide screen.
  const code = page.locator('a[href="https://github.com/khelias/khe-retk"]');
  await expect(code.locator('visible=true')).toHaveClass(['site-header__menu-code', 'site-footer__code']);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'EN', exact: true }).click();
  await expect(code).toHaveText(['Code on GitHub', 'Code on GitHub', 'Code on GitHub']);
  await expect(note).toHaveText('Made-up family');
  await expect.poll(() => whole(note)).toBe(true);
  await expect(page.locator('.retk-shelf__end')).toHaveText('In this demo, today is 9 December 2026.');
  await expect(link).toHaveAttribute('href', 'https://trips.khe.ee/?lang=en');
  // The row is taller from 1024px.
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect.poll(headerBottomIsHeaderH).toBeLessThan(1);
  await expect(page.locator('.site-header__code')).toBeVisible();
});

// A look-back share site cannot serve a trip's sub-paths, so its page is the
// look-back in the family frame, and links none of them (ADR-015): no photo,
// no money, no share or plan button.
test('a shared trip is its look-back and links no sub-path of it', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === 'demo', 'the demo is the whole trip page');
  await page.goto('/baltikum-2026?lang=et');
  await expect(page.getByRole('heading', { level: 1, name: 'Läti ja Leedu' })).toBeVisible();
  await expect(page.locator('.site-header')).toBeVisible();
  await expect(page.locator('.retk-memory')).toBeVisible();
  await expect(page.locator('.retk-memory img')).toHaveCount(0);
  await expect(page.locator('.retk-memory__total, .retk-memory__share, .retk-memory__plan')).toHaveCount(0);
  const hrefs = await page.locator('a[href]').evaluateAll((links) => links.map((link) => link.getAttribute('href') ?? ''));
  expect(hrefs.filter((href) => /baltikum-2026\/(paevad|paev|kaart|info|tagasivaade)/.test(href))).toEqual([]);
});

// The demo is the atlas's trip page at each view's own address (ADR-018), which its
// build writes a page at, under the trip page's own header.
test('the demo opens a view at its own address', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'demo', 'only the demo has the trip page');
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto('/lapland-2026/kaart?lang=et');
  await expect(page.locator('.retk')).toHaveAttribute('data-shown', 'map');
  await expect(page.locator('.site-header')).toHaveCount(0);
  await page.locator('.retk-nav').getByRole('link', { name: 'Info' }).click();
  await expect(page).toHaveURL(/\/lapland-2026\/info\?lang=et$/);
  // The demo photos' credits close Info, one line each.
  const credits = page.locator('.retk-credits li');
  await expect(credits).toHaveCount(6);
  await expect(credits.first()).toContainText('suurust muudetud');
  await page.locator('.retk-top .retk-back').click();
  await expect(page).toHaveURL(/\/\?lang=et$/);
  await expect(page.locator('.site-header__demo-note')).toBeVisible();
});

// The demo's trips are Estonian only (ADR-018, ADR-019 point 8): the EN button changes the page's own words
// and leaves the trip's text as it is.
test('the demo shows a trip in Estonian on the English button too', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'demo', 'only the demo holds the invented trips');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/lapland-2026/paevad?lang=en');
  await expect(page.locator('.retk')).toContainText('Jõuluvana juures polaarjoonel');
  await expect(page.locator('.retk-nav')).toContainText('Days');
  await expect(page.locator('.retk')).not.toContainText('Meeting Santa');
});
