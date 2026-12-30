import { CHECKLIST_RESPONSIBLES } from '@intime/contracts';
import { ArrowDown, ArrowUp, ChevronDown, Trash2 } from 'lucide-react';
import { useEffect, useId, useState, type KeyboardEvent } from 'react';
import { Controller, useWatch, type UseFormReturn } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { cn } from '@/utils/cn';
import type { TemplateFormValues } from '../utils/forms';
import { useOffsetText } from './ui';

/** One step of a template: a line that says what, who and when, and opens to change it. */
export function TemplateStep({
  form,
  index,
  active,
  onToggle,
  onNext,
  onRemove,
  onMoveUp,
  onMoveDown,
}: {
  form: UseFormReturn<TemplateFormValues>;
  index: number;
  /** The step being written; it takes the focus. A step with an error is open too. */
  active: boolean;
  onToggle: () => void;
  /** Enter in one of the fields. */
  onNext: () => void;
  onRemove: () => void;
  /** Left out at the ends of the list; both left out while the order cannot be changed. */
  onMoveUp?: () => void;
  onMoveDown?: () => void;
}) {
  const { t } = useTranslation('checklists');
  const { t: tv } = useTranslation('errors');
  const offsetText = useOffsetText();
  const panelId = useId();
  const step = useWatch({ control: form.control, name: `items.${index}` });
  const errors = form.formState.errors.items?.[index];
  const open = active || Boolean(errors);
  const title = step?.title.trim() || t('editor.stepTitle', { n: index + 1 });
  const days = Number(step?.offsetDays || Number.NaN);
  const err = (key?: string) =>
    key ? tv(`validation.${key}` as 'validation.required') : undefined;

  const { setFocus } = form;
  useEffect(() => {
    if (active) setFocus(`items.${index}.title`);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when it opens, not when it moves
  }, [active]);

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
    if (!(event.target instanceof HTMLInputElement)) return;
    // Enter goes on to the next step; it must not send a template that is still being written.
    event.preventDefault();
    onNext();
  };

  return (
    <li className="rounded-xl border border-border">
      <div className="flex items-center gap-1 p-1 pl-3">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={open ? panelId : undefined}
          onClick={onToggle}
          className="flex min-h-11 min-w-0 flex-1 items-center gap-2 py-1 text-left"
        >
          <span className="min-w-0 flex-1">
            <span className="block break-words text-sm font-semibold">{title}</span>
            {step && (
              <span className="block text-sm text-muted-foreground">
                {t(`responsible.${step.responsible}`)}
                {Number.isNaN(days) ? null : ` · ${offsetText(days)}`}
              </span>
            )}
          </span>
          <ChevronDown
            aria-hidden="true"
            className={cn('size-4 shrink-0 transition-transform', open && 'rotate-180')}
          />
        </button>
        {(onMoveUp || onMoveDown) && (
          <>
            <Button
              variant="ghost"
              size="icon"
              aria-label={t('editor.moveUp', { title })}
              disabled={!onMoveUp}
              onClick={onMoveUp}
            >
              <ArrowUp className="size-4" aria-hidden="true" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              aria-label={t('editor.moveDown', { title })}
              disabled={!onMoveDown}
              onClick={onMoveDown}
            >
              <ArrowDown className="size-4" aria-hidden="true" />
            </Button>
          </>
        )}
        <Button
          variant="ghost"
          size="icon"
          aria-label={t('editor.remove', { title })}
          onClick={onRemove}
        >
          <Trash2 className="size-4" aria-hidden="true" />
        </Button>
      </div>
      {open && (
        <div
          id={panelId}
          onKeyDown={onKeyDown}
          className="grid gap-3 border-t border-border p-3 sm:grid-cols-2"
        >
          <div className="sm:col-span-2">
            <Field label={t('detail.title')} error={err(errors?.title?.message)}>
              {(p) => <Input {...p} {...form.register(`items.${index}.title`)} />}
            </Field>
          </div>
          <Field label={t('detail.responsible')}>
            {(p) => (
              <Select {...p} {...form.register(`items.${index}.responsible`)}>
                {CHECKLIST_RESPONSIBLES.map((r) => (
                  <option key={r} value={r}>
                    {t(`responsible.${r}`)}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Controller
            control={form.control}
            name={`items.${index}.offsetDays`}
            render={({ field }) => (
              <WhenField
                value={field.value}
                onChange={field.onChange}
                error={err(errors?.offsetDays?.message)}
              />
            )}
          />
          <div className="sm:col-span-2">
            <Field label={t('detail.description')} error={err(errors?.description?.message)}>
              {(p) => <Input {...p} {...form.register(`items.${index}.description`)} />}
            </Field>
          </div>
        </div>
      )}
    </li>
  );
}

type When = 'before' | 'on' | 'after';

/** Days from the start or leaving date, as "before / on the day / after" and a number instead of a sign. */
function WhenField({
  value,
  onChange,
  error,
}: {
  value: string;
  onChange: (value: string) => void;
  error?: string;
}) {
  const { t } = useTranslation('checklists');
  // Kept apart from the value: the number may be empty while it is being typed.
  const [when, setWhen] = useState<When>(() =>
    value.startsWith('-') ? 'before' : value === '0' ? 'on' : 'after',
  );
  const digits = value.replace(/\D/g, '');
  const signed = (next: When, days: string) =>
    next === 'on' ? '0' : next === 'before' ? `-${days}` : days;
  const pick = (next: When) => {
    setWhen(next);
    onChange(signed(next, Number(digits) > 0 ? digits : '1'));
  };

  return (
    <Field label={t('editor.when')} error={error}>
      {({ invalid, ...p }) => (
        <div className="flex gap-2">
          <Select {...p} value={when} onChange={(event) => pick(event.target.value as When)}>
            <option value="before">{t('editor.whenBefore')}</option>
            <option value="on">{t('templates.onDay')}</option>
            <option value="after">{t('editor.whenAfter')}</option>
          </Select>
          {when !== 'on' && (
            <Input
              aria-label={t('editor.days')}
              aria-describedby={p['aria-describedby']}
              invalid={invalid}
              inputMode="numeric"
              maxLength={3}
              className="w-20 shrink-0"
              value={digits}
              onChange={(event) => onChange(signed(when, event.target.value.replace(/\D/g, '')))}
            />
          )}
        </div>
      )}
    </Field>
  );
}
