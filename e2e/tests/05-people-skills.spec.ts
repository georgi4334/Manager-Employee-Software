import { expect, test } from '@playwright/test';
import { signIn } from '../support/auth';
import { ADMIN_EMAIL, EMPLOYEE_EMAIL } from '../support/constants';

test('an administrator builds the skill catalog', async ({ page }) => {
  await signIn(page, ADMIN_EMAIL);
  await page.goto('/skills?tab=catalog');
  const dialog = page.getByRole('dialog');
  // one dialog for both: a new category together with its first skills
  await page.getByRole('main').getByRole('button', { name: 'Add to catalog' }).click();
  await dialog.getByRole('button', { name: 'New category' }).click();
  await dialog.getByLabel('Category name').fill('Languages');
  await dialog.getByLabel('Skills', { exact: true }).fill('TypeScript');
  await page.keyboard.press('Enter');
  await dialog.getByLabel('Skills', { exact: true }).fill('Pascal');
  await dialog.getByRole('button', { name: 'Add 2 skills' }).click();
  await expect(page.getByText('2 skills added to Languages')).toBeVisible();
  const list = page.getByRole('list', { name: 'Languages', exact: true });
  await expect(list).toContainText('TypeScript');

  await list.getByRole('button', { name: 'Edit TypeScript' }).click();
  await dialog.getByLabel('Description (optional)').fill('Typed JavaScript');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(list).toContainText('Typed JavaScript');

  // a name the catalog has, in another case, is left out with a clear message
  await page.getByRole('button', { name: 'Add to Languages' }).click();
  await dialog.getByLabel('Skills', { exact: true }).fill('typescript');
  await page.keyboard.press('Enter');
  await expect(dialog.getByText('Already in the catalog: TypeScript')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();

  // archived with one tap, and brought back
  await list.getByRole('button', { name: 'Archive Pascal' }).click();
  await expect(list).not.toContainText('Pascal');
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(list).toContainText('Pascal');
  await list.getByRole('button', { name: 'Archive Pascal' }).click();
  await expect(page.getByRole('button', { name: 'Archived (1)' })).toBeVisible();
});

test('an employee rates themself and the administrator finds them by skill', async ({
  page,
  browser,
}) => {
  const eva = await (await browser.newContext({ viewport: { width: 375, height: 800 } })).newPage();
  await signIn(eva, EMPLOYEE_EMAIL);
  await eva.goto('/skills');
  await expect(eva.getByRole('button', { name: 'Catalog' })).toHaveCount(0);
  await eva.getByRole('button', { name: 'Add TypeScript' }).click();
  const level = eva.getByRole('radiogroup', { name: 'Level of TypeScript' });
  // the radio is visually hidden; its part of the bar is what a person taps
  await level.locator('label').nth(3).click();
  await expect(eva.getByText('Saved: TypeScript, Advanced')).toBeAttached();
  await expect(level.getByRole('radio', { name: 'Advanced' })).toBeChecked();
  await expect(eva.getByRole('heading', { name: 'You have 1 skill' })).toBeVisible();

  // she sees only herself in the people list
  await eva.getByRole('button', { name: 'People', exact: true }).click();
  await expect(eva.getByText('1 person')).toBeVisible();

  await signIn(page, ADMIN_EMAIL);
  await page.goto('/skills?tab=people');
  // one box for names and skills: the picked skill becomes a filter with its own level
  await page.getByRole('combobox', { name: 'Search a name or a skill' }).fill('typescr');
  await page.getByRole('option', { name: /TypeScript/ }).click();
  await page.getByRole('button', { name: 'Level: Any level' }).click();
  await page.getByRole('menuitemradio', { name: 'From Proficient' }).click();
  const list = page.getByRole('list', { name: 'People' });
  const card = list.getByRole('list', { name: 'Skills of Eva Employee' });
  await expect(card).toContainText('TypeScript');
  await expect(card).toContainText('Advanced');
  await list.getByRole('button', { name: 'Eva Employee' }).click();
  const dialog = page.getByRole('dialog', { name: 'Eva Employee' });
  await expect(dialog.getByRole('radio', { name: 'Advanced' })).toBeChecked();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await page.getByRole('button', { name: 'Level: From Proficient' }).click();
  await page.getByRole('menuitemradio', { name: 'Expert' }).click();
  await expect(page.getByText('Nobody matches.')).toBeVisible();
});
