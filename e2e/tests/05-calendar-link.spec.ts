import { expect, test } from '@playwright/test';
import { signIn } from '../support/auth';
import { EMPLOYEE_EMAIL } from '../support/constants';
import { inDays } from '../support/days';

// Calendar link (docs/adr/0054-calendar-link.md): on a phone, with somebody else's server reading the address.
test('an employee connects a calendar, it is read without signing in, and disconnecting ends it', async ({
  page,
  browser,
}) => {
  await signIn(page, EMPLOYEE_EMAIL);
  const event = await page.request.post('/api/v1/calendar/events', {
    data: {
      scope: 'personal',
      title: 'Dentist, Dr. Weiß; Зъболекар',
      description: 'Nobody else needs to know',
      allDay: false,
      startDate: inDays(8),
      endDate: inDays(8),
      startTime: '09:00',
      endTime: '10:00',
    },
  });
  expect(event.status()).toBe(201);

  await page.goto('/calendar');
  await page.getByRole('button', { name: 'Connect your calendar' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Google Calendar' }).click();
  const parts = page.getByRole('dialog', { name: 'Connect Google Calendar' });
  await expect(parts.getByText('Titles, times and places are copied to Google.')).toBeVisible();
  await parts.getByText('Company days off').click();
  await expect(parts.getByRole('switch', { name: 'Company days off' })).not.toBeChecked();
  await parts.getByRole('button', { name: 'Create address' }).click();
  const address = await page.getByLabel('Your private address').inputValue();
  expect(address).toMatch(/\/api\/v1\/calendar\/feed\/[\w-]{43}\.ics$/);

  // Google has no cookies of ours.
  const google = (await browser.newContext()).request;
  const read = await google.get(address);
  expect(read.status()).toBe(200);
  expect(read.headers()['content-type']).toBe('text/calendar; charset=utf-8');
  const file = (await read.text()).replace(/\r\n /g, '');
  expect(file).toContain('SUMMARY:Dentist\\, Dr. Weiß\\; Зъболекар\r\n');
  expect(file).not.toContain('Nobody else needs to know');

  // It was shown this one time; now the list says that it was read.
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Connect your calendar' }).click();
  const list = page.getByRole('dialog', { name: 'Your calendar elsewhere' });
  await expect(list.getByText(/^Read today/)).toBeVisible();
  await expect(page.getByLabel('Your private address')).toHaveCount(0);

  // Nobody connects one unnoticed: the notification leads to the list.
  await expect(async () => {
    await page.goto('/notifications');
    await page
      .getByRole('main')
      .getByRole('button', { name: 'A calendar was connected' })
      .first()
      .click({ timeout: 2_000 });
  }).toPass();
  await list.getByRole('button', { name: 'Disconnect Google Calendar' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Disconnect', exact: true }).click();
  await expect(list.getByText('Add a calendar')).toBeVisible();
  await expect(list.getByRole('listitem')).toHaveCount(0);
  expect((await google.get(address)).status()).toBe(404);

  // The specs after this one count Eva's events.
  const { id } = await event.json();
  expect((await page.request.delete(`/api/v1/calendar/events/${id}`)).status()).toBe(204);
});
