import { zodResolver } from '@hookform/resolvers/zod';
import type { Skill } from '@intime/contracts';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { useDialogBusy } from '@/components/ui/modal';
import { Select } from '@/components/ui/select';
import { useMessages } from '@/hooks/use-messages';
import { useUpdateSkill } from '../api/update-skill';
import { useSkillErrors } from '../hooks/use-skill-errors';
import type { CatalogCategory } from '../utils/catalog';
import { skillFormSchema, skillValues, toSkillUpdate, type SkillFormValues } from '../utils/forms';
import { EditActions } from './edit-actions';

/** Name, description and category of a skill; the content of a dialog. */
export function SkillForm({
  skill,
  categoryId,
  categories,
  onCancel,
  onSaved,
  onDelete,
}: {
  skill: Skill;
  categoryId: string;
  categories: readonly CatalogCategory[];
  onCancel: () => void;
  onSaved: (name: string) => void;
  onDelete?: () => void;
}) {
  const { t } = useTranslation('skills');
  const messages = useMessages();
  const errors = useSkillErrors();
  const update = useUpdateSkill();
  useDialogBusy(update.isPending);
  const before = skillValues(skill, categoryId);
  const form = useForm<SkillFormValues>({
    resolver: zodResolver(skillFormSchema),
    defaultValues: before,
  });
  const fe = form.formState.errors;
  return (
    <form
      noValidate
      className="grid gap-4"
      aria-label={t('catalog.editSkillTitle')}
      onSubmit={form.handleSubmit((values) => {
        const body = toSkillUpdate(before, values);
        if (!body) onCancel();
        else
          update.mutate({ id: skill.id, body }, { onSuccess: () => onSaved(values.name.trim()) });
      })}
    >
      <Field label={t('catalog.skillName')} error={messages.validation(fe.name)}>
        {(field) => (
          <Input {...field} maxLength={60} autoComplete="off" {...form.register('name')} />
        )}
      </Field>
      <Field label={t('catalog.description')} error={messages.validation(fe.description)}>
        {(field) => (
          <Input {...field} maxLength={300} autoComplete="off" {...form.register('description')} />
        )}
      </Field>
      <Field label={t('catalog.category')} error={messages.validation(fe.categoryId)}>
        {(field) => (
          <Select {...field} {...form.register('categoryId')}>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </Select>
        )}
      </Field>
      {update.isError && <Alert tone="danger">{errors.apiError(update.error)}</Alert>}
      <EditActions
        pending={update.isPending}
        done={update.isSuccess}
        onCancel={onCancel}
        onDelete={onDelete}
      />
    </form>
  );
}
