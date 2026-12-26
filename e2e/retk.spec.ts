import { readFileSync } from 'node:fs';
import { test, expect, type Locator, type Page } from '@playwright/test';
import { atlasDocument } from './atlas';
import { moneyStatusLabel, t } from '../src/lib/i18n';

// The retk trip page (ADR-015): its views at their own addresses, its own
// header and nav. Read by role and text, not by class.

// The trips are the tests' invented ones (tests/fixtures/atlas.ts): Lapland, by ship, night train
// and car, has a plan with everything in it, and Norway is driven all the way.

const BEFORE_LAPLAND = new Date('2026-11-13T09:00:00Z');
/** 9 December 2026, the day of the drive to Levi, at 11:40 there. */
const LEVI_DAY = new Date('2026-12-09T09:40:00Z');
const LEVI_DAY_ID = 'd5-to-levi';
const AFTER_LAPLAND = new Date('2026-12-20T12:00:00Z');
const BEFORE_NORWAY = new Date('2025-06-10T09:00:00Z');
/** 7 July 2025, the day over the mountains, at 14:30 in Oslo. */
const GEIRANGER_DAY = new Date('2025-07-07T12:30:00Z');
const GEIRANGER_DAY_ID = 'd3-to-geiranger';

const PHONE = { width: 390, height: 844 };
const COMPUTER = { width: 1440, height: 900 };

const views = (page: Page) => page.getByRole('navigation', { name: 'Reisi vaated' });

test.describe('the trip page on a phone', () => {
  test.use({ viewport: PHONE, timezoneId: 'Europe/Helsinki' });

  test('before the trip it opens on the days, and the nav leads to each view', async ({ page }) => {
    await page.clock.setFixedTime(BEFORE_LAPLAND);
    await page.goto('/lapland-2026?lang=et');
    await expect(page.getByRole('heading', { level: 1, name: 'Lapimaa' })).toBeVisible();
    // The trip page draws its own header: no family header over it.
    await expect(page.locator('.site-header')).toHaveCount(0);
    await expect(views(page).getByRole('link', { name: 'Täna' })).toHaveCount(0);
    await expect(views(page).getByRole('link', { name: 'Päevad' })).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('link', { name: 'Tagasivaade' })).toHaveCount(0);

    await views(page).getByRole('link', { name: 'Kaart' }).click();
    await expect(page).toHaveURL(/\/lapland-2026\/kaart\?lang=et$/);
    await expect(views(page).getByRole('link', { name: 'Kaart' })).toHaveAttribute('aria-current', 'page');
    await expect(page.locator('.maplibregl-canvas')).toBeVisible();

    await views(page).getByRole('link', { name: 'Info' }).click();
    await expect(page).toHaveURL(/\/lapland-2026\/info\?lang=et$/);

    await page.goBack();
    await expect(page).toHaveURL(/\/lapland-2026\/kaart\?lang=et$/);

    await page.getByRole('link', { name: 'Reisid' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'retk' })).toBeVisible();
  });

  test('on a trip day it opens on Täna', async ({ page }) => {
    await page.clock.setFixedTime(LEVI_DAY);
    await page.goto('/lapland-2026?lang=et');
    await expect(views(page).getByRole('link', { name: 'Täna' })).toHaveAttribute('aria-current', 'page');
    await expect(views(page).getByRole('link', { name: 'Päevad' })).toHaveAttribute('href', '/lapland-2026/paevad?lang=et');
  });

  test('an old link to a day lands on that day', async ({ page }) => {
    await page.clock.setFixedTime(BEFORE_LAPLAND);
    await page.goto('/lapland-2026?lang=et#day-2026-12-09');
    await expect(page).toHaveURL(new RegExp(`/lapland-2026/paev/${LEVI_DAY_ID}\\?lang=et$`));
    await expect(views(page).getByRole('link', { name: 'Päevad' })).toHaveAttribute('aria-current', 'page');
  });

  test('a day no day has opens the days, and a travelled trip opens on Mälestus', async ({ page }) => {
    await page.clock.setFixedTime(BEFORE_LAPLAND);
    await page.goto('/lapland-2026/paev/nonexistent?lang=et');
    await expect(views(page).getByRole('link', { name: 'Päevad' })).toHaveAttribute('aria-current', 'page');
    await expect(views(page).getByRole('link', { name: 'Mälestus' })).toHaveCount(0);
    await page.goto('/baltikum-2026?lang=et');
    // Mälestus first, and the days a press away at their own address.
    await expect(views(page).getByRole('link')).toHaveText(['Mälestus', 'Päevad', 'Kaart', 'Info']);
    await expect(views(page).getByRole('link', { name: 'Mälestus' })).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('heading', { level: 1, name: 'Läti ja Leedu' })).toBeVisible();
    await views(page).getByRole('link', { name: 'Päevad' }).click();
    await expect(page).toHaveURL(/\/baltikum-2026\/paevad\?lang=et$/);
    await expect(page.locator('.retk-memory')).toHaveCount(0);
    // The old recap's address is the look-back.
    await page.goto('/baltikum-2026/tagasivaade?lang=et');
    await expect(page.locator('.retk-memory')).toBeVisible();
  });
});

