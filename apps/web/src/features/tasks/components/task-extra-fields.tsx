import { TASK_STATUSES, TASK_TYPES } from '@intime/contracts';
import { AlignLeft, CircleDashed, Clock, Flag, Shapes, type LucideIcon } from 'lucide-react';
import type { UseFormReturn } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import type { ExtraFields } from '@/hooks/use-extra-fields';
import { useMessages } from '@/hooks/use-messages';
import type { TaskExtra } from '../utils/extras';
import type { TaskFormValues } from '../utils/forms';

const EXTRAS = [
  ['description', AlignLeft],
  ['milestone', Flag],
  ['estimate', Clock],
  ['type', Shapes],
  ['status', CircleDashed],
] as const satisfies readonly (readonly [TaskExtra, LucideIcon])[];

/** The optional fields that are open, and a button for each of the others. */
export function TaskExtraFields({
  form,
  milestones,
  extras,
}: {
  form: UseFormReturn<TaskFormValues>;
  /** Id and title; without any the field is not offered. */
  milestones: readonly (readonly [string, string])[];
  extras: ExtraFields<TaskExtra>;
}) {
  const { t } = useTranslation('tasks');
  const messages = useMessages();
  const fieldErrors = form.formState.errors;
  const { open, asked } = extras;
  const shown = (extra: TaskExtra) =>
    open.has(extra) && (extra !== 'milestone' || milestones.length > 0);
  const offered = EXTRAS.filter(
    ([extra]) => !open.has(extra) && (extra !== 'milestone' || milestones.length > 0),
  );

  return (
    <>
      {shown('description') && (
        <Field label={t('form.description')} error={messages.validation(fieldErrors.description)}>
          {(field) => (
            <Textarea
              {...field}
              maxLength={2000}
              autoFocus={asked === 'description'}
              {...form.register('description')}
            />
          )}
        </Field>
      )}
      {(shown('milestone') || shown('estimate') || shown('type') || shown('status')) && (
        <div className="grid items-start gap-4 sm:grid-cols-2">
          {shown('milestone') && (
            <Field label={t('form.milestone')}>
              {(field) => (
                <Select
                  {...field}
                  autoFocus={asked === 'milestone'}
                  {...form.register('milestoneId')}
                >
                  <option value="">{t('form.noMilestone')}</option>
                  {milestones.map(([id, title]) => (
                    <option key={id} value={id}>
                      {title}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          )}
          {shown('estimate') && (
            <Field
              label={t('form.estimate')}
              error={messages.validation(fieldErrors.estimateHours)}
            >
              {(field) => (
                <Input
                  {...field}
                  inputMode="decimal"
                  autoComplete="off"
                  autoFocus={asked === 'estimate'}
                  {...form.register('estimateHours')}
                />
              )}
            </Field>
          )}
          {shown('type') && (
            <Field label={t('form.type')}>
              {(field) => (
                <Select {...field} autoFocus={asked === 'type'} {...form.register('type')}>
                  {TASK_TYPES.map((v) => (
                    <option key={v} value={v}>
                      {t(`type.${v}`)}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          )}
          {shown('status') && (
            <Field label={t('form.status')}>
              {(field) => (
                <Select {...field} autoFocus={asked === 'status'} {...form.register('status')}>
                  {TASK_STATUSES.map((v) => (
                    <option key={v} value={v}>
                      {t(`status.${v}`)}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          )}
        </div>
      )}

      {offered.length > 0 && (
        <div
          role="group"
          aria-label={t('form.more.label')}
          className="flex flex-wrap gap-2 border-t border-border pt-4"
        >
          {offered.map(([extra, Icon]) => (
            <Button
              key={extra}
              variant="secondary"
              className="px-3"
              onClick={() => extras.ask(extra)}
            >
              <Icon className="size-4" aria-hidden="true" />
              {t(`form.more.${extra}`)}
            </Button>
          ))}
        </div>
      )}
    </>
  );
}
