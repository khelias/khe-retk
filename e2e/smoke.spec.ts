import { test, expect, type Page } from '@playwright/test';

// "Today" and the upcoming count follow the clock; pin it to before the
// Lapland trip so the suite does not change verdict on its own.
const BEFORE_LAPLAND = new Date('2026-11-13T09:00:00Z');

/** The roadbook is the A4 plan now, printed from any view of the atlas's trip
 *  page (ADR-015, AGENTS.md rule 8): open a view and print. */
const printPlan = async (page: Page, path: string) => {
  await page.goto(path);
  await page.locator('.retk').waitFor();
  await page.emulateMedia({ media: 'print' });
  await page.locator('.retk-print #itinerary').waitFor();
  return page.locator('.retk-print');
};

test.describe('khe-trips smoke', () => {
  test.beforeEach(async ({ page }) => {
    await page.clock.setFixedTime(BEFORE_LAPLAND);
  });

  test('default route renders the shelf without console errors', async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => {
      consoleErrors.push(err.message);
    });

    await page.goto('/');

    // Home is the shelf (ADR-016), Estonian by default, under the atlas's own header.
    await expect(page.getByRole('heading', { level: 1, name: 'retk' })).toBeVisible();
    await expect(page.locator('.retk-cover-link').first()).toBeVisible();
    await expect(page.locator('.site-header')).toHaveCount(0);

    expect(
      consoleErrors,
      `expected no console errors, got:\n${consoleErrors.join('\n')}`,
    ).toEqual([]);
  });

  test('locale switcher updates the lang attribute and content', async ({ page }) => {
    await page.goto('/baltikum-2026?lang=en');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.getByRole('heading', { level: 1, name: 'Latvia and Lithuania' })).toBeVisible();

    await page.getByRole('button', { name: 'ET', exact: true }).click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'et');
    await expect(page.getByRole('heading', { level: 1, name: 'Läti ja Leedu' })).toBeVisible();
  });

  test('the theme toggle stores a choice and clears it back to the system', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await page.goto('/baltikum-2026?lang=en');
    const toggle = page.getByRole('button', { name: 'Dark theme' });
    const html = page.locator('html');
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');

    await toggle.click();
    await expect(html).toHaveAttribute('data-theme', 'dark');
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    expect(await page.evaluate(() => window.localStorage.getItem('khe-trips-theme'))).toBe('dark');

    // Light again equals the emulated system, so the choice goes.
    await toggle.click();
    await expect(html).not.toHaveAttribute('data-theme', /.*/);
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    expect(await page.evaluate(() => window.localStorage.getItem('khe-trips-theme'))).toBeNull();
  });

  test('print takes its own palette whichever theme is stored', async ({ page }) => {
    const surface = () =>
      page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--surface').trim());
    for (const [system, stored] of [['dark', 'light'], ['light', 'dark'], ['dark', null]] as const) {
      await page.emulateMedia({ colorScheme: system, media: 'print' });
      await page.goto('/baltikum-2026?lang=en');
      await page.evaluate((value) => {
        if (value === null) document.documentElement.removeAttribute('data-theme');
        else document.documentElement.setAttribute('data-theme', value);
      }, stored);
      expect(await surface(), `${system} system, ${String(stored)} stored`).toBe('#ffffff');
    }
  });

  test('a stored theme is on <html> before the app runs', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await page.addInitScript(() => { window.localStorage.setItem('khe-trips-theme', 'dark'); });
    // Without the app's entry only the inline script in <head> can set it.
    await page.route('**/src/main.tsx', (route) => route.abort());
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page.locator('.site-header')).toHaveCount(0);
  });

  test('the print plan carries the roadbook: route, the days by the clock, stays and the hub', async ({ page }) => {
    const plan = await printPlan(page, '/lapland-2026/info?lang=et');
    const order = await plan.evaluate((root) => [...root.querySelectorAll('section.section')].map((section) => section.id));
    expect(order).toEqual(['route', 'itinerary', 'lodging', 'practical']);
    // The day back south is spent in Rovaniemi, so it borrows that base's measurements.
    await expect(plan.locator('#day-2026-12-11 .day__weather')).toContainText('Rovaniemi');
    const times = await plan.locator('#day-2026-12-09 .dayrow:not(.dayrow--meal) .dayrow__time').allInnerTexts();
    expect(times).toEqual(['09:00', '11:30', '~12:00', '~14:00', '~15:00', '16:00–19:00']);
    // The ticket hangs off the step that needs it, from the registry.
    const lead = plan.locator('#day-2026-12-07 .dayrow--lead');
    await expect(lead).toContainText('Husky perekonnaretk');
    await expect(lead.getByRole('link', { name: /Pilet/ })).toHaveAttribute('href', 'https://www.bearhillhusky.com/');
    await expect(plan.locator('#day-2026-12-09 .daystay')).toContainText('Levi Hotel Spa');
    // The meals sit on the timeline by the clock, with no invented time.
    const rows = await plan.locator('#day-2026-12-07 .dayrow').evaluateAll((els) =>
      els.map((el) => (el.classList.contains('dayrow--meal') ? 'meal' : el.querySelector('.dayrow__time')?.textContent)),
    );
    expect(rows).toEqual(['meal', '09:25', '10:00–12:30', '13:15', 'meal', 'meal']);
    await expect(plan.locator('#day-2026-12-10 .dayrow--meal').first().locator('.dayrow__time')).toHaveText('08:00');
    // The hub's register prints the stays' paid sums too; the stay carries its own.
    const cottage = plan.locator('#lodging .stay', { hasText: 'Santa Claus Holiday Village' });
    await expect(cottage.locator('.stay__money .money__row').first().locator('.money__amount')).toContainText('1185 €');
    await expect(plan.locator('#practical .money__paid .print-only .money__row', { hasText: 'Santa Claus Holiday Village' })).toHaveCount(1);
    await expect(plan.locator('#practical .budget__total td')).toContainText('€');
  });

  test('a rule for one step prints open under that step', async ({ page }) => {
    const plan = await printPlan(page, '/rooma-2027/info?lang=et');
    const metro = plan.locator('#day-2027-04-12 .dayrow', { hasText: 'Metrooga Vatikani' });
    await expect(metro.locator('.stepnote__title')).toHaveText('Metroos');
    await expect(metro.locator('.stepnote__body')).toContainText('A-liin');
  });

  test('the print plan says what is still to pay and when', async ({ page }) => {
    const plan = await printPlan(page, '/lapland-2026/info?lang=et');
    const museum = plan.locator('#practical .money__list').first().locator('.money__row', { hasText: 'Arktikum' });
    await expect(museum.locator('.money__date')).toHaveText('11.12');
    await expect(museum).toContainText('78 €');
    await expect(plan.locator('#lodging .stay', { hasText: 'Levi Hotel Spa' }).locator('.stay__cancel'))
      .toHaveText('Tasuta tühistamine kuni 2.12');
  });

  test('the shelf puts the next trip on top, then the years, and a cover opens its trip', async ({ page }) => {
    await page.goto('/?lang=en');
    // The next trip leads, with how far off it is; one further ahead waits in its year.
    const top = page.locator('.retk-shelf__now > li');
    await expect(top).toHaveCount(1);
    await expect(top.first()).toContainText('Lapland');
    await expect(top.first()).toContainText('In 22 days');
    await expect(top.first()).toContainText('5–12 Dec 2026');
    // The three latest years open, the fourth alone and the rest as one range folded.
    await expect(page.locator('.retk-year__head h2')).toHaveText(['2027', '2026', '2025']);
    await expect(page.locator('.retk-fold__label')).toHaveText(['2024', '2016–2019']);
    const year2025 = page.locator('.retk-year').nth(2);
    await expect(year2025.locator('.retk-year__head > span')).toHaveText('2 trips · 14 nights');
    await year2025.getByRole('link', { name: /Crete/ }).click();
    await expect(page).toHaveURL(/kreeta-2025/);
  });

});

