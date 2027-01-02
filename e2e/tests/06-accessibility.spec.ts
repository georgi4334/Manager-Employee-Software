import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { signIn } from '../support/auth';
import { ADMIN_EMAIL } from '../support/constants';
import { inDays } from '../support/days';
import { SIGNED_IN } from '../support/pages';

// WCAG 2.1 A and AA, as far as an automated scan can judge (contrast, names, roles, landmarks, labels).
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

const SIGNED_OUT = [
  '/login',
  '/forgot-password',
  '/reset-password',
  '/accept-invitation?token=invalid',
];

/**
 * Earlier specs erase the employee of the 1:1 spec, so the scan makes sure there is a series of
 * 1:1s with something open from the first one. Returns the id of the second meeting.
 */
async function ensureMeetings(page: Page): Promise<string> {
  const api = '/api/v1';
  const meetings = async () => {
    const range = `from=${inDays(0)}&to=${inDays(60)}`;
    const answer = await page.request.get(`${api}/one-on-ones/calendar?${range}`);
    return ((await answer.json()) as { items: { id: string }[] }).items;
  };
  const existing = await meetings();
  if (existing.length > 1) return existing[1]!.id;
  const created = await page.request.post(`${api}/employees`, {
    data: { firstName: 'Olga', lastName: 'Scan', employmentType: 'full_time' },
  });
  const olga = (await created.json()) as { id: string };
  const me = (await (await page.request.get(`${api}/employees/me`)).json()) as { id: string };
  expect(
    (
      await page.request.put(`${api}/org/employees/${olga.id}/assignment`, {
        data: { managerId: me.id, departmentId: null },
      })
    ).status(),
  ).toBe(204);
  const made = await page.request.post(`${api}/one-on-ones`, {
    data: { employeeId: olga.id, date: inDays(5), time: '09:00', repeatWeeks: 2 },
  });
  expect(made.status()).toBe(201);
  const first = (await made.json()) as { id: string };
  const open = await page.request.post(`${api}/one-on-ones/${first.id}/action-items`, {
    data: { title: 'Send the course list', ownerEmployeeId: olga.id, dueDate: inDays(6) },
  });
  expect(open.ok()).toBe(true);
  return (await meetings())[1]!.id;
}

/** An employee to scan, created once (earlier specs erase the others). Returns the id. */
async function ensureEmployee(page: Page, firstName: string, lastName: string): Promise<string> {
  const api = '/api/v1';
  const found = (await (await page.request.get(`${api}/employees?q=${lastName}`)).json()) as {
    items: { id: string; lastName: string }[];
  };
  const existing = found.items.find((e) => e.lastName === lastName);
  if (existing) return existing.id;
  const created = await page.request.post(`${api}/employees`, {
    data: { firstName, lastName, employmentType: 'full_time' },
  });
  expect(created.status()).toBe(201);
  return ((await created.json()) as { id: string }).id;
}

/** Puts somebody on the project of the tasks spec, so that there is a person to mention in a comment. */
async function ensureStaffed(page: Page, employeeId: string): Promise<void> {
  const { items } = (await (await page.request.get('/api/v1/projects?q=WEB-1')).json()) as {
    items: { id: string; code: string }[];
  };
  const project = items.find((p) => p.code === 'WEB-1');
  const staffed = await page.request.post(`/api/v1/projects/${project?.id}/assignments`, {
    data: { employeeId, allocationPct: 10, fromDate: inDays(0) },
  });
  expect([201, 409]).toContain(staffed.status()); // 409: an earlier scan did it
}

/** Gives somebody a level in TypeScript: the employee who rated themself in the skills spec is erased by now. */
async function ensureLevel(page: Page, employeeId: string): Promise<void> {
  const api = '/api/v1/skills';
  const { categories } = (await (await page.request.get(`${api}/catalog`)).json()) as {
    categories: { skills: { id: string; name: string }[] }[];
  };
  const skill = categories.flatMap((c) => c.skills).find((s) => s.name === 'TypeScript');
  const rated = await page.request.put(`${api}/employees/${employeeId}/ratings/${skill?.id}`, {
    data: { level: 4 },
  });
  expect(rated.ok()).toBe(true);
}

async function scan(page: Page, label: string): Promise<string[]> {
  const result = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  return result.violations.map(
    (v) =>
      `${label} · ${v.id} (${v.impact}): ${v.help} · ${v.nodes
        .slice(0, 3)
        .map((n) => n.target.join(' '))
        .join(' | ')}`,
  );
}

async function settle(page: Page, path: string): Promise<void> {
  await page.goto(path);
  await page.waitForLoadState('networkidle');
}