test.describe('the trip page on a computer', () => {
  test.use({ viewport: COMPUTER });

  test('a bar holds the way back, the trip, Kava, Kaart and Info, and a Mälestus tab once the trip is over', async ({ page }) => {
    await page.clock.setFixedTime(BEFORE_LAPLAND);
    await page.goto('/lapland-2026?lang=en');
    const bar = page.getByRole('banner');
    await expect(bar.getByRole('heading', { level: 1, name: 'Lapland' })).toBeVisible();
    const tabs = page.getByRole('navigation', { name: 'Trip views' });
    await expect(tabs.getByRole('link', { name: 'Plan' })).toHaveAttribute('aria-current', 'page');
    await tabs.getByRole('link', { name: 'Info' }).click();
    await expect(page).toHaveURL(/\/lapland-2026\/info\?lang=en$/);
    await expect(tabs.getByRole('link', { name: 'Info' })).toHaveAttribute('aria-current', 'page');

    await expect(tabs.getByRole('link', { name: 'Memory' })).toHaveCount(0);

    await page.goto('/baltikum-2026?lang=en');
    await expect(tabs.getByRole('link')).toHaveText(['Memory', 'Plan', 'Map', 'Info']);
    await expect(tabs.getByRole('link', { name: 'Memory' })).toHaveAttribute('aria-current', 'page');
    await tabs.getByRole('link', { name: 'Plan' }).click();
    await expect(page).toHaveURL(/\/baltikum-2026\/paevad\?lang=en$/);
    await expect(tabs.getByRole('link', { name: 'Plan' })).toHaveAttribute('aria-current', 'page');
  });
});

test('the page prints the days and the money from any view', async ({ page }) => {
  await page.clock.setFixedTime(BEFORE_LAPLAND);
  await page.goto('/lapland-2026/kaart?lang=et');
  await expect(page.getByRole('main').locator('.maplibregl-canvas')).toBeVisible();
  // A real print waits for no map, so on a computer the plan's is drawn beforehand.
  const plan = page.locator('.retk-print');
  await expect(plan.locator('.maplibregl-canvas')).toBeAttached();
  await expect(plan).toBeHidden();
  await page.emulateMedia({ media: 'print' });
  await expect(plan.getByText('Arktikum').first()).toBeVisible();
  await expect(plan.getByRole('heading', { name: 'Reisil vajalik' })).toBeVisible();
  await expect(plan.getByText('Sammal-sviit, 2 ööd').first()).toBeVisible();
  await expect(plan.locator('.maplibregl-canvas')).toBeVisible();
  await expect(page.getByRole('main', { includeHidden: true })).toBeHidden();
});

