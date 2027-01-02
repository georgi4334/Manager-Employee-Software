import { expect, test } from '@playwright/test';
import { signIn } from '../support/auth';
import { ADMIN_EMAIL, EMPLOYEE_EMAIL } from '../support/constants';

// Simple requests (docs/adr/0055-simple-requests.md): asked on a phone, approved in "Waiting for me", done and declined
// on the page.
test('a request goes to HR, is approved and done, and another one is declined', async ({
  page: ada,
  browser,
}) => {
  const eva = await (await browser.newContext({ viewport: { width: 375, height: 800 } })).newPage();
  await signIn(eva, EMPLOYEE_EMAIL);
  await eva.goto('/requests');
  const send = async (text: string) => {
    await eva.getByRole('button', { name: 'New request' }).click();
    const dialog = eva.getByRole('dialog', { name: 'New request' });
    await dialog.getByRole('button', { name: 'Certificate' }).click();
    await expect(dialog.getByText('Goes to HR')).toBeVisible();
    await dialog.getByLabel('Details').fill(text);
    await dialog.getByRole('button', { name: 'Send' }).click();
    await expect(dialog).toBeHidden();
  };
  await send('Proof of work for my bank');
  await send('A copy of my diploma');
  const mine = eva.getByRole('main').getByRole('list', { name: 'My requests' });
  const card = (text: string) => mine.getByRole('listitem').filter({ hasText: text });
  await expect(card('Proof of work')).toContainText('Waiting');

  await signIn(ada, ADMIN_EMAIL);
  await ada.goto('/inbox');
  const waiting = ada.getByRole('main').getByRole('list', { name: /^Requests/ });
  const row = waiting.getByRole('listitem').filter({ hasText: 'Proof of work for my bank' });
  await row.getByRole('button', { name: 'Approve the request of Eva Employee' }).click();
  await expect(row.getByRole('button', { name: /Mark the request/ })).toBeVisible();

  await ada.goto('/requests?tab=handle');
  const handle = ada.getByRole('main').getByRole('list', { name: 'To handle' });
  const todo = (text: string) => handle.getByRole('listitem').filter({ hasText: text });
  await todo('Proof of work')
    .getByRole('button', { name: /^Mark done/ })
    .click();
  await expect(todo('Proof of work')).toHaveCount(0);
  await todo('A copy of my diploma')
    .getByRole('button', { name: /^Decline/ })
    .click();
  const dialog = ada.getByRole('dialog', { name: 'Decline the request of Eva Employee' });
  await dialog.getByLabel('Your answer').fill('We do not keep diplomas');
  await dialog.getByRole('button', { name: 'Decline' }).click();
  await expect(ada.getByText('Nothing to handle.')).toBeVisible();

  await eva.reload();
  await expect(card('Proof of work')).toContainText('Done');
  await expect(card('A copy of my diploma')).toContainText('Ada Admin: We do not keep diplomas');
  await expect(eva.getByRole('main').getByRole('button', { name: /Take back/ })).toHaveCount(0);
});

test('HR adds a kind and switches it off again', async ({ page }) => {
  await signIn(page, ADMIN_EMAIL);
  await page.goto('/requests?tab=kinds');
  await page.getByRole('button', { name: 'Add a kind' }).click();
  const dialog = page.getByRole('dialog', { name: 'Add a kind' });
  await dialog.getByLabel('Name').fill('Parking space');
  await dialog.getByText('A person', { exact: true }).click();
  await dialog.getByLabel('Person', { exact: true }).selectOption({ label: 'Ada Admin' });
  await dialog.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('main').getByRole('list', { name: 'Kinds' })).toContainText(
    'Goes to: Ada Admin',
  );
  await page.getByRole('button', { name: 'Switch off Parking space' }).click();
  await expect(page.getByRole('button', { name: 'Switch on Parking space' })).toBeVisible();

  await page.goto('/requests?new=1');
  const form = page.getByRole('dialog', { name: 'New request' });
  await expect(form.getByRole('button', { name: 'Equipment' })).toBeVisible();
  await expect(form.getByRole('button', { name: 'Parking space' })).toHaveCount(0);
});
