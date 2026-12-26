import { test, expect, type Page } from '@playwright/test';

// A plan share (ADR-017): a shelf with the one cover, and the trip page behind it. The dev server reads
// the unfiltered document, so its one trip is the first, baltikum-2026, whose
// last day has gone unless the clock is set before it.

const PHONE = { width: 390, height: 844 };
const COMPUTER = { width: 1440, height: 900 };
const BEFORE_BALTICS = new Date('2026-04-20T09:00:00Z');
/** Its second day, "Rundāle loss ja Ristimägi". */
const RUNDALE_DAY_ID = 'd2-rundale-crosses';

const views = (page: Page) => page.getByRole('navigation', { name: 'Reisi vaated' });

test.describe('a plan share on a phone', () => {
  test.use({ viewport: PHONE });

  test('opens on a shelf with its one cover, which leads into the trip and back', async ({ page }) => {
    await page.goto('/?lang=et');
    await expect(page.locator('.site-header')).toHaveCount(0);
    await expect(page.locator('.retk-cover-link')).toHaveCount(1);
    await page.locator('.retk-cover-link').click();
    await expect(page).toHaveURL(/\/reis\?lang=et$/);
    await page.locator('.retk-back').click();
    await expect(page).toHaveURL(/\/\?lang=et$/);
    await expect(page.locator('.retk-cover-link')).toHaveCount(1);
  });

  test('links its views without the trip id, and Info has the budget', async ({ page }) => {
    await page.goto('/reis?lang=et');
    await expect(views(page).getByRole('link', { name: 'Päevad' })).toHaveAttribute('href', '/paevad?lang=et');
    await expect(views(page).getByRole('link', { name: 'Kaart' })).toHaveAttribute('href', '/kaart?lang=et');
    await expect(views(page).getByRole('link', { name: 'Info' })).toHaveAttribute('href', '/info?lang=et');
    await views(page).getByRole('link', { name: 'Info' }).click();
    await expect(page).toHaveURL(/\/info\?lang=et$/);
    await expect(page.getByRole('region', { name: 'Raha' })).toContainText('861 €');
  });

  test('opens a view loaded at its own address', async ({ page }) => {
    await page.goto('/kaart/?lang=et');
    await expect(views(page).getByRole('link', { name: 'Kaart' })).toHaveAttribute('aria-current', 'page');
    await expect(page.locator('.maplibregl-canvas')).toBeVisible();
    await page.goto(`/paev/${RUNDALE_DAY_ID}/?lang=et`);
    await expect(page.getByRole('heading', { level: 1, name: 'Rundāle loss ja Ristimägi' })).toBeVisible();
  });

  test('leads from the look-back to its own views', async ({ page }) => {
    await page.goto('/reis?lang=et');
    await expect(views(page).getByRole('link', { name: 'Mälestus' })).toHaveAttribute('aria-current', 'page');
    await page.getByRole('link', { name: 'Ava kava' }).click();
    await expect(page).toHaveURL(/\/paevad\?lang=et$/);
    await page.goBack();
    await page.getByRole('link', { name: 'Raha täpsemalt' }).click();
    await expect(page).toHaveURL(/\/info\?lang=et$/);
  });

  test('before the trip it opens on the days, with no look-back', async ({ page }) => {
    await page.clock.setFixedTime(BEFORE_BALTICS);
    await page.goto('/reis?lang=et');
    await expect(views(page).getByRole('link')).toHaveText(['Päevad', 'Kaart', 'Info']);
    await expect(views(page).getByRole('link', { name: 'Päevad' })).toHaveAttribute('aria-current', 'page');
    await expect(page.locator('.retk-memory')).toHaveCount(0);
  });

  test('before the trip Info opens each stay to its details', async ({ page }) => {
    await page.clock.setFixedTime(BEFORE_BALTICS);
    await page.goto('/info/?lang=et');
    const nights = page.getByRole('region', { name: 'Ööbimised' });
    await expect(nights.getByRole('button').first()).toBeVisible();
    const seen: string[] = [];
    for (const stay of await nights.getByRole('button').all()) {
      await stay.click();
      seen.push(await page.getByRole('dialog').innerText());
      await page.getByRole('dialog').getByRole('button', { name: 'Sulge' }).click();
    }
    expect(seen.join('\n')).toContain('Kaks uksega ühendatud tuba');
    expect(seen.join('\n')).toContain('Mārupe, Riia lennujaama juures');
  });
});

test.describe('a plan share on a computer', () => {
  test.use({ viewport: COMPUTER });

  test('its bar leads back to the shelf, and the tabs stay in the site', async ({ page }) => {
    await page.clock.setFixedTime(BEFORE_BALTICS);
    await page.goto('/reis?lang=et');
    await expect(page.getByRole('banner').getByRole('link', { name: 'Kõik reisid' })).toHaveAttribute('href', '/?lang=et');
    await expect(views(page).getByRole('link', { name: 'Info' })).toHaveAttribute('href', '/info?lang=et');
  });
});
