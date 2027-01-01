import { useMutation } from '@tanstack/react-query';
import { createCategory } from '../api/create-category';
import { createSkill } from '../api/create-skill';
import { useRefresh } from '../api/use-refresh';
import { sameName } from '../utils/catalog';
import { NEW_CATEGORY, type AddFormValues } from '../utils/forms';

interface AddResult {
  /** Where the skills went; of a new category the id it got. */
  categoryId: string;
  added: string[];
  /** The first skill the server refused; it and the ones after it were not added. */
  failed: { name: string; error: unknown } | null;
}

async function addToCatalog(values: AddFormValues): Promise<AddResult> {
  let { categoryId } = values;
  if (categoryId === NEW_CATEGORY) {
    const name = values.newCategory.trim();
    const { categories } = await createCategory({ name });
    categoryId = categories.find((category) => sameName(category.name, name))?.id ?? '';
  }
  const added: string[] = [];
  for (const name of values.names) {
    try {
      await createSkill({ categoryId, name });
    } catch (error) {
      return { categoryId, added, failed: { name, error } };
    }
    added.push(name);
  }
  return { categoryId, added, failed: null };
}

/** A new category, skills, or both: one request after the other, then the catalog is read once. */
export function useAddToCatalog() {
  const refresh = useRefresh();
  return useMutation({ mutationFn: addToCatalog, onSettled: refresh });
}
