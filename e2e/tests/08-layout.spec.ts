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

test('a long name in the days of the team keeps its room beside the hours', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await signIn(page, ADMIN_EMAIL);
  await page.evaluate(() => localStorage.setItem('intime.language', 'de'));
  const names = [
    ['Maximiliane-Charlotte', 'Schwarzenberger-Hohenstein'],
    ['Wolfeschlegelsteinhausenbergerdorff', 'Ng'],
  ];
  await page.route('**/attendance/days?*', async (route) => {
    const response = await route.fetch();
    const body = (await response.json()) as { items: { employee: object }[] };
    body.items.forEach((day, i) => {
      const [firstName, lastName] = names[i % names.length]!;
      day.employee = { ...day.employee, firstName, lastName };
    });
    await route.fulfill({ response, json: body });
  });
  await page.goto('/attendance?tab=team');
  for (const name of names) {
    const card = page.getByRole('article', { name: name.join(' ') }).first();
    await card.scrollIntoViewIfNeeded();
    const text = await card.getByText(name.join(' '), { exact: true }).evaluate((element) => {
      const range = document.createRange();
      range.selectNodeContents(element);
      const { right, bottom } = range.getBoundingClientRect();
      return { right, bottom, width: element.clientWidth };
    });
    const hours = (await card
      .getByText(/^\d+ Std\. \d+ Min\.$/)
      .first()
      .boundingBox())!;
    expect(text.width, 'room for the name').toBeGreaterThan(200);
    expect(text.right, 'the name stays in the card').toBeLessThanOrEqual(375 - 32);
    expect(hours.y, 'the hours are on a line of their own').toBeGreaterThanOrEqual(text.bottom - 1);
  }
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
