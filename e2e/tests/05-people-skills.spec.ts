import { expect, test } from '@playwright/test';
import { signIn } from '../support/auth';
import { ADMIN_EMAIL, EMPLOYEE_EMAIL } from '../support/constants';

test('an administrator builds the skill catalog', async ({ page }) => {
  await signIn(page, ADMIN_EMAIL);
  await page.goto('/skills?tab=catalog');
  const category = page.getByRole('form', { name: 'New category' });
  await category.getByLabel('Category name').fill('Languages');
  await category.getByRole('button', { name: 'Add category' }).click();
  await expect(page.getByRole('heading', { name: 'Languages' })).toBeVisible();

  const skill = page.getByRole('form', { name: 'New skill' });
  await skill.getByLabel('Category').selectOption({ label: 'Languages' });
  await skill.getByLabel('Skill name').fill('TypeScript');
  await skill.getByLabel('Description (optional)').fill('Typed JavaScript');
  await skill.getByRole('button', { name: 'Add skill' }).click();
  await expect(page.getByRole('list', { name: 'Languages' })).toContainText('TypeScript');

  // a duplicate name, in another case, is refused with a clear message
  await skill.getByLabel('Skill name').fill('typescript');
  await skill.getByRole('button', { name: 'Add skill' }).click();
  await expect(page.getByText('This name is already in use.')).toBeVisible();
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
