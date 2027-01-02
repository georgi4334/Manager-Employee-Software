import { expect, test, type Page } from '@playwright/test';
import { signIn } from '../support/auth';
import { ADMIN_EMAIL, EMPLOYEE_EMAIL } from '../support/constants';

// Who is in, who is away (docs/adr/0056-who-is-in.md). Off at the start; it stays on afterwards, so the checks of every
// page (06-accessibility, 08-layout) see the tab.
const PAGE = '/attendance?tab=week';
const PHONE = { width: 375, height: 812 };
const DESKTOP = { width: 1280, height: 800 };

const fits = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

/** To next week: every day of it can still be planned, whatever day the tests run on. */
async function openNextWeek(page: Page) {
  await page.goto(PAGE);
  await expect(page.getByRole('list', { name: 'My week' })).toBeVisible();
  await page.getByRole('button', { name: 'Next week' }).click();
  await expect(page.getByRole('button', { name: 'Previous week' })).toBeEnabled();
}

test('off: no tab, and the server has nothing; the administrator switches it on', async ({
  page,
}) => {
  await signIn(page, ADMIN_EMAIL);
  const main = page.getByRole('main');
  // a retry finds it switched on already
  await page.request.put('/api/v1/settings/workspace', { data: { teamWeek: false } });
  expect((await page.request.get('/api/v1/team-week')).status()).toBe(404);
  await page.goto('/attendance');
  await expect(main.getByRole('tab', { name: 'History' })).toBeVisible();
  await expect(main.getByRole('tab', { name: 'Who is in' })).toHaveCount(0);

  await page.goto('/settings/workspace');
  await page.getByText('Who is in, who is away', { exact: true }).click();
  await expect(page.getByRole('switch', { name: 'Who is in, who is away' })).toBeChecked();
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Saved. The changes apply from now on.')).toBeVisible();
  await page.goto('/attendance');
  await main.getByRole('tab', { name: 'Who is in' }).click();
  await expect(main.getByRole('heading', { name: 'People' })).toBeVisible();
});

test('on a phone: the usual week once, then one day changed', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await signIn(page, EMPLOYEE_EMAIL);
  await openNextWeek(page);
  await expect(
    page.getByText('Your managers, your team, HR and administrators see this.'),
  ).toBeVisible();

  await page.getByRole('button', { name: 'My usual week' }).click();
  const dialog = page.getByRole('dialog', { name: 'My usual week' });
  for (const day of ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'])
    await dialog
      .getByRole('group', { name: day })
      .getByText(day === 'Friday' ? 'Remote' : 'Office')
      .click();
  expect(await fits(page)).toBe(true);
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(dialog).toHaveCount(0);

  // whichever day is free: leave of the earlier specs or a holiday may cover some
  const week = page.getByRole('list', { name: 'My week' });
  const office = week.getByRole('button', { name: /: Office\. Change$/ });
  await expect(office.first()).toBeVisible();
  const before = await office.count();
  const day = (await office.first().getAttribute('aria-label'))!.split(':')[0]!;
  await office.first().click();
  await page.getByRole('dialog').getByRole('button', { name: 'Field work' }).click();
  await expect(week.getByRole('button', { name: `${day}: Field work. Change` })).toBeVisible();
  await expect(office).toHaveCount(before - 1);
  expect(await fits(page)).toBe(true);
});

test('on a computer: everybody by days, and the card on the dashboard', async ({ page }) => {
  await page.setViewportSize(DESKTOP);
  await signIn(page, ADMIN_EMAIL);
  await page.goto(PAGE);
  const row = page.getByRole('table', { name: 'People' }).getByRole('row', { name: /Eva/ });
  await expect(row.getByRole('cell')).not.toHaveCount(0);
  await page.getByRole('button', { name: 'Next week' }).click();
  await expect(row.getByText('Field work')).toHaveCount(1);
  expect(await fits(page)).toBe(true);

  // the card is offered, and not in the default dashboard
  await page.goto('/');
  await page.getByRole('button', { name: 'Customize' }).click();
  await page.getByRole('button', { name: 'Add widget', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Add Who is in', exact: true })).toBeVisible();
});