test.describe('Päevad, a day and Kava', () => {
  test.use({ timezoneId: 'Europe/Oslo' });

  for (const viewport of [PHONE, COMPUTER]) {
    test(`nothing is wider than the screen at ${String(viewport.width)}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.clock.setFixedTime(GEIRANGER_DAY);
      for (const path of ['/norra-2025/paevad', `/norra-2025/paev/${GEIRANGER_DAY_ID}`]) {
        await page.goto(`${path}?lang=et`);
        await expect(page.getByText('Üle mägede Geirangerisse').first()).toBeVisible();
        const width = await page.evaluate(() => document.documentElement.scrollWidth);
        expect(width, path).toBe(viewport.width);
      }
    });
  }

  test('the days list each day with its road, today marked, and open a day', async ({ page }) => {
    await page.setViewportSize(PHONE);
    await page.clock.setFixedTime(GEIRANGER_DAY);
    await page.goto('/norra-2025/paevad?lang=et');
    await expect(page.getByRole('heading', { level: 1, name: 'Norra fjordid' })).toBeVisible();
    await expect(page.getByText(/7 ööd · \d{3,4} km/)).toBeVisible();
    const today = page.getByRole('link', { name: /Täna.*Üle mägede Geirangerisse/ });
    await expect(today).toContainText(/\d+ km/);
    await today.click();
    await expect(page).toHaveURL(new RegExp(`/paev/${GEIRANGER_DAY_ID}\\?lang=et$`));
    await expect(page.getByRole('heading', { level: 1, name: 'Üle mägede Geirangerisse' })).toBeVisible();
    await expect(page.getByText(/^Esmaspäev, 7\. juuli · päev 3\/8 · \d+ km$/)).toBeVisible();
    // With no forecast to be had, a travelled day shows what was measured.
    await expect(page.getByRole('button', { name: /^Ilm: päeval \d+°, öösel \d+°, mõõdetud$/ })).toBeVisible();
    // Now and next in place.
    await expect(page.locator('[aria-current="step"]')).toHaveCount(1);
    // The night is a chip.
    await expect(page.getByRole('list', { name: 'Söök ja ööbimine' })).toContainText('Öö:');
  });

  test('the optional steps of a day wait under one toggle', async ({ page }) => {
    await page.setViewportSize(PHONE);
    await page.clock.setFixedTime(new Date('2026-12-10T10:30:00Z'));
    await page.goto('/lapland-2026/paev/d6-ski?lang=et');
    const spare = page.getByRole('button', { name: /^Kui aega jääb/ });
    await expect(spare).toHaveAttribute('aria-expanded', 'false');
    await spare.click();
    await expect(spare).toHaveAttribute('aria-expanded', 'true');
  });

  test('Kava shows the days, the day and its map', async ({ page }) => {
    await page.setViewportSize(COMPUTER);
    await page.clock.setFixedTime(GEIRANGER_DAY);
    await page.goto('/norra-2025?lang=et');
    const days = page.getByRole('navigation', { name: 'Päevad' });
    await expect(days.getByRole('link', { name: /Üle mägede Geirangerisse/ })).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('heading', { level: 2, name: 'Üle mägede Geirangerisse' })).toBeVisible();
    const map = page.getByRole('complementary', { name: 'Päeva kaart' });
    await expect(map.locator('.maplibregl-canvas')).toBeVisible();
    // The same map as Kaart's, on one day: no stepper, the day's drive as a link.
    await expect(map.getByRole('region', { name: 'Päeva teekond' })).toHaveAttribute('data-scope', 'day');
    await expect(map.getByRole('button', { name: 'Kogu reis' })).toHaveCount(0);
    await expect(map.getByRole('link', { name: 'Päeva sõit Google Mapsis' })).toHaveAttribute('href', /google\.com\/maps\/dir/);
    await days.getByRole('link', { name: /Liustike juurest Flåmi/ }).click();
    await expect(page.getByRole('heading', { level: 2, name: /Liustike juurest Flåmi/ })).toBeVisible();
  });
});

test.describe('a day’s weather', () => {
  const day = '/rooma-2027/paev/d2-colosseum?lang=et';
  const row = (page: Page) => page.getByRole('button', { name: /^Ilm: päeval/ });

  test('far ahead is the averages, and the row opens the rest', async ({ page }) => {
    await page.setViewportSize(PHONE);
    await page.clock.setFixedTime(BEFORE_LAPLAND);
    await page.goto(day);
    await expect(row(page)).toHaveAccessibleName(/tavaliselt sel ajal$/);
    await row(page).click();
    const sheet = page.getByRole('dialog', { name: 'Ilm · Rooma' });
    await expect(sheet).toContainText(/Vihma \d+ päeval 10-st/);
    await expect(sheet).toContainText('Üheksa päeva enne näed siin prognoosi.');
    await page.goBack();
    await expect(sheet).toBeHidden();
    await expect(row(page)).toBeFocused();
  });

  test('within ten days is the forecast, with the days after it', async ({ page }) => {
    await page.route('https://api.open-meteo.com/**', (route) =>
      route.fulfill({
        headers: { 'access-control-allow-origin': '*' },
        json: {
          daily: {
            time: ['2027-04-10', '2027-04-11'],
            temperature_2m_max: [18, 21],
            temperature_2m_min: [9, 11],
            precipitation_probability_max: [70, 10],
          },
        },
      }),
    );
    await page.setViewportSize(PHONE);
    await page.clock.setFixedTime(new Date('2027-04-07T09:00:00'));
    await page.goto(day);
    await expect(row(page)).toHaveAccessibleName('Ilm: päeval 18°, öösel 9°, prognoos');
    await row(page).click();
    const sheet = page.getByRole('dialog', { name: 'Ilm · Rooma' });
    await expect(sheet).toContainText('Vihma tõenäosus 70%');
    await expect(sheet.getByRole('listitem')).toContainText('21°');
    await expect(sheet.getByRole('link', { name: 'Open-Meteo' })).toBeVisible();
  });

  test('within ten days and no answer, it stays with the averages', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2027-04-07T09:00:00'));
    await page.goto(day);
    await expect(row(page)).toHaveAccessibleName(/tavaliselt sel ajal$/);
    await row(page).click();
    await expect(page.getByRole('dialog')).toContainText('Prognoosi pole veel saadud.');
  });
});

/** The step's row in the day's list; its mark on the day's map opens it too. */
const stepRow = (page: Page) => page.locator('.retk-line').getByRole('button', { name: /^Dalsnibba vaateplatvorm/ });

const openGeirangerDay = async (page: Page, viewport: { width: number; height: number }) => {
  await page.setViewportSize(viewport);
  await page.clock.setFixedTime(BEFORE_NORWAY);
  await page.goto(`/norra-2025/paev/${GEIRANGER_DAY_ID}?lang=et`);
};

test.describe('a step', () => {
  for (const viewport of [PHONE, COMPUTER]) {
    test(`opens by keyboard and closes with Escape at ${String(viewport.width)}`, async ({ page }) => {
      await openGeirangerDay(page, viewport);
      const step = stepRow(page);
      await step.focus();
      await page.keyboard.press('Enter');
      const dialog = page.getByRole('dialog', { name: 'Dalsnibba vaateplatvorm' });
      await expect(dialog).toBeVisible();
      await expect(dialog.getByRole('heading', { name: 'Dalsnibba vaateplatvorm' })).toBeVisible();
      await expect(dialog.getByRole('link', { name: 'Juhata sinna' })).toHaveAttribute('href', /google\.com\/maps/);
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
      await expect(step).toBeFocused();
    });
  }

  test('closes on Back', async ({ page }) => {
    await openGeirangerDay(page, PHONE);
    await stepRow(page).click();
    await expect(page.getByRole('dialog', { name: 'Dalsnibba vaateplatvorm' })).toBeVisible();
    await page.goBack();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page).toHaveURL(new RegExp(`/paev/${GEIRANGER_DAY_ID}`));
  });

  test('closes when another view opens, and Back skips it', async ({ page }) => {
    // On a computer the step is a panel, so the bar stays in reach.
    await page.setViewportSize(COMPUTER);
    await page.clock.setFixedTime(BEFORE_NORWAY);
    await page.goto('/norra-2025/paevad?lang=et');
    await page.goto(`/norra-2025/paev/${GEIRANGER_DAY_ID}?lang=et`);
    await stepRow(page).click();
    await expect(page.getByRole('dialog', { name: 'Dalsnibba vaateplatvorm' })).toBeVisible();
    await views(page).getByRole('link', { name: 'Info' }).click();
    await expect(page).toHaveURL(/\/norra-2025\/info\?lang=et$/);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await page.goBack();
    await expect(page).toHaveURL(new RegExp(`/paev/${GEIRANGER_DAY_ID}`));
    await page.goBack();
    await expect(page).toHaveURL(/\/norra-2025\/paevad\?lang=et$/);
  });
});

test.describe('Kaart', () => {
  test.use({ viewport: PHONE, timezoneId: 'Europe/Oslo' });

  test('draws the road with its attribution, and on a trip day the steps left', async ({ page }) => {
    await page.clock.setFixedTime(GEIRANGER_DAY);
    await page.goto('/norra-2025/kaart?lang=et');
    const map = page.getByRole('region', { name: 'Kogu reisi teekond' });
    await expect(map.locator('canvas')).toBeVisible();
    await expect(page.locator('.maplibregl-ctrl-attrib')).toBeAttached();
    await expect(page.getByRole('group', { name: 'Kaardi ulatus' }).getByRole('button', { name: 'Täna' })).toHaveAttribute('aria-pressed', 'true');
    const left = page.getByRole('region', { name: 'Täna veel' });
    await expect(left).toContainText('Dalsnibba vaateplatvorm');
    await expect(left.getByRole('link', { name: /^Navigeeri: Dalsnibba vaateplatvorm/ })).toHaveAttribute('href', /google\.com\/maps/);
    // Driven all the way: no way there to switch to.
    await expect(page.getByRole('group', { name: 'Kaardi ulatus' }).getByRole('button')).toHaveText(['Täna', 'Kogu reis']);
    await expect(page.getByRole('link', { name: 'Kogu reis Google Mapsis' })).toHaveAttribute('href', /google\.com\/maps\/dir/);
  });

  test('has no toggle before a trip that is driven all the way', async ({ page }) => {
    await page.clock.setFixedTime(BEFORE_NORWAY);
    await page.goto('/norra-2025/kaart?lang=et');
    await expect(page.getByRole('region', { name: 'Kogu reisi teekond' }).locator('canvas')).toBeVisible();
    await expect(page.getByRole('group', { name: 'Kaardi ulatus' })).toHaveCount(0);
  });

  test('turns a flown trip from there to the whole way from Tallinn', async ({ page }) => {
    await page.clock.setFixedTime(BEFORE_NORWAY);
    await page.goto('/rooma-2027/kaart?lang=et');
    const map = page.getByRole('region', { name: 'Kogu reisi teekond' });
    const scope = page.getByRole('group', { name: 'Kaardi ulatus' });
    await expect(scope.getByRole('button')).toHaveText(['Kohapeal', 'Kogu teekond']);
    await expect(scope.getByRole('button', { name: 'Kohapeal' })).toHaveAttribute('aria-pressed', 'true');
    await expect(map.locator('.retk-spot[title="TLL"]')).toHaveCount(0);
    await scope.getByRole('button', { name: 'Kogu teekond' }).click();
    await expect(map).toHaveAttribute('data-scope', 'journey');
    for (const code of ['TLL', 'HEL', 'FCO']) await expect(map.locator(`.retk-spot[title="${code}"]`)).toBeVisible();
    await expect(map.locator('.retk-spot--dot, .retk-spot--boat')).toHaveCount(0);
  });

  test('the arrival day has a map of its flights from Tallinn', async ({ page }) => {
    await page.clock.setFixedTime(BEFORE_NORWAY);
    await page.goto('/rooma-2027/paev/d1-arrival?lang=et');
    const map = page.getByRole('region', { name: 'Päeva teekond' });
    for (const code of ['TLL', 'HEL', 'FCO']) await expect(map.locator(`.retk-spot[title="${code}"]`)).toBeVisible();
  });

  test('a day’s map marks its boat trip from the pier, and a tap opens the step', async ({ page }) => {
    await page.clock.setFixedTime(BEFORE_NORWAY);
    await page.goto('/kreeta-2025/paev/d4-beach?lang=et');
    const map = page.getByRole('region', { name: 'Päeva teekond' });
    // Two trips, each from its own pier.
    await expect(map.locator('.retk-spot--boat')).toHaveCount(4);
    await map.getByRole('button', { name: /^Dia saar:/ }).click();
    await expect(page.getByRole('dialog')).toContainText('Paadiga Dia saarele');
  });
});

test.describe('Info', () => {
  test.use({ timezoneId: 'Europe/Helsinki' });

  for (const viewport of [PHONE, COMPUTER]) {
    test(`shows its panels with tonight's stay at ${String(viewport.width)}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.clock.setFixedTime(LEVI_DAY);
      await page.goto('/lapland-2026/info?lang=et');
      for (const name of ['Ööbimised', 'Raha', 'Meelespea', 'Märkmed', 'Kasulikud lingid']) {
        await expect(page.getByRole('heading', { level: 2, name, exact: true })).toBeVisible();
      }
      await expect(page.getByText('Täna öösel')).toBeVisible();
    });
  }

  test('before the trip a stay far ahead opens to its detail rows, and Back closes it', async ({ page }) => {
    await page.setViewportSize(PHONE);
    await page.clock.setFixedTime(BEFORE_LAPLAND);
    await page.goto('/lapland-2026/info?lang=et');
    const sheet = page.getByRole('dialog');
    await page.getByRole('region', { name: 'Ööbimised' }).getByRole('button', { name: /Levi Hotel Spa/ }).click();
    await expect(sheet.getByText('64 m²: kaheinimesevoodi magamisosas ja diivanvoodi elutoas, oma saun.')).toBeVisible();
    await page.goBack();
    await expect(sheet).toHaveCount(0);
  });

  test('a budget row opens what it adds up, and Back closes it', async ({ page }) => {
    await page.setViewportSize(PHONE);
    await page.clock.setFixedTime(BEFORE_LAPLAND);
    await page.goto('/rooma-2027/info?lang=et');
    const sheet = page.getByRole('dialog');
    await page.getByRole('region', { name: 'Raha' }).getByRole('button', { name: /Lennud/ }).click();
    await expect(sheet.getByRole('heading', { name: 'Lennud' })).toBeVisible();
    const rome = atlasDocument().trips.find((trip) => trip.id === 'rooma-2027');
    const flights = rome?.budget?.find((row) => t(row.label, 'et') === 'Lennud')?.moneyIds ?? [];
    const first = rome?.money?.find((item) => item.id === flights[0]);
    if (!first) throw new Error('no flight sums in the Rome budget');
    await expect(sheet.getByText(t(moneyStatusLabel[first.status], 'et'), { exact: true }).first()).toBeVisible();
    await expect(sheet.locator('.money__row')).toHaveCount(flights.length);
    await page.goBack();
    await expect(sheet).toHaveCount(0);
  });

  test('a ticked item stays ticked after a reload', async ({ page }) => {
    await page.setViewportSize(PHONE);
    await page.clock.setFixedTime(BEFORE_LAPLAND);
    await page.goto('/lapland-2026/info?lang=et');
    const box = page.getByRole('checkbox').first();
    await expect(box).toHaveAttribute('aria-checked', 'false');
    await box.click();
    await page.reload();
    await expect(page.getByRole('checkbox').first()).toHaveAttribute('aria-checked', 'true');
  });

  test('a note opens from its chip', async ({ page }) => {
    await page.setViewportSize(PHONE);
    await page.clock.setFixedTime(BEFORE_LAPLAND);
    await page.goto('/lapland-2026/info?lang=et');
    const chip = page.getByRole('button', { name: 'Riided külmaks' });
    await chip.click();
    await expect(chip).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByRole('heading', { level: 3, name: 'Riided külmaks' })).toBeVisible();
  });
});

