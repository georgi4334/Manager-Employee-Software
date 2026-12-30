import { expect, test } from '@playwright/test';
import { signIn } from '../support/auth';
import { ADMIN_EMAIL, EMPLOYEE_EMAIL } from '../support/constants';

// Onboarding checklists (docs/adr/0040-onboarding-checklists.md): a template, a checklist for Eva, steps ticked by
// the HR group and by Eva herself.
test('HR builds a template, starts it for a person, and both tick their steps', async ({
  browser,
}) => {
  const ada = await (await browser.newContext()).newPage();
  await signIn(ada, ADMIN_EMAIL);
  await ada.goto('/checklists?tab=templates');
  await ada.getByRole('button', { name: 'New template' }).click();
  const dialog = ada.getByRole('dialog', { name: 'New template' });
  await dialog.getByLabel('Name').fill('Welcome');
  await dialog.getByRole('button', { name: 'Add a step' }).click();
  await dialog.getByLabel('Title').fill('Order a laptop');
  await dialog.getByLabel('Title').press('Enter');
  await expect(dialog.getByLabel('Title')).toHaveValue('');
  await dialog.getByLabel('Title').fill('Read the handbook');
  await dialog.getByLabel('Who does it').selectOption({ label: 'The person' });
  await dialog.getByLabel('When').selectOption({ label: 'Days after' });
  await dialog.getByLabel('Number of days').fill('3');
  await dialog.getByRole('button', { name: 'Create template' }).click();
  await expect(dialog).toBeHidden();
  const templates = ada.getByRole('main').getByRole('list', { name: 'Templates' });
  await expect(templates.getByRole('link', { name: 'Welcome' })).toBeVisible();

  await ada.goto('/checklists?tab=people');
  await ada.getByRole('button', { name: 'Start a checklist' }).click();
  await ada.getByLabel('Person').selectOption({ label: 'Eva Employee' });
  await ada.getByLabel('Template').selectOption({ label: 'Welcome (Onboarding)' });
  await ada.getByRole('button', { name: 'Start', exact: true }).click();
  const people = ada.getByRole('main').getByRole('list', { name: 'People' });
  await expect(people.getByRole('link', { name: 'Eva Employee' })).toBeVisible();
  await expect(people).toContainText('0 of 2 done');

  // the HR step waits for the administrator (HR group)
  await ada.goto('/checklists');
  const mine = ada.getByRole('main').getByRole('list', { name: 'My to-dos' });
  await mine.getByRole('checkbox', { name: 'Mark “Order a laptop” as done' }).click();
  await expect(ada.getByText('Nothing is waiting for you.')).toBeVisible();

  const eva = await (await browser.newContext({ viewport: { width: 375, height: 800 } })).newPage();
  await signIn(eva, EMPLOYEE_EMAIL);
  await eva.goto('/checklists');
  await eva.getByRole('checkbox', { name: 'Mark “Read the handbook” as done' }).click();
  await expect(eva.getByText('Nothing is waiting for you.')).toBeVisible();

  await ada.goto('/checklists?tab=people');
  await ada.getByLabel('Status').selectOption({ label: 'Done' });
  await expect(
    ada.getByRole('main').getByRole('list', { name: 'People' }).getByText('2 of 2 done'),
  ).toBeVisible();

  // the same checklist on Eva's profile (ADR 0040, follow-ups)
  await ada.goto('/employees');
  await ada
    .locator('main a[href^="/employees/"]')
    .filter({ hasText: 'Eva Employee' })
    .first()
    .click();
  const card = ada.getByRole('list', { name: 'Checklists about Eva Employee' });
  await expect(card.getByRole('link', { name: 'Open Welcome' })).toContainText('2 of 2 done');
});