const variants = [
  { name: 'phone, light', viewport: { width: 375, height: 800 }, colorScheme: 'light' as const },
  { name: 'phone, dark', viewport: { width: 375, height: 800 }, colorScheme: 'dark' as const },
  { name: 'desktop, light', viewport: { width: 1280, height: 800 }, colorScheme: 'light' as const },
  { name: 'desktop, dark', viewport: { width: 1280, height: 800 }, colorScheme: 'dark' as const },
];

for (const variant of variants) {
  test.describe(`accessibility: ${variant.name}`, () => {
    test.use({ viewport: variant.viewport, colorScheme: variant.colorScheme });

    test('signed-out pages have no WCAG A/AA violations', async ({ page }) => {
      const found: string[] = [];
      for (const path of SIGNED_OUT) {
        await settle(page, path);
        found.push(...(await scan(page, path)));
      }
      expect(found).toEqual([]);
    });

    test('signed-in pages have no WCAG A/AA violations', async ({ page }) => {
      test.setTimeout(240_000); // about twenty pages, each loaded and scanned
      await signIn(page, ADMIN_EMAIL);
      const secondMeeting = await ensureMeetings(page);
      const found: string[] = [];
      for (const path of SIGNED_IN) {
        await settle(page, path);
        found.push(...(await scan(page, path)));
      }
      // the profile drawer (sections, theme choice, compact menu switch)
      await settle(page, '/');
      await page.getByRole('button', { name: 'Profile and settings' }).click();
      found.push(...(await scan(page, '/ (profile drawer)')));
      await page.keyboard.press('Escape');
      // the working-time panel of the header: the places to check in with, the last projects
      await page.getByRole('button', { name: /^Working time/ }).click();
      await page
        .getByRole('dialog', { name: 'Working time' })
        .getByRole('button')
        .first()
        .waitFor();
      found.push(...(await scan(page, '/ (working time panel)')));
      await page.keyboard.press('Escape');
      // the dashboard while it is being arranged
      await settle(page, '/');
      await page.getByRole('button', { name: 'Customize' }).click();
      found.push(...(await scan(page, '/ (dashboard edit mode)')));
      await page.getByRole('button', { name: 'Cancel', exact: true }).click();
      // the collapsed side menu (an icon rail) with an entry's tooltip; desktop only
      if (variant.viewport.width >= 768) {
        await page.getByRole('button', { name: 'Collapse menu' }).click();
        await page
          .getByRole('navigation', { name: 'Main navigation' })
          .getByRole('link', { name: 'Leave', exact: true })
          .hover();
        found.push(...(await scan(page, '/ (side menu collapsed)')));
        await page.getByRole('button', { name: 'Expand menu' }).click();
      }
      // the month with its filter menu open
      await settle(page, '/calendar?view=month');
      await page.getByRole('button', { name: /^Filter/ }).click();
      found.push(...(await scan(page, '/calendar (month, filter open)')));
      // forms and panels that only exist after an action
      await settle(page, '/calendar?view=agenda');
      // an event's dialog: details, then the form inside it
      await page.getByRole('button', { name: 'Company picnic' }).first().click();
      await page.getByRole('dialog', { name: 'Company picnic' }).waitFor();
      found.push(...(await scan(page, '/calendar (event dialog)')));
      await page.getByRole('dialog').getByRole('button', { name: 'Edit' }).click();
      found.push(...(await scan(page, '/calendar (event dialog, edit form)')));
      await page.keyboard.press('Escape');
      await page.getByRole('button', { name: 'New event' }).click();
      found.push(...(await scan(page, '/calendar (new event form)')));
      // the repeat and find-a-time parts of the same form
      const eventForm = page.getByRole('form', { name: 'New event' });
      // the calendar and the clock of the date and time fields
      await eventForm.getByRole('button', { name: 'Open calendar' }).first().click();
      found.push(...(await scan(page, '/calendar (date picker open)')));
      await page.keyboard.press('Escape');
      await eventForm.getByRole('button', { name: 'Open clock' }).first().click();
      found.push(...(await scan(page, '/calendar (time picker open)')));
      await page.keyboard.press('Escape');
      for (const extra of ['Repeat', 'Reminder', 'Location', 'Description']) {
        await eventForm.getByRole('button', { name: extra, exact: true }).click();
      }
      await eventForm.getByLabel('Repeats').selectOption('weekly');
      await eventForm.getByLabel('Ends').selectOption('count');
      await eventForm.getByRole('button', { name: 'Find a time' }).click();
      await eventForm.getByRole('button', { name: 'Search' }).click();
      await eventForm.getByRole('list', { name: 'Suggested times' }).waitFor();
      found.push(...(await scan(page, '/calendar (repeat, find a time)')));
      // a 1:1 instead of an event, with the free times of both
      await page
        .getByRole('dialog', { name: 'New event' })
        .getByText('1:1', { exact: true })
        .click();
      const meetingForm = page.getByRole('form', { name: 'Schedule a 1:1' });
      await meetingForm.getByText('Every 2 weeks').click();
      await meetingForm.getByRole('button', { name: 'Find a time' }).click();
      await meetingForm.getByRole('list', { name: 'Suggested times' }).waitFor();
      found.push(...(await scan(page, '/calendar (1:1 with free times)')));
      // connecting another calendar, step by step; the address is ended again
      await settle(page, '/calendar?connect=1');
      const connect = page.getByRole('dialog');
      await connect.getByRole('button', { name: 'iPhone or Mac', exact: true }).click();
      for (const part of await connect.getByRole('switch').all())
        await part.uncheck({ force: true });
      await connect.getByRole('button', { name: 'Create address' }).click();
      await connect.getByText('Pick at least one.').waitFor();
      found.push(...(await scan(page, '/calendar (connect, parts)')));
      await connect.getByText('Events', { exact: true }).click();
      await connect.getByRole('button', { name: 'Create address' }).click();
      await connect.getByLabel('Your private address').waitFor();
      found.push(...(await scan(page, '/calendar (connect, address)')));
      await connect.getByRole('button', { name: 'Done' }).click();
      const end = connect.getByRole('button', { name: 'Disconnect iPhone or Mac' });
      await end.last().waitFor();
      found.push(...(await scan(page, '/calendar (connected calendars)')));
      await end.last().click();
      found.push(...(await scan(page, '/calendar (disconnect question)')));
      await connect.getByRole('button', { name: 'Disconnect', exact: true }).click();
      await connect.getByText('Add a calendar').waitFor();
      await settle(page, '/leave');
      await page.getByRole('button', { name: 'Request leave' }).click();
      await page.getByRole('dialog', { name: 'Request leave' }).waitFor();
      found.push(...(await scan(page, '/leave (request dialog)')));
      await settle(page, '/attendance');
      await page.getByRole('button', { name: 'Add a period' }).click();
      found.push(...(await scan(page, '/attendance (period form)')));
      await settle(page, '/employees');
      await page.locator('main a[href^="/employees/"]').first().click(); // a person, not the nav entry
      await page.waitForLoadState('networkidle');
      found.push(...(await scan(page, 'employee detail')));
      // the administrator's own record always has a visible profile and a working-hours editor
      await settle(page, '/employees');
      await page
        .locator('main a[href^="/employees/"]')
        .filter({ hasText: 'Ada Admin' })
        .first()
        .click();
      for (const tab of ['Personal', 'Data and privacy', 'Work']) {
        await page.getByRole('tab', { name: tab }).click();
        found.push(...(await scan(page, `employee detail (${tab})`)));
      }
      await page.getByRole('button', { name: 'Change working hours' }).click();
      found.push(...(await scan(page, 'employee detail (working hours form open)')));
      // somebody else's pay: the card with its editor (nobody edits their own)
      const pia = await ensureEmployee(page, 'Pia', 'Pay');
      await settle(page, `/employees/${pia}?tab=pay`);
      await page.getByRole('button', { name: 'Add or change pay' }).click();
      found.push(...(await scan(page, 'employee detail (compensation form open)')));
      await settle(page, '/projects');
      await page.getByRole('button', { name: 'New project' }).click();
      found.push(...(await scan(page, '/projects (new project form)')));
      await settle(page, '/projects');
      await page.locator('main a[href^="/projects/"]').first().click();
      await page.waitForLoadState('networkidle');
      await page.getByRole('button', { name: 'Add person' }).click();
      await page.getByRole('button', { name: 'Add milestone' }).click();
      found.push(...(await scan(page, 'project detail (forms open)')));
      await settle(page, '/tasks');
      await page.getByRole('button', { name: 'New task' }).click();
      found.push(...(await scan(page, '/tasks (new task form)')));
      await page.getByRole('button', { name: 'Cancel', exact: true }).click();
      await page.getByRole('button', { name: 'Edit' }).first().click();
      found.push(...(await scan(page, '/tasks (edit form)')));
      // an open task with its talk, and the people offered after an @
      await ensureStaffed(page, pia);
      await settle(page, '/tasks');
      await page
        .getByRole('main')
        .getByRole('link', { name: 'Design the login', exact: true })
        .click();
      const openTask = page.getByRole('dialog', { name: 'Design the login' });
      await openTask
        .getByRole('button', { name: /^Delete the comment/ })
        .first()
        .click();
      await openTask.getByLabel('Write a comment').fill('@');
      await openTask.getByRole('listbox').waitFor();
      found.push(...(await scan(page, '/tasks (open task, people to mention)')));
      await settle(page, '/time');
      await page.getByRole('button', { name: 'Add time' }).click();
      found.push(...(await scan(page, '/time (add time form)')));
      await page.getByRole('button', { name: 'Compare with attendance' }).click();
      found.push(...(await scan(page, '/time (comparison open)')));
      await settle(page, '/capacity');
      await page.getByText('Days and projects').first().click();
      found.push(...(await scan(page, '/capacity (days and projects open)')));
      await settle(page, '/goals');
      await page.getByRole('button', { name: 'New goal' }).click();
      found.push(...(await scan(page, '/goals (new goal form)')));
      await settle(page, '/goals');
      await page.locator('main a[href^="/goals/"]').first().click();
      await page.waitForLoadState('networkidle');
      await page.getByRole('button', { name: 'Add a key result' }).click();
      found.push(...(await scan(page, 'goal detail (key result form open)')));
      await settle(page, '/one-on-ones');
      await page.getByRole('button', { name: 'Schedule a 1:1' }).click();
      found.push(...(await scan(page, '/one-on-ones (schedule form)')));
      // the second one of a series, with what is open from the first
      await settle(page, `/one-on-ones/${secondMeeting}`);
      await page.getByRole('list', { name: 'Open from last time' }).waitFor();
      found.push(...(await scan(page, '1:1 detail')));
      await page.getByRole('button', { name: 'Change the time' }).click();
      found.push(...(await scan(page, '1:1 detail (time dialog)')));
      await page.keyboard.press('Escape');
      await page.getByRole('button', { name: 'Cancel the meeting' }).click();
      await page.getByRole('dialog', { name: 'Cancel this 1:1?' }).waitFor();
      found.push(...(await scan(page, '1:1 detail (cancel dialog)')));
      await settle(page, '/feedback');
      await page.getByRole('button', { name: 'Give feedback' }).click();
      found.push(...(await scan(page, '/feedback (give form)')));
      await settle(page, '/skills');
      await page.getByRole('button', { name: 'Add TypeScript' }).click();
      found.push(...(await scan(page, '/skills (level to choose)')));
      await page.getByRole('button', { name: 'What the levels mean' }).click();
      found.push(...(await scan(page, '/skills (what the levels mean)')));
      await ensureLevel(page, pia);
      await settle(page, '/skills?tab=people');
      const skillSearch = page.getByRole('combobox', { name: 'Search a name or a skill' });
      await skillSearch.fill('typescr');
      const typescript = page.getByRole('option', { name: /TypeScript/ });
      await expect(typescript).toBeVisible();
      found.push(...(await scan(page, '/skills (people, suggestions open)')));
      await typescript.click();
      await page.getByRole('button', { name: 'Level: Any level' }).click();
      found.push(...(await scan(page, '/skills (people, level menu open)')));
      await page.keyboard.press('Escape');
      await page.getByRole('button', { name: 'Pia Pay' }).click();
      await expect(page.getByRole('radiogroup', { name: 'Level of TypeScript' })).toBeVisible();
      found.push(...(await scan(page, '/skills (people, dialog open)')));
      await settle(page, '/skills?tab=catalog');
      await page.getByRole('button', { name: 'Archived (1)' }).click();
      found.push(...(await scan(page, '/skills (catalog, archived open)')));
      await page.getByRole('button', { name: 'Edit Pascal' }).click();
      found.push(...(await scan(page, '/skills (catalog, edit dialog)')));
      await page.keyboard.press('Escape');
      await page.getByRole('button', { name: 'Add to Languages' }).click();
      await page.getByRole('dialog').getByLabel('Skills', { exact: true }).fill('Rust,typescript,');
      found.push(...(await scan(page, '/skills (catalog, add dialog)')));
      await settle(page, '/reviews');
      await page.locator('main a[href^="/reviews/"]').first().click();
      await page.waitForLoadState('networkidle');
      found.push(...(await scan(page, '/reviews/:id (own review, editor open)')));
      await settle(page, '/leave?tab=settings');
      await page.getByRole('button', { name: 'Edit Annual leave' }).click();
      found.push(...(await scan(page, '/leave settings (leave type dialog)')));
      await page.keyboard.press('Escape');
      await page.getByRole('button', { name: 'Add company day' }).click();
      found.push(...(await scan(page, '/leave settings (company day dialog)')));
      await settle(page, '/leave?tab=approvals');
      await page
        .getByRole('button', { name: /^Check impact/ })
        .first()
        .click();
      found.push(...(await scan(page, '/leave approvals (impact open)')));
      expect(found).toEqual([]);
    });
  });
}
