import { expect, test, type Locator, type Page } from '@playwright/test';
import { signIn } from '../support/auth';
import { ADMIN_EMAIL } from '../support/constants';

// The other specs run with reduced motion; these ones check that the motion itself happens.
test.use({ contextOptions: { reducedMotion: 'no-preference' } });

const transformOf = (locator: Locator) =>
  locator.evaluate((element) => getComputedStyle(element).transform);

/**
 * From now on everything that has slid to its place is marked. The page notes it itself: looking in
 * the middle of a slide of half a second fails on a busy computer.
 */
const markSlides = (page: Page) =>
  page.evaluate(() =>
    document.addEventListener('transitionend', ({ target, propertyName }) => {
      if (propertyName === 'transform') (target as HTMLElement).setAttribute('data-slid', 'true');
    }),
  );

test('the profile drawer slides in and out instead of jumping', async ({ page }) => {
  await signIn(page, ADMIN_EMAIL);
  await page.goto('/');
  await markSlides(page);
  await page.getByRole('button', { name: 'Profile and settings' }).click();
  const drawer = page.getByRole('dialog', { name: /@/ });
  await expect(drawer).toHaveAttribute('data-slid', 'true');
  expect(await transformOf(drawer)).toBe('none');

  await page.getByRole('button', { name: 'Close' }).click();
  // it stays for the exit and then leaves the page
  await expect(drawer).toHaveCount(0, { timeout: 3000 });
});

test('the tab highlight glides to the chosen tab', async ({ page }) => {
  await signIn(page, ADMIN_EMAIL);
  await page.goto('/leave');
  const list = page.getByRole('tablist').first();
  const thumb = list.locator('span[aria-hidden="true"]');
  await thumb.waitFor();
  const before = await transformOf(thumb);
  const second = list.getByRole('tab').nth(1);
  await second.click();
  await expect.poll(() => transformOf(thumb), { timeout: 3000 }).not.toBe(before);
  // it ends exactly under the chosen tab
  const left = await second.evaluate((element) => (element as HTMLElement).offsetLeft);
  await expect
    .poll(() => transformOf(thumb), { timeout: 3000 })
    .toBe(`matrix(1, 0, 0, 1, ${left}, 0)`);
  await expect(list.getByRole('tab').nth(1)).toHaveAttribute('aria-selected', 'true');
});

test('a new page glides in', async ({ page }) => {
  await signIn(page, ADMIN_EMAIL);
  await page.goto('/');
  await page
    .getByRole('navigation', { name: /Mobile navigation|Main navigation/ })
    .getByRole('link', { name: 'Leave' })
    .first()
    .click();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  expect(await page.locator('main > .motion-route').count()).toBe(1);
});

test('the phone menu sheet rises and lowers', async ({ page }) => {
  await signIn(page, ADMIN_EMAIL);
  await page.goto('/');
  await markSlides(page);
  await page.getByRole('button', { name: 'More' }).click();
  const sheet = page.getByRole('dialog', { name: 'More navigation' });
  await expect(sheet).toHaveAttribute('data-slid', 'true');
  expect(await transformOf(sheet)).toBe('none');
  await page.getByRole('button', { name: 'More' }).click();
  await expect(sheet).toHaveCount(0, { timeout: 3000 });
});
