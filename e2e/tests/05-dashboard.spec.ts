import { expect, test, type Page } from '@playwright/test';
import { signIn } from '../support/auth';
import { ADMIN_EMAIL, EMPLOYEE_EMAIL } from '../support/constants';

const widgets = (page: Page) => page.getByRole('list', { name: 'Dashboard' });

test('an administrator arranges the dashboard for everybody', async ({ page }) => {
  await signIn(page, ADMIN_EMAIL);
  await expect(widgets(page).getByRole('heading', { name: 'Latest notifications' })).toBeVisible();

  await page.getByRole('button', { name: 'Customize' }).click();
  await page.getByRole('button', { name: 'Remove Latest notifications' }).click();
  await page.getByRole('button', { name: 'Add widget', exact: true }).click();
  await page.getByRole('button', { name: 'Add People', exact: true }).click();
  await page.getByRole('button', { name: 'Move People', exact: true }).click();
  await page.getByRole('button', { name: 'Move People up' }).click();
  await page.getByRole('button', { name: 'Save layout' }).click();

  await expect(page.getByRole('button', { name: 'Customize' })).toBeVisible();
  await expect(widgets(page).getByRole('heading', { name: 'People', exact: true })).toBeVisible();
  await expect(widgets(page).getByRole('heading', { name: 'Latest notifications' })).toHaveCount(0);
  // the order is stored: People sits right before the last default widget
  const titles = await widgets(page).getByRole('heading', { level: 2 }).allTextContents();
  expect(titles.indexOf('People')).toBe(titles.length - 2);
});

test('everybody sees the layout; only the administrator can change it', async ({ page }) => {
  await signIn(page, EMPLOYEE_EMAIL);
  await expect(widgets(page).getByRole('heading', { name: 'People', exact: true })).toBeVisible();
  await expect(widgets(page).getByRole('heading', { name: 'Latest notifications' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Customize' })).toHaveCount(0);
  // a widget an employee may not use is not shown at all
  await expect(widgets(page).getByRole('heading', { name: 'Leave to approve' })).toHaveCount(0);
});

test('the administrator can go back to the default', async ({ page }) => {
  await signIn(page, ADMIN_EMAIL);
  await page.getByRole('button', { name: 'Customize' }).click();
  await page.getByRole('button', { name: 'Reset to default' }).click();
  await expect(page.getByRole('button', { name: 'Customize' })).toBeVisible();
  await expect(widgets(page).getByRole('heading', { name: 'Latest notifications' })).toBeVisible();
  await expect(widgets(page).getByRole('heading', { name: 'People', exact: true })).toHaveCount(0);
});

test.describe('with a mouse on a wide screen', () => {
  test.use({ isMobile: false, hasTouch: false, viewport: { width: 1440, height: 1000 } });

  test('a widget dragged into a row of four trades places, and the layout is stored', async ({
    page,
  }) => {
    await signIn(page, ADMIN_EMAIL);
    await page.getByRole('button', { name: 'Customize' }).click();
    // the first row has four figures: the one under the mouse takes the dragged card's place
    const item = (id: string) => page.locator(`li[data-widget="${id}"]`);
    await item('attendance').locator('[data-drag-handle]').dragTo(item('stat_hours'));
    await page.getByRole('button', { name: 'Save layout' }).click();
    await expect(page.getByRole('button', { name: 'Customize' })).toBeVisible();

    await page.reload();
    await expect(item('attendance')).toBeVisible();
    const order = await page
      .locator('li[data-widget]')
      .evaluateAll((all) => all.map((li) => (li as HTMLElement).dataset.widget));
    expect(order.slice(0, 5)).toEqual([
      'stat_presence',
      'stat_approvals',
      'attendance',
      'stat_workload',
      'stat_hours',
    ]);

    await page.getByRole('button', { name: 'Customize' }).click();
    await page.getByRole('button', { name: 'Reset to default' }).click();
    await expect(page.getByRole('button', { name: 'Customize' })).toBeVisible();
  });
});

test('the default layout carries the chart widgets, their figures in text', async ({ page }) => {
  await signIn(page, ADMIN_EMAIL);
  await expect(widgets(page).getByRole('heading', { name: 'Hours trend' })).toBeVisible();
  const flow = widgets(page)
    .getByRole('listitem')
    .filter({ has: page.getByRole('heading', { name: 'Task flow' }) });
  // the earlier specs may or may not have created tasks: either the parts or the empty state, always in words
  await expect(flow.getByText(/To do|No tasks yet/).first()).toBeVisible();
});
