import { expect, test } from '@playwright/test';
import { signIn } from '../support/auth';
import { ADMIN_EMAIL, EMPLOYEE_EMAIL } from '../support/constants';

test('an employee adds a personal event that nobody else sees', async ({ browser }) => {
  const eva = await (await browser.newContext({ viewport: { width: 375, height: 800 } })).newPage();
  await signIn(eva, EMPLOYEE_EMAIL);
  await eva.goto('/calendar?view=agenda');
  await eva.getByRole('button', { name: 'New event' }).click();
  const form = eva.getByRole('form', { name: 'New event' });
  await form.getByLabel('Title').fill('Dentist');
  await form.getByLabel('Start time').fill('09:00');
  await form.getByLabel('End time').fill('10:30');
  await form.getByRole('button', { name: 'Add event' }).click();
  await expect(eva.getByText('Dentist')).toBeVisible();
  await expect(eva.getByText('09:00 – 10:30')).toBeVisible();
  await expect(eva.getByText('My events', { exact: true }).first()).toBeVisible();

  const ada = await (await browser.newContext()).newPage();
  await signIn(ada, ADMIN_EMAIL);
  await ada.goto('/calendar?view=agenda');
  await expect(ada.getByRole('heading', { name: 'Calendar' })).toBeVisible();
  await expect(ada.getByText('Dentist')).toHaveCount(0);
});

test('a company event reaches everybody, and only administrators can change it', async ({
  browser,
}) => {
  const ada = await (await browser.newContext({ viewport: { width: 375, height: 800 } })).newPage();
  await signIn(ada, ADMIN_EMAIL);
  await ada.goto('/calendar?view=agenda');
  await ada.getByRole('button', { name: 'New event' }).click();
  const form = ada.getByRole('form', { name: 'New event' });
  // the radio is visually hidden; its label is what a person clicks
  await form.getByText('Everybody', { exact: true }).click();
  await form.getByLabel('Title').fill('Company picnic');
  // the box itself is visually hidden; the row is what a person clicks
  await form.getByText('All day').click();
  await expect(form.getByLabel('All day')).toBeChecked();
  await form.getByRole('button', { name: 'Add event' }).click();
  await expect(ada.getByText('Company picnic')).toBeVisible();

  const eva = await (await browser.newContext()).newPage();
  await signIn(eva, EMPLOYEE_EMAIL);
  await eva.goto('/calendar?view=agenda');
  const row = eva.getByText('Company picnic').locator('xpath=ancestor::li');
  await expect(row).toBeVisible();
  // an employee can open and read it, but not change it
  await row.getByRole('button', { name: 'Company picnic' }).click();
  const theirs = eva.getByRole('dialog', { name: 'Company picnic' });
  await expect(theirs.getByText('You can see this event but not change it.')).toBeVisible();
  await expect(theirs.getByRole('button', { name: 'Edit' })).toHaveCount(0);
  await expect(theirs.getByRole('button', { name: 'Delete' })).toHaveCount(0);
  await eva.keyboard.press('Escape');
  await expect(theirs).toHaveCount(0);

  // the administrator who made it can change it
  await ada.getByRole('button', { name: 'Company picnic' }).first().click();
  const mine = ada.getByRole('dialog', { name: 'Company picnic' });
  await expect(mine.getByRole('button', { name: 'Edit' })).toBeVisible();
  await expect(mine.getByRole('button', { name: 'Delete' })).toBeVisible();
});

test('views switch and the month shows the event day', async ({ page }) => {
  await signIn(page, EMPLOYEE_EMAIL);
  await page.goto('/calendar?view=month');
  await expect(page.getByRole('grid')).toBeVisible();
  // her own event and the company's; a public holiday today adds its own
  await expect(
    page.getByRole('gridcell', { name: /, ([2-9]|\d\d) entries$/ }).first(),
  ).toBeVisible();
  for (const view of ['Week', 'Day', 'Agenda', 'Month']) {
    await page.getByRole('tab', { name: view }).click();
    await expect(page.getByRole('tab', { name: view })).toHaveAttribute('aria-selected', 'true');
  }
});
