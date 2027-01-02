import { expect, test } from '@playwright/test';
import { signIn } from '../support/auth';
import { ADMIN_EMAIL, EMPLOYEE_EMAIL } from '../support/constants';

test('an administrator gives a task to a staffed employee', async ({ page }) => {
  await signIn(page, ADMIN_EMAIL);
  await page.goto('/tasks');
  await page.getByRole('button', { name: 'New task' }).click();
  const form = page.getByRole('form', { name: 'New task' });

  await form.getByRole('button', { name: 'Create task' }).click();
  await expect(form.getByText('This field is required.').first()).toBeVisible();

  await form.getByLabel('Project').selectOption({ label: 'WEB-1 · Website relaunch' });
  await form.getByLabel('Title').fill('Design the login');
  // only people on the project can be chosen: Eva is staffed there, the administrator is not
  const assignee = form.getByLabel('Assigned to');
  await expect(assignee.getByRole('option', { name: 'Eva Employee' })).toBeAttached();
  await expect(assignee.getByRole('option', { name: /Admin/ })).toHaveCount(0);
  await assignee.selectOption({ label: 'Eva Employee' });
  await form.getByRole('button', { name: 'Estimate' }).click();
  await form.getByLabel('Estimate (hours)').fill('3.5');
  await form.getByRole('button', { name: 'Create task' }).click();

  const list = page.getByRole('list', { name: 'Tasks', exact: true });
  await expect(list.getByText('Design the login')).toBeVisible();
  await expect(list.getByText('WEB-1-1')).toBeVisible();
  await expect(list.getByText('Eva Employee')).toBeVisible();

  await page.goto('/projects');
  await page.getByText('Website relaunch').click();
  await expect(page.getByText('1 open task')).toBeVisible();
});

test('the employee sees her task, is told, moves it and cannot change more', async ({ page }) => {
  await signIn(page, EMPLOYEE_EMAIL);
  await page.goto('/tasks');
  await expect(page.getByRole('button', { name: 'New task' })).toHaveCount(0);
  await page.getByRole('checkbox', { name: 'Assigned to me' }).check();
  const list = page.getByRole('list', { name: 'Tasks', exact: true });
  await expect(list.getByText('Design the login')).toBeVisible();
  await expect(list.getByRole('button', { name: 'Edit' })).toHaveCount(0);
  await expect(list.getByRole('button', { name: 'Delete' })).toHaveCount(0);

  await list.getByLabel('Status of WEB-1-1').selectOption({ label: 'In progress' });
  await expect(list.getByLabel('Status of WEB-1-1')).toHaveValue('in_progress');

  await page.goto('/notifications');
  await expect(
    page
      .getByRole('main')
      .getByRole('button', { name: /New task for you.*WEB-1-1/ })
      .first(),
  ).toBeVisible();
});

test('the administrator sees the move on the board', async ({ page }) => {
  await signIn(page, ADMIN_EMAIL);
  await page.goto('/tasks?view=board');
  const column = page.getByRole('region', { name: /In progress/ });
  await expect(column.getByText('Design the login')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'To do (0)' })).toBeVisible();
});

// docs/adr/0053-comments-on-tasks.md
test('the administrator asks about the task and mentions the employee', async ({ page }) => {
  await signIn(page, ADMIN_EMAIL);
  await page.goto('/tasks');
  const list = page.getByRole('list', { name: 'Tasks', exact: true });
  await list.getByRole('link', { name: 'Design the login' }).click();
  const dialog = page.getByRole('dialog', { name: 'Design the login' });
  // the move of the employee is part of the talk
  await expect(dialog.getByText('Eva Employee moved it to “In progress”')).toBeVisible();

  const box = dialog.getByLabel('Write a comment');
  await box.pressSequentially('Which browser? @ev');
  await dialog.getByRole('option', { name: 'Eva Employee' }).click();
  await expect(box).toHaveValue('Which browser? @Eva Employee ');
  await box.pressSequentially('see https://docs.acme.eu/login');
  await dialog.getByRole('button', { name: 'Send' }).click();
  await expect(dialog.getByText('@Eva Employee', { exact: true })).toBeVisible();
  await expect(dialog.getByRole('link', { name: 'https://docs.acme.eu/login' })).toHaveAttribute(
    'rel',
    /noopener/,
  );
  await expect(box).toHaveValue('');

  // Back closes the task, and its card says that there is a comment
  await page.goBack();
  await expect(dialog).toHaveCount(0);
  await expect(list.getByText('1 comment')).toBeAttached();
});

test('the employee opens the mention, answers, and corrects her answer', async ({ page }) => {
  await signIn(page, EMPLOYEE_EMAIL);
  await page.goto('/notifications');
  await page
    .getByRole('main')
    .getByRole('button', { name: /You were mentioned.*WEB-1-1/ })
    .click();
  const dialog = page.getByRole('dialog', { name: 'Design the login' });
  await expect(dialog.getByText('Which browser?')).toBeVisible();
  // she may read the whole talk, not change the task or what somebody else wrote
  await expect(dialog.getByRole('button', { name: /^(Edit|Delete)/ })).toHaveCount(0);

  await dialog.getByLabel('Write a comment').fill('Safari on an iPhone');
  await dialog.getByLabel('Write a comment').press('Control+Enter');
  await expect(dialog.getByRole('heading', { name: 'Comments (2)' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Edit your comment' }).click();
  await dialog.getByLabel('Edit your comment').fill('Safari 20 on an iPhone');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(dialog.getByText('Safari 20 on an iPhone')).toBeVisible();
  await expect(dialog.getByText(/edited/)).toBeVisible();
});

test.describe('with a mouse on a wide screen', () => {
  test.use({ isMobile: false, hasTouch: false, viewport: { width: 1280, height: 900 } });

  test('the administrator drags a card to another column; the status select still works', async ({
    page,
  }) => {
    await signIn(page, ADMIN_EMAIL);
    await page.goto('/tasks?view=board');
    const card = page.getByRole('listitem').filter({ hasText: 'Design the login' });
    const review = page.getByRole('region', { name: /In review/ });
    // by its title: in the middle of the card is the status list, which opens instead
    await card.getByText('Design the login').dragTo(review);
    await expect(review.getByText('Design the login')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'In review (1)' })).toBeVisible();
    await expect(page.getByRole('status').filter({ hasText: 'moved to In review' })).toBeAttached();

    // after a reload the server has it, and the select moves it back
    await page.reload();
    await expect(review.getByText('Design the login')).toBeVisible();
    await card.getByRole('combobox').selectOption('in_progress');
    await expect(
      page.getByRole('region', { name: /In progress/ }).getByText('Design the login'),
    ).toBeVisible();
  });
});
