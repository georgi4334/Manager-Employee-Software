import { expect, test } from '@playwright/test';
import { signIn } from '../support/auth';
import { ADMIN_EMAIL, EMPLOYEE_EMAIL } from '../support/constants';

const inDays = (n: number) => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

test('an employee schedules a 1:1 with their manager and writes notes', async ({ page }) => {
  // the administrator makes herself Eva's manager
  await signIn(page, ADMIN_EMAIL);
  const people = (await (await page.request.get('/api/v1/employees?pageSize=100')).json()) as {
    items: { id: string; firstName: string }[];
  };
  const id = (name: string) => people.items.find((p) => p.firstName === name)!.id;
  const res = await page.request.put(`/api/v1/org/employees/${id('Eva')}/assignment`, {
    data: { managerId: id('Ada'), departmentId: null },
  });
  expect(res.status()).toBe(204);

  const eva = await (
    await page
      .context()
      .browser()!
      .newContext({ viewport: { width: 375, height: 800 } })
  ).newPage();
  await signIn(eva, EMPLOYEE_EMAIL);
  await eva.goto('/one-on-ones');
  await eva.getByRole('button', { name: 'Schedule a 1:1' }).click();
  const form = eva.getByRole('form', { name: 'Schedule a 1:1' });
  await expect(form.getByLabel('With')).toHaveText(/My manager \(Ada Admin\)/);
  await form.getByLabel('Date').fill(inDays(7));
  await form.getByLabel('Time').fill('10:00');
  await form.getByLabel('Agenda (optional)').fill('Career plans');
  await form.getByRole('button', { name: 'Schedule' }).click();

  await expect(eva.getByRole('heading', { name: '1:1 with Ada Admin' })).toBeVisible();
  const notes = eva.getByRole('form', { name: 'Notes' });
  await expect(notes.getByLabel('Agenda')).toHaveValue('Career plans');
  await notes.getByLabel('Shared notes').fill('We agreed on a training budget');
  await notes.getByLabel('Your private notes').fill('Ask about the raise');
  await notes.getByRole('button', { name: 'Save notes' }).click();
  await expect(eva.getByText('Saved.')).toBeVisible();

  const items = eva.getByRole('form', { name: 'New action item' });
  await items.getByLabel('What needs to be done').fill('Send the course list');
  await items.getByRole('button', { name: 'Add' }).click();
  await expect(eva.getByRole('list', { name: 'Action items' })).toContainText(
    'Send the course list',
  );
});

test('the manager sees the shared notes but never the private ones', async ({ page, browser }) => {
  await signIn(page, ADMIN_EMAIL);
  await page.goto('/one-on-ones');
  await expect(page.getByText('You are the manager')).toBeVisible();
  await page.getByRole('link', { name: '1:1 with Eva Employee' }).click();

  const notes = page.getByRole('form', { name: 'Notes' });
  await expect(notes.getByLabel('Shared notes')).toHaveValue('We agreed on a training budget');
  await expect(notes.getByLabel('Your private notes')).toHaveValue('');
  await expect(page.getByText('Ask about the raise')).toHaveCount(0);
  await expect(page.getByRole('list', { name: 'Action items' })).toContainText(
    'Send the course list',
  );

  await notes.getByLabel('Your private notes').fill('Eva is ready for more');
  await notes.getByRole('button', { name: 'Save notes' }).click();
  await expect(page.getByText('Saved.')).toBeVisible();
  const items = page.getByRole('form', { name: 'New action item' });
  await items.getByLabel('What needs to be done').fill('Approve the budget');
  await expect(items.getByLabel('Who')).toHaveValue('');
  await items.getByRole('button', { name: 'Add' }).click();
  await page.getByRole('checkbox', { name: 'Done: Approve the budget' }).click();
  await expect(page.getByRole('checkbox', { name: 'Done: Approve the budget' })).toBeChecked();

  // Eva still sees only her own private note
  const eva = await (await browser.newContext()).newPage();
  await signIn(eva, EMPLOYEE_EMAIL);
  await eva.goto('/one-on-ones');
  await eva.getByRole('link', { name: '1:1 with Ada Admin' }).click();
  await expect(eva.getByLabel('Your private notes')).toHaveValue('Ask about the raise');
  await expect(eva.getByText('Eva is ready for more')).toHaveCount(0);

  // marking it done moves it to the past
  await page.getByRole('button', { name: 'Mark as done' }).click();
  await page.goto('/one-on-ones?status=past');
  await expect(page.getByRole('link', { name: '1:1 with Eva Employee' })).toBeVisible();
});

