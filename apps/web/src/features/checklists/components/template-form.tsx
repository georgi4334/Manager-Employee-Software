import { zodResolver } from '@hookform/resolvers/zod';
import { CHECKLIST_KINDS, CHECKLIST_LIMITS, type ChecklistTemplate } from '@intime/contracts';
import { Check, Plus } from 'lucide-react';
import { useRef, useState, type FormEvent } from 'react';
import { useFieldArray, useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { useDialogBusy } from '@/components/ui/modal';
import { QuickPick } from '@/components/ui/quick-pick';
import { Segment, Segments } from '@/components/ui/segments';
import { SwitchField } from '@/components/ui/switch-field';
import { useSaveTemplate } from '../api/save-template';
import { useChecklistErrors } from '../hooks/use-checklist-errors';
import {
  emptyStep,
  newTemplateFormSchema,
  templateFormSchema,
  templateValues,
  toTemplateRequest,
  type TemplateFormValues,
} from '../utils/forms';
import { SUGGESTED_STEPS } from '../utils/suggested-steps';
import { TemplateStep } from './template-step';
import { KIND_ICON } from './ui';

type Suggestion = (typeof SUGGESTED_STEPS)[keyof typeof SUGGESTED_STEPS][number];

/**
 * A template: name, kind and steps. A new one (the content of a dialog) offers the usual steps of its kind, so most
 * templates need a name and a few taps; an existing one can also be put in another order.
 */
export function TemplateForm({
  template,
  onCancel,
  onSaved,
}: {
  template?: ChecklistTemplate;
  onCancel?: () => void;
  onSaved: (name: string) => void;
}) {
  const { t } = useTranslation('checklists');
  const { t: tv } = useTranslation('errors');
  const errors = useChecklistErrors();
  const save = useSaveTemplate(template?.id ?? null);
  useDialogBusy(save.isPending);
  const form = useForm<TemplateFormValues>({
    resolver: zodResolver(template ? templateFormSchema : newTemplateFormSchema),
    defaultValues: templateValues(template),
  });
  const steps = useFieldArray({ control: form.control, name: 'items' });
  const kind = useWatch({ control: form.control, name: 'kind' });
  const titles = useWatch({ control: form.control, name: 'items' }).map((s) => s.title.trim());
  /** The steps the template came with; clearing one of these is a mistake to point out, not a step to drop. */
  const [saved] = useState(() => new Set(steps.fields.map((field) => field.id)));
  /** The step that is open for writing. */
  const [openAt, setOpenAt] = useState<number | null>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const fe = form.formState.errors;
  const err = (key?: string) =>
    key ? tv(`validation.${key}` as 'validation.required') : undefined;
  const stepsError = err(fe.items?.root?.message ?? fe.items?.message);
  const full = steps.fields.length >= CHECKLIST_LIMITS.items;

  const addStep = () => {
    if (full) return;
    steps.append(emptyStep(), { shouldFocus: false });
    setOpenAt(steps.fields.length);
  };
  const removeStep = (at: number) => {
    steps.remove(at);
    setOpenAt((open) => (open === null || open === at ? null : open > at ? open - 1 : open));
  };
  const moveStep = (from: number, to: number) => {
    steps.move(from, to);
    setOpenAt((open) => (open === from ? to : open === to ? from : open));
  };
  const toggleSuggestion = ({ key, responsible, offsetDays }: Suggestion) => {
    const title = t(`templates.suggest.${key}`);
    const at = titles.indexOf(title);
    if (at >= 0) removeStep(at);
    else if (!full)
      steps.append(
        { title, description: '', responsible, offsetDays: String(offsetDays) },
        { shouldFocus: false },
      );
  };

  const submit = (event: FormEvent) => {
    // Enter leaves an empty step at the end: added steps nobody wrote in do not count.
    const items = form.getValues('items');
    const blank = steps.fields.flatMap(({ id }, i) =>
      saved.has(id) || items[i]?.title.trim() || items[i]?.description.trim() ? [] : [i],
    );
    if (blank.length > 0) {
      steps.remove(blank);
      setOpenAt(null);
    }
    void form.handleSubmit(
      (values) =>
        save.mutate(toTemplateRequest(values), { onSuccess: () => onSaved(values.name.trim()) }),
      (invalid) => {
        const first = Array.isArray(invalid.items) ? invalid.items.findIndex(Boolean) : -1;
        if (!invalid.name && first >= 0) setOpenAt(first);
      },
    )(event);
  };

  return (
    <form
      noValidate
      className="space-y-5"
      aria-label={t(template ? 'editor.editTitle' : 'editor.newTitle')}
      onSubmit={submit}
    >
      <Field label={t('editor.name')} error={err(fe.name?.message)}>
        {(p) => (
          <Input {...p} data-autofocus={template ? undefined : ''} {...form.register('name')} />
        )}
      </Field>
      <Segments legend={t('editor.kind')}>
        {CHECKLIST_KINDS.map((k) => {
          const Icon = KIND_ICON[k];
          return (
            <Segment key={k} value={k} {...form.register('kind')}>
              <Icon className="size-4 shrink-0" aria-hidden="true" />
              {t(`kind.${k}`)}
            </Segment>
          );
        })}
      </Segments>

      <fieldset className="space-y-3">
        <legend className="text-sm font-medium">{t('editor.steps')}</legend>
        <p className="text-sm text-muted-foreground">
          {!template && `${t('editor.pickSteps')} `}
          {t(`editor.daysFrom.${kind}`)}
        </p>
        {!template && (
          <div role="group" aria-label={t('templates.suggested')} className="flex flex-wrap gap-2">
            {SUGGESTED_STEPS[kind].map((suggestion) => {
              const title = t(`templates.suggest.${suggestion.key}`);
              const picked = titles.includes(title);
              const Icon = picked ? Check : Plus;
              return (
                <QuickPick
                  key={suggestion.key}
                  picked={picked}
                  onClick={() => toggleSuggestion(suggestion)}
                >
                  <span className="flex items-center gap-1.5">
                    <Icon className="size-4 shrink-0" aria-hidden="true" />
                    {title}
                  </span>
                </QuickPick>
              );
            })}
          </div>
        )}
        {steps.fields.length > 0 && (
          <ol className="space-y-2" aria-label={t('editor.steps')}>
            {steps.fields.map((field, i) => (
              <TemplateStep
                key={field.id}
                form={form}
                index={i}
                active={openAt === i}
                onToggle={() => setOpenAt(openAt === i ? null : i)}
                onNext={() => {
                  // correcting an existing template goes through its steps; only the last one adds another
                  if (template && i < steps.fields.length - 1) setOpenAt(i + 1);
                  else if (titles[i]) addStep();
                }}
                onRemove={() => {
                  removeStep(i);
                  addButton.current?.focus();
                }}
                onMoveUp={template && i > 0 ? () => moveStep(i, i - 1) : undefined}
                onMoveDown={
                  template && i < steps.fields.length - 1 ? () => moveStep(i, i + 1) : undefined
                }
              />
            ))}
          </ol>
        )}
        {stepsError && (
          <p role="alert" className="text-sm text-danger">
            {stepsError}
          </p>
        )}
        {!full && (
          <Button ref={addButton} variant="secondary" onClick={addStep}>
            <Plus className="size-4" aria-hidden="true" />
            {t('editor.addStep')}
          </Button>
        )}
      </fieldset>

      <SwitchField
        label={t('editor.isDefault')}
        hint={t(`templates.defaultHint.${kind}`)}
        {...form.register('isDefault')}
      />

      {save.isError && <Alert tone="danger">{errors.apiError(save.error)}</Alert>}
      <div className="flex flex-wrap justify-end gap-2">
        {onCancel && (
          <Button variant="secondary" disabled={save.isPending} onClick={onCancel}>
            {t('cancel')}
          </Button>
        )}
        {/* still on screen while the dialog closes: it must not send twice */}
        <Button type="submit" disabled={save.isPending || save.isSuccess}>
          {t(template ? 'editor.save' : 'editor.create')}
        </Button>
      </div>
    </form>
  );
}
