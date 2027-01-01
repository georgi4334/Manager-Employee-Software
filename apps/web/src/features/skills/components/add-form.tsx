import { zodResolver } from '@hookform/resolvers/zod';
import type { SkillCatalog } from '@intime/contracts';
import { Plus } from 'lucide-react';
import { useRef, type FormEvent } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { useDialogBusy } from '@/components/ui/modal';
import { QuickPick } from '@/components/ui/quick-pick';
import { useMessages } from '@/hooks/use-messages';
import { useAddToCatalog } from '../hooks/use-add-to-catalog';
import { useSkillErrors } from '../hooks/use-skill-errors';
import { useSkillNames } from '../hooks/use-skill-names';
import { addFormSchema, NEW_CATEGORY, type AddFormValues } from '../utils/forms';
import { SkillNamesField } from './skill-names-field';

/**
 * The one way to add to the catalog (the content of a dialog): pick a category or name a new one, then type skills.
 * A new category may stay empty.
 */
export function AddForm({
  catalog,
  categoryId,
  onCancel,
  onAdded,
}: {
  catalog: SkillCatalog;
  /** Picked from the start: the dialog was opened from this category. */
  categoryId?: string;
  onCancel: () => void;
  onAdded: (result: { category: string; count: number }) => void;
}) {
  const { t } = useTranslation('skills');
  const messages = useMessages();
  const errors = useSkillErrors();
  const add = useAddToCatalog();
  useDialogBusy(add.isPending);
  const { categories } = catalog;
  const form = useForm<AddFormValues>({
    resolver: zodResolver(addFormSchema),
    defaultValues: {
      categoryId: categoryId ?? (categories.length === 0 ? NEW_CATEGORY : ''),
      newCategory: '',
      names: [],
    },
  });
  const [picked, names] = useWatch({ control: form.control, name: ['categoryId', 'names'] });
  const { errors: fe, isSubmitted } = form.formState;
  const input = useRef<HTMLInputElement>(null);
  const set = <K extends 'categoryId' | 'names'>(field: K, value: AddFormValues[K]) =>
    form.setValue(field, value as never, { shouldValidate: isSubmitted });
  const box = useSkillNames(catalog, names, (next) => set('names', next));
  const isNew = picked === NEW_CATEGORY;
  const categoryError = messages.validation(fe.categoryId);
  const failed = add.data?.failed;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    // The last skill may still be in the box; what cannot be added is shown before anything is sent.
    if (!box.take()) return;
    void form.handleSubmit(
      (values) =>
        add.mutate(values, {
          onSuccess: (result) => {
            if (!result.failed) {
              const category = isNew
                ? values.newCategory.trim()
                : (categories.find(({ id }) => id === result.categoryId)?.name ?? '');
              onAdded({ category, count: result.added.length });
              return;
            }
            // What was saved leaves the form, so sending again adds only the rest.
            set('categoryId', result.categoryId);
            set(
              'names',
              values.names.filter((name) => !result.added.includes(name)),
            );
          },
        }),
      (invalid) => {
        if (!invalid.categoryId && !invalid.newCategory) input.current?.focus();
      },
    )();
  };

  return (
    <form noValidate className="space-y-5" aria-label={t('catalog.add')} onSubmit={submit}>
      <fieldset
        className="space-y-2"
        aria-describedby={categoryError ? 'add-category-error' : undefined}
      >
        <legend className="text-sm font-medium">{t('catalog.category')}</legend>
        <div className="flex flex-wrap gap-2">
          {categories.map((category) => (
            <QuickPick
              key={category.id}
              picked={picked === category.id}
              onClick={() => {
                set('categoryId', category.id);
                input.current?.focus();
              }}
            >
              <span className="[overflow-wrap:anywhere]">{category.name}</span>
            </QuickPick>
          ))}
          <QuickPick picked={isNew} onClick={() => set('categoryId', NEW_CATEGORY)}>
            <span className="flex items-center gap-1.5">
              <Plus className="size-4 shrink-0" aria-hidden="true" />
              {t('catalog.newCategory')}
            </span>
          </QuickPick>
        </div>
        {categoryError && (
          <p id="add-category-error" role="alert" className="text-sm text-danger">
            {categoryError}
          </p>
        )}
      </fieldset>
      {isNew && (
        <Field label={t('catalog.categoryName')} error={messages.validation(fe.newCategory)}>
          {(field) => (
            <Input
              {...field}
              maxLength={60}
              autoComplete="off"
              data-autofocus=""
              // It opens with a tap on "New category" and is the next thing to fill in.
              autoFocus
              {...form.register('newCategory')}
            />
          )}
        </Field>
      )}
      <SkillNamesField
        names={names}
        box={box}
        input={input}
        error={messages.validation(fe.names as never)}
        autoFocus={!isNew && picked !== ''}
        onRemove={(name) =>
          set(
            'names',
            names.filter((other) => other !== name),
          )
        }
      />
      {add.isError && <Alert tone="danger">{errors.apiError(add.error)}</Alert>}
      {failed && (
        <Alert tone="danger">
          {t('catalog.notAdded', { name: failed.name, reason: errors.apiError(failed.error) })}
        </Alert>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" disabled={add.isPending} onClick={onCancel}>
          {t('catalog.cancel')}
        </Button>
        {/* still on screen while the dialog closes: it must not send twice */}
        <Button type="submit" disabled={add.isPending || (add.isSuccess && !failed)}>
          {box.count > 0
            ? t('catalog.addCount', { count: box.count })
            : t(isNew ? 'catalog.addCategory' : 'catalog.addSkills')}
        </Button>
      </div>
    </form>
  );
}