test.describe('Täna', () => {
  test.use({ viewport: PHONE, timezoneId: 'Europe/Oslo' });

  test('on a trip day opens on now and next', async ({ page }) => {
    // 15:30 in Oslo, inside the Dalsnibba stop, given an end here; Flydalsjuvet at 16:00 comes next.
    await page.clock.setFixedTime(new Date('2025-07-07T13:30:00Z'));
    let shaped = false;
    await page.route(/archive\/trips\.json/, async (route) => {
      const response = await route.fetch();
      const step = '"time":"~15:00","label":{"et":"Dalsnibba vaateplatvorm"';
      const body = await response.text();
      shaped ||= body.includes(step);
      await route.fulfill({ response, body: body.replace(step, `"end":"15:45",${step}`) });
    });
    await page.goto('/norra-2025?lang=et');
    await expect.poll(() => shaped).toBe(true);
    await expect(page.getByRole('heading', { level: 1, name: 'Geiranger' })).toBeVisible();
    await expect(page.getByText('Praegu', { exact: true })).toBeVisible();
    await expect(page.getByText('Järgmisena', { exact: true })).toBeVisible();
    const card = page.getByRole('region', { name: 'Flydalsjuvet' });
    await expect(card).toContainText('Järgmisena · ~16:00');
    await expect(card.getByRole('link', { name: 'Navigeeri' })).toHaveAttribute('href', /google\.com\/maps/);
    // Its detail stands on the card alone, the row under it keeps the name; the card opens the step from any place.
    const detail = card.locator('.retk-next__sub');
    await expect(detail).not.toBeEmpty();
    await expect(page.getByText((await detail.textContent()) ?? '', { exact: true })).toHaveCount(1);
    await card.click({ position: { x: 20, y: 90 } });
    await expect(page.getByRole('dialog', { name: 'Flydalsjuvet' })).toBeVisible();
  });
});

