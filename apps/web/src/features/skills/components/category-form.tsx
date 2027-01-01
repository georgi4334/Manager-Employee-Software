import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { useDialogBusy } from '@/components/ui/modal';
import { useMessages } from '@/hooks/use-messages';
import { useUpdateCategory } from '../api/update-category';
import { useSkillErrors } from '../hooks/use-skill-errors';
import type { CatalogCategory } from '../utils/catalog';
import { categoryFormSchema, type CategoryFormValues } from '../utils/forms';
import { EditActions } from './edit-actions';

/** The name of a category; the content of a dialog. */
export function CategoryForm({
  category,
  onCancel,
  onSaved,
  onDelete,
}: {
  category: CatalogCategory;
  onCancel: () => void;
  onSaved: (name: string) => void;
  onDelete?: () => void;
}) {
  const { t } = useTranslation('skills');
  const messages = useMessages();
  const errors = useSkillErrors();
  const rename = useUpdateCategory();
  useDialogBusy(rename.isPending);
  const form = useForm<CategoryFormValues>({
    resolver: zodResolver(categoryFormSchema),
    defaultValues: { name: category.name },
  });
  return (
    <form
      noValidate
      className="grid gap-4"
      aria-label={t('catalog.editCategoryTitle')}
      onSubmit={form.handleSubmit((values) => {
        const name = values.name.trim();
        if (name === category.name) onCancel();
        else rename.mutate({ id: category.id, name }, { onSuccess: () => onSaved(name) });
      })}
    >
      <Field
        label={t('catalog.categoryName')}
        error={messages.validation(form.formState.errors.name)}
      >
        {(field) => (
          <Input {...field} maxLength={60} autoComplete="off" {...form.register('name')} />
        )}
      </Field>
      {rename.isError && <Alert tone="danger">{errors.apiError(rename.error)}</Alert>}
      <EditActions
        pending={rename.isPending}
        done={rename.isSuccess}
        onCancel={onCancel}
        onDelete={onDelete}
      />
    </form>
  );
}
