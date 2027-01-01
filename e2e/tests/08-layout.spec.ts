import { expect, test } from '@playwright/test';
import { signIn } from '../support/auth';
import { ADMIN_EMAIL } from '../support/constants';
import { SIGNED_IN } from '../support/pages';

// German has the longest words; no page may scroll sideways on a phone.
test('no page scrolls sideways on a phone in German', async ({ page }) => {
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 375, height: 800 });
  await signIn(page, ADMIN_EMAIL);
  await page.evaluate(() => localStorage.setItem('intime.language', 'de'));
  const wide: string[] = [];
  for (const path of SIGNED_IN) {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    await expect(page.locator('html')).toHaveAttribute('lang', 'de');
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    if (overflow > 1) wide.push(`${path} (${overflow}px)`);
  }
  expect(wide).toEqual([]);
});

// Beside the side menu the header is at its narrowest; what does not fit is cut off and cannot be scrolled to.
test('the whole header is in view on tablets and small laptops', async ({ page }) => {
  await signIn(page, ADMIN_EMAIL);
  for (const language of ['de', 'bg', 'en']) {
    await page.evaluate((l) => localStorage.setItem('intime.language', l), language);
    for (const width of [768, 1024]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto('/');
      await expect(page.locator('html')).toHaveAttribute('lang', language);
      await page.waitForLoadState('networkidle');
      const last = page.locator('header button').last(); // profile and settings
      await expect(last, `${language}, ${width}px`).toBeInViewport({ ratio: 1 });
    }
  }

  // The panels open inside the page, never under the side menu.
  await page.setViewportSize({ width: 768, height: 800 });
  for (const name of [/^Working time/, /^Notifications/]) {
    await page.locator('header').getByRole('button', { name }).click();
    const panel = await page.getByRole('dialog', { name }).boundingBox();
    const header = await page.locator('header').boundingBox();
    expect(panel?.x, String(name)).toBeGreaterThanOrEqual(header?.x ?? Infinity);
    await page.keyboard.press('Escape');
  }
});