test('a 1:1 every two weeks: scheduled in the calendar, moved once, ended by the other', async ({
  page,
  browser,
}) => {
  const [first, second, third] = [inDays(14), inDays(28), inDays(42)];
  await signIn(page, ADMIN_EMAIL);
  await page.goto(`/calendar?view=month&date=${first}&day=${first}`);
  await page.getByRole('button', { name: 'New event' }).click();
  await page.getByRole('dialog', { name: 'New event' }).getByText('1:1', { exact: true }).click();
  const form = page.getByRole('form', { name: 'Schedule a 1:1' });
  await form.getByLabel('With').selectOption({ label: 'Eva Employee' });
  await expect(form.getByLabel('Date')).toHaveValue(first);
  await form.getByRole('button', { name: 'Find a time' }).click();
  await expect(form.getByRole('list', { name: 'Suggested times' })).toBeVisible();
  await form.getByLabel('Time', { exact: true }).fill('11:00');
  await form.getByText('Every 2 weeks').click();
  await expect(form.getByText('Only the first meeting is checked.')).toBeVisible();
  await form.getByRole('button', { name: 'Schedule' }).click();
  await expect(page.getByText('1:1 scheduled.')).toBeVisible();

  // it is in the calendar at once, and leads to the meeting with what is open from last time
  const meeting = { name: '1:1 with Eva Employee' };
  await page.getByRole('main').getByRole('button', meeting).first().click();
  const dialog = page.getByRole('dialog', meeting);
  await expect(dialog.getByText('Repeats every 2 weeks')).toBeVisible();
  await dialog.getByRole('link', { name: 'Open 1:1 meetings › Eva Employee' }).click();
  await expect(page.getByRole('heading', meeting)).toBeVisible();
  await page.getByRole('checkbox', { name: 'Done: Send the course list' }).click();
  await expect(page.getByRole('checkbox', { name: 'Done: Send the course list' })).toBeChecked();

  // only this one moves
  await page.getByRole('button', { name: 'Change the time' }).click();
  const change = page.getByRole('dialog', { name: 'Change the time' });
  await change.getByLabel('Time', { exact: true }).fill('12:00');
  await change.getByRole('button', { name: 'Save' }).click();
  await expect(change).toHaveCount(0);
  await expect(page.getByText('12:00–12:30')).toBeVisible();

  // Eva finds the next one at the usual time, and ends the series from there on
  const eva = await (await browser.newContext()).newPage();
  await signIn(eva, EMPLOYEE_EMAIL);
  const entry = eva.getByRole('main').getByRole('button', { name: /1:1 with Ada Admin/ });
  await eva.goto(`/calendar?view=day&date=${third}`);
  await expect(entry.first()).toBeVisible();
  await eva.goto(`/calendar?view=day&date=${second}`);
  await entry.first().click();
  const details = eva.getByRole('dialog', { name: '1:1 with Ada Admin' });
  await expect(details.getByText('11:00 – 11:30')).toBeVisible();
  await details.getByRole('link', { name: /^Open 1:1 meetings/ }).click();
  await eva.getByRole('button', { name: 'Cancel the meeting' }).click();
  const cancel = eva.getByRole('dialog', { name: 'Cancel this 1:1?' });
  await cancel.getByText('This and all later ones').click();
  await cancel.getByRole('button', { name: 'Yes, cancel it' }).click();
  await expect(cancel).toHaveCount(0);
  for (const gone of [second, third]) {
    await eva.goto(`/calendar?view=day&date=${gone}`);
    await eva.waitForLoadState('networkidle');
    await expect(entry).toHaveCount(0);
  }
  await eva.goto('/one-on-ones');
  await expect(eva.getByRole('link', { name: '1:1 with Ada Admin' })).toHaveCount(1);
});
