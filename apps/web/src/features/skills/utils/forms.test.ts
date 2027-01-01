import {
  createSkillCategoryRequestSchema,
  createSkillRequestSchema,
  updateSkillRequestSchema,
  type Skill,
} from '@intime/contracts';
import { describe, expect, it } from 'vitest';
import {
  addFormSchema,
  categoryFormSchema,
  NEW_CATEGORY,
  skillFormSchema,
  skillValues,
  toSkillUpdate,
} from './forms';

const ID = '0192f5a0-0000-7000-8000-00000000000a';
const OTHER = '0192f5a0-0000-7000-8000-00000000000b';
const issues = (r: {
  success: boolean;
  error?: { issues: { message: string; path: PropertyKey[] }[] };
}) => (r.success ? [] : (r.error?.issues.map((i) => `${i.path.join('.')}:${i.message}`) ?? []));

describe('category form', () => {
  it('accepts a name and has the limits of the API', () => {
    expect(categoryFormSchema.safeParse({ name: ' Languages ' }).success).toBe(true);
    expect(categoryFormSchema.safeParse({ name: 'x'.repeat(60) }).success).toBe(true);
    expect(createSkillCategoryRequestSchema.safeParse({ name: 'x'.repeat(61) }).success).toBe(
      false,
    );
    expect(issues(categoryFormSchema.safeParse({ name: 'x'.repeat(61) }))).toEqual([
      'name:tooLong',
    ]);
    expect(issues(categoryFormSchema.safeParse({ name: '  ' }))).toEqual(['name:required']);
  });
});

describe('skill form', () => {
  const skill: Skill = {
    id: ID,
    name: 'React',
    description: 'UI library',
    archived: false,
    canDelete: false,
  };
  const base = skillValues(skill, ID);

  it('sends only what changed, as the API accepts it', () => {
    expect(toSkillUpdate(base, { ...base, name: ' React ' })).toBeNull();
    const all = toSkillUpdate(base, { categoryId: OTHER, name: ' Vue ', description: ' Views ' })!;
    expect(all).toEqual({ categoryId: OTHER, name: 'Vue', description: 'Views' });
    expect(updateSkillRequestSchema.safeParse(all).success).toBe(true);
    expect(toSkillUpdate(base, { ...base, name: 'react' })).toEqual({ name: 'react' });
  });

  it('removes an emptied description, and leaves a missing one alone', () => {
    const body = toSkillUpdate(base, { ...base, description: ' ' })!;
    expect(body).toEqual({ description: null });
    expect(updateSkillRequestSchema.safeParse(body).success).toBe(true);
    const none = skillValues({ ...skill, description: null }, ID);
    expect(toSkillUpdate(none, none)).toBeNull();
  });

  it.each([
    ['no category', { categoryId: '' }, ['categoryId:required']],
    ['no name', { name: ' ' }, ['name:required']],
    ['a long name', { name: 'x'.repeat(61) }, ['name:tooLong']],
    ['a long description', { description: 'x'.repeat(301) }, ['description:tooLong']],
  ])('refuses %s, as the API does', (_label, change, expected) => {
    expect(issues(skillFormSchema.safeParse({ ...base, ...change }))).toEqual(expected);
  });

  it('accepts the limits', () => {
    const limits = { ...base, name: 'x'.repeat(60), description: 'x'.repeat(300) };
    expect(skillFormSchema.safeParse(limits).success).toBe(true);
    expect(updateSkillRequestSchema.safeParse(toSkillUpdate(base, limits)).success).toBe(true);
  });
});

describe('adding', () => {
  const values = { categoryId: ID, newCategory: '', names: ['React'] };

  it('takes skills for a category, a new category, or both', () => {
    for (const ok of [
      values,
      { categoryId: NEW_CATEGORY, newCategory: 'Tools', names: [] },
      { categoryId: NEW_CATEGORY, newCategory: 'x'.repeat(60), names: ['React', 'Vue'] },
    ]) {
      expect(issues(addFormSchema.safeParse(ok))).toEqual([]);
    }
    expect(createSkillRequestSchema.safeParse({ categoryId: ID, name: 'React' }).success).toBe(
      true,
    );
  });

  it.each([
    ['no category', { categoryId: '' }, ['categoryId:required']],
    ['neither', { categoryId: '', names: [] }, ['categoryId:required', 'names:required']],
    ['no skill', { names: [] }, ['names:required']],
    ['a new category without a name', { categoryId: NEW_CATEGORY }, ['newCategory:required']],
    [
      'a new category with a long name',
      { categoryId: NEW_CATEGORY, newCategory: 'x'.repeat(61) },
      ['newCategory:tooLong'],
    ],
    ['a long skill', { names: ['x'.repeat(61)] }, ['names.0:tooLong']],
  ])('refuses %s', (_label, change, expected) => {
    expect(issues(addFormSchema.safeParse({ ...values, ...change }))).toEqual(expected);
  });
});
