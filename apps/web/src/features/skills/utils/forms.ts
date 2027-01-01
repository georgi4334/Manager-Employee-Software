import {
  MAX_SKILL_DESCRIPTION,
  MAX_SKILL_NAME,
  type Skill,
  type UpdateSkillRequest,
} from '@intime/contracts';
import { z } from 'zod';

/** Messages are keys of `errors:validation`; rules mirror @intime/contracts (see forms.test.ts). */
const name = z
  .string()
  .trim()
  .min(1, { error: 'required' })
  .max(MAX_SKILL_NAME, { error: 'tooLong' });

export const categoryFormSchema = z.object({ name });
export type CategoryFormValues = z.input<typeof categoryFormSchema>;

export const skillFormSchema = z.object({
  categoryId: z.string().min(1, { error: 'required' }),
  name,
  description: z.string().trim().max(MAX_SKILL_DESCRIPTION, { error: 'tooLong' }),
});
export type SkillFormValues = z.input<typeof skillFormSchema>;
export const skillValues = (skill: Skill, categoryId: string): SkillFormValues => ({
  categoryId,
  name: skill.name,
  description: skill.description ?? '',
});
/** Only what changed; null when nothing did. An emptied description is removed. */
export function toSkillUpdate(
  before: SkillFormValues,
  after: SkillFormValues,
): UpdateSkillRequest | null {
  const body: UpdateSkillRequest = {};
  const name = after.name.trim();
  const description = after.description.trim();
  if (after.categoryId !== before.categoryId) body.categoryId = after.categoryId;
  if (name !== before.name) body.name = name;
  if (description !== before.description) body.description = description || null;
  return Object.keys(body).length > 0 ? body : null;
}

/** Stands for a category that does not exist yet. */
export const NEW_CATEGORY = 'new';

/** What is added: skills to a category, a new category, or both. */
export const addFormSchema = z
  .object({ categoryId: z.string(), newCategory: z.string(), names: z.array(name) })
  .superRefine(({ categoryId, newCategory, names }, ctx) => {
    const issue = (path: string, message: string) =>
      ctx.addIssue({ code: 'custom', path: [path], message });
    if (!categoryId) issue('categoryId', 'required');
    if (categoryId === NEW_CATEGORY) {
      const result = name.safeParse(newCategory);
      if (!result.success) issue('newCategory', result.error.issues[0]!.message);
    } else if (names.length === 0) {
      issue('names', 'required');
    }
  });
export type AddFormValues = z.input<typeof addFormSchema>;