test('Back returns to the row it was opened from, on the days and on the shelf', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await page.clock.setFixedTime(BEFORE_LAPLAND);
  const goAndBack = async (link: Locator) => {
    await link.scrollIntoViewIfNeeded();
    const left = await page.evaluate(() => window.scrollY);
    expect(left).toBeGreaterThan(300);
    await link.click();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
    await page.goBack();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(left);
  };
  await page.goto('/?lang=et');
  await goAndBack(page.locator('a[href^="/norra-2025"]'));
  await page.goto('/lapland-2026/paevad?lang=et');
  await goAndBack(page.locator('a[href*="/paev/"]').last());
});

test('a stay leads to its place on the map', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await page.clock.setFixedTime(BEFORE_LAPLAND);
  await page.goto('/lapland-2026/info?lang=et');
  await page.getByRole('button', { name: /Levi Hotel Spa/ }).click();
  await expect(page.getByRole('dialog').getByRole('link', { name: 'Juhata sinna' })).toHaveAttribute('href', /google\.com\/maps/);
});


// Mälestus (ADR-015): a trip that is over opens on its look-back, on any screen.
test('a trip that is over opens on Mälestus, inside the width on a phone, a tablet and a computer', async ({ page }) => {
  await page.clock.setFixedTime(AFTER_LAPLAND);
  for (const width of [390, 820, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/lapland-2026?lang=et');
    await expect(page.getByRole('heading', { level: 1, name: 'Lapimaa' })).toBeVisible();
    await expect(page.locator('.retk-memory__stats')).toContainText('öörongi');
    await expect(page.getByRole('heading', { name: 'Teekond' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Päevad' })).toBeVisible();
    await expect(page.locator('.retk-memory__most')).toContainText('Pikim sõit');
    await expect(page.locator('.retk-memory__total')).toContainText('5443 €');
    const sizes = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
    expect(sizes[0], `scrollWidth at ${String(width)}`).toBeLessThanOrEqual(sizes[1] ?? 0);
  }
  // A trip without days has no Päevad, and no way to the plan.
  await page.goto('/krakov-2019?lang=et');
  await expect(page.locator('.retk-memory')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Päevad' })).toHaveCount(0);
  await expect(page.locator('.retk-memory__plan')).toHaveCount(0);
});

// A day's up to three photos: one large and the rest under it, and a photo that fails closes up.
test('a day with three photos shows three, and two when one fails, with no empty cell', async ({ page }) => {
  const second = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  const ids = ['aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', second, 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'];
  const jpeg = readFileSync('e2e/fixtures/photo.jpg');
  await page.route(/\/photo-picks\/norra-2025\.json/, (route) =>
    route.fulfill({ contentType: 'text/javascript', body: `export default ${JSON.stringify({ days: { '2025-07-05': ids, '2020-01-01': ['dddddddd-dddd-4ddd-8ddd-dddddddddddd'] } })};` }),
  );
  let failSecond = false;
  await page.route('**/photos/*.jpg', (route) =>
    route.request().url().includes(second) && failSecond ? route.abort() : route.fulfill({ body: jpeg, contentType: 'image/jpeg' }),
  );
  await page.clock.setFixedTime(new Date('2025-08-01T12:00:00Z'));
  await page.setViewportSize({ width: 390, height: 900 });
  await page.goto('/norra-2025?lang=et');
  const day = page.locator('.retk-memory__day', { has: page.locator('.retk-memory__photo') });
  await expect(day.locator('img')).toHaveCount(3);
  await expect(day.locator('img').nth(1)).toHaveAttribute('alt', /, foto 2$/);
  // A pick dated outside the itinerary is ignored.
  await expect(page.locator('.retk-memory__photos')).toHaveCount(1);

  // A tap opens the photo tapped with the rest of its day's, and Back closes it.
  await day.locator('button').nth(1).click();
  const viewer = page.locator('.retk-viewer');
  await expect(viewer.locator('.retk-viewer__title')).toContainText('2/3');
  await page.keyboard.press('ArrowRight');
  await expect(viewer.locator('.retk-viewer__title')).toContainText('3/3');
  // Two quick presses are two photos.
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await expect(viewer.locator('.retk-viewer__title')).toContainText('1/3');
  await page.goBack();
  await expect(viewer).toHaveCount(0);
  await expect(page).toHaveURL(/norra-2025/);

  failSecond = true;
  await page.reload();
  await day.scrollIntoViewIfNeeded();
  await expect(day.locator('img')).toHaveCount(2);
  const [first, last] = await day.locator('img').evaluateAll((imgs) => imgs.map((img) => img.getBoundingClientRect().width));
  expect(last, 'the pair stands full width, no empty cell').toBe(first);

  // A day whose photos all fail reads as its header alone.
  await page.route('**/photos/*.jpg', (route) => route.abort());
  await page.reload();
  await expect(page.getByRole('heading', { level: 3, name: 'Lillehammer' }).first()).toBeVisible();
  await expect(page.locator('.retk-memory__photos')).toBeHidden();
});

// Every control is a finger high wherever the pointer is coarse (ADR-035 point 1).
test.describe('a touch screen', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

  test('makes every control on Mälestus at least 44px high', async ({ page }) => {
    // The dev server has no photos, and one that fails takes its button away.
    const jpeg = readFileSync('e2e/fixtures/photo.jpg');
    await page.route('**/photos/*.jpg', (route) => route.fulfill({ body: jpeg, contentType: 'image/jpeg' }));
    await page.clock.setFixedTime(new Date('2025-08-01T12:00:00Z'));
    await page.goto('/norra-2025?lang=et');
    await expect(page.locator('.retk-memory')).toBeVisible();
    const controls = page.locator('.retk a:visible, .retk button:visible');
    await expect(controls.getByText('Raha täpsemalt')).toBeVisible();
    const short = await controls.evaluateAll((els) =>
      els
        .map((el) => ({ text: (el.textContent ?? '').trim() || el.getAttribute('aria-label') || el.tagName, h: el.getBoundingClientRect().height }))
        .filter(({ h }) => h < 44),
    );
    expect(short).toEqual([]);
  });
});