test.describe('today on the road', () => {
  test.use({ timezoneId: 'Europe/Helsinki' });

  test('the shelf shows the trip under way on top, with its day and today\'s base', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-12-09T09:40:00Z'));
    await page.goto('/?lang=et');
    const live = page.locator('.retk-shelf__now > li').first();
    await expect(live).toContainText('Lapimaa');
    await expect(live).toContainText('Praegu reisil · päev 5/8');
    await expect(live).toContainText(/Täna:\s\S/);
    // The last day is still the trip: the ship home lands on 12 December.
    await page.clock.setFixedTime(new Date('2026-12-12T10:00:00Z'));
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/lapland-2026?lang=et');
    await expect(page.getByRole('navigation', { name: 'Reisi vaated' }).getByRole('link', { name: 'Täna' })).toHaveAttribute('aria-current', 'page');
    await expect(page.locator('.retk-memory')).toHaveCount(0);
  });

  test('a shelf left open over midnight moves a finished trip to its year', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-12-12T12:00:00Z') });
    await page.goto('/?lang=et');
    const top = page.locator('.retk-shelf__now');
    await expect(top).toContainText('Praegu reisil');
    await page.clock.fastForward('24:00:00');
    await expect(top).not.toContainText('Praegu reisil');
    await expect(page.locator('.retk-year', { hasText: '2026' }).first().getByRole('link', { name: /Lapimaa/ })).toBeVisible();
  });
});
