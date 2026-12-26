import { test, expect } from '@playwright/test';

test.describe('design preview', () => {
  test('lists the colour tokens and follows the theme toggle', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => {
      errors.push(err.message);
    });

    await page.goto('/design-preview.html');

    const swatches = page.locator('.dp-token--color');
    await expect(swatches.first()).toBeVisible();
    expect(await swatches.count()).toBeGreaterThanOrEqual(10);
    const values = await swatches.locator('.dp-token__value').allTextContents();
    expect(values.every((value) => value.trim().length > 0), values.join(', ')).toBe(true);

    await expect(page.locator('.dp-error')).toHaveCount(0);
    await expect(page.locator('[data-token="retk-trip"] .dp-token__value')).not.toBeEmpty();
    const bg = page.locator('[data-token="bg"] .dp-token__value');
    const light = await bg.textContent();
    await page.getByRole('button', { name: 'Dark', exact: true }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(bg).not.toHaveText(light ?? '');

    expect(errors).toEqual([]);
  });

  test('fits a 375px viewport', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/design-preview.html');
    await expect(page.locator('.dp-token').first()).toBeVisible();

    // body has overflow-x: hidden, so an overflow would be clipped rather than
    // scrollable; measure the elements instead of the scroll width.
    const overflowing = await page.evaluate(() =>
      Array.from(document.querySelectorAll('body *'))
        .filter((node) => node.getBoundingClientRect().right > window.innerWidth + 0.5)
        .map((node) => `${node.tagName.toLowerCase()}.${node.className}`),
    );
    expect(overflowing).toEqual([]);
  });
});
