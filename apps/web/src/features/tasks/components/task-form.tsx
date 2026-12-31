import { zodResolver } from '@hookform/resolvers/zod';
import { addDays, PROJECT_PRIORITIES, type ProjectSummary, type Task } from '@intime/contracts';
import { ArrowDown, ArrowUp, Equal, type LucideIcon } from 'lucide-react';
import { useRef, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { useDialogBusy } from '@/components/ui/modal';
import { QuickPick } from '@/components/ui/quick-pick';
import { Segment, Segments } from '@/components/ui/segments';
import { Select } from '@/components/ui/select';
import { useExtraFields } from '@/hooks/use-extra-fields';
import { useMessages } from '@/hooks/use-messages';
import { useToday } from '@/hooks/use-today';
import { cn } from '@/utils/cn';
import { useCreateTask } from '../api/create-task';
import { useUpdateTask } from '../api/update-task';
import { useProjectChoices } from '../hooks/use-project-choices';
import { useTaskErrors } from '../hooks/use-task-errors';
import { usedExtras } from '../utils/extras';
import {
  emptyTask,
  taskFormSchema,
  toCreateTask,
  toUpdateTask,
  valuesOfTask,
  type TaskFormValues,
} from '../utils/forms';
import { TaskExtraFields } from './task-extra-fields';

const PRIORITY: Record<Task['priority'], { icon: LucideIcon; text: string }> = {
  low: { icon: ArrowDown, text: 'text-info' },
  normal: { icon: Equal, text: 'text-foreground' },
  high: { icon: ArrowUp, text: 'text-danger' },
};

/** One tap sets the due date, this many days from today. */
const DUE_IN = [
  ['today', 0],
  ['tomorrow', 1],
  ['week', 7],
] as const;

interface TaskFormProps {
  /** Editing this task; creating a new one when omitted. */
  task?: Task;
  /** Projects a new task can be created in (the ones the caller may manage). */
  projects?: ProjectSummary[];
  /** The project a new task starts with, when it is one of `projects`. */
  defaultProjectId?: string;
  onCancel: () => void;
  /** Saved; without a task when nothing had been changed. */
  onSaved: (task?: Task) => void;
}

/** What and where first, then who, how urgent and by when; everything else opens on demand. */
export function TaskForm({
  task,
  projects = [],
  defaultProjectId = '',
  onCancel,
  onSaved,
}: TaskFormProps) {
  const { t } = useTranslation('tasks');
  const messages = useMessages();
  const errors = useTaskErrors();
  const today = useToday();
  const create = useCreateTask();
  const update = useUpdateTask(task?.id ?? '');
  const mutation = task ? update : create;
  useDialogBusy(mutation.isPending);
  const [initial] = useState(() => {
    if (task) return valuesOfTask(task);
    // An only project needs no choice.
    const given = projects.length === 1 ? projects[0]!.id : defaultProjectId;
    return emptyTask(projects.some((p) => p.id === given) ? given : '');
  });
  const form = useForm<TaskFormValues>({
    resolver: zodResolver(taskFormSchema),
    defaultValues: initial,
  });
  const element = useRef<HTMLFormElement>(null);
  const extras = useExtraFields(element, () => usedExtras(task));
  const fieldErrors = form.formState.errors;
  const [projectId, dueDate] = useWatch({ control: form.control, name: ['projectId', 'dueDate'] });
  const { loaded, people, milestones } = useProjectChoices(projectId, task);

  const submit = form.handleSubmit((v) => {
    if (task) {
      const body = toUpdateTask(v, initial);
      if (Object.keys(body).length === 0) return onSaved();
      update.mutate(body, { onSuccess: onSaved });
    } else {
      create.mutate({ projectId: v.projectId, body: toCreateTask(v) }, { onSuccess: onSaved });
    }
  });

  return (
    <form
      ref={element}
      noValidate
      // Fields that take the focus stop above the docked buttons.
      className="space-y-5 [&_:is(input,select,textarea)]:scroll-mb-28"
      aria-label={task ? t('form.editTitle') : t('form.newTitle')}
      onSubmit={submit}
    >
      <Field label={t('form.title')} error={messages.validation(fieldErrors.title)}>
        {(field) => (
          <Input
            {...field}
            maxLength={120}
            autoComplete="off"
            data-autofocus={task ? undefined : ''}
            placeholder={t('form.titlePlaceholder')}
            className="min-h-12 text-lg font-semibold placeholder:font-normal md:text-lg"
            {...form.register('title')}
          />
        )}
      </Field>

      <div className={cn('grid items-start gap-4', !task && 'sm:grid-cols-2')}>
        {!task && (
          <Field label={t('form.project')} error={messages.validation(fieldErrors.projectId)}>
            {(field) => (
              <Select
                {...field}
                {...form.register('projectId', {
                  // The people and milestones of another project would be refused.
                  onChange: () => {
                    form.setValue('assigneeEmployeeId', '');
                    form.setValue('milestoneId', '');
                  },
                })}
              >
                <option value="">{t('form.chooseProject')}</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} · {p.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        )}
        <Field
          label={t('form.assignee')}
          hint={loaded && people.length === 0 ? t('form.nobody') : undefined}
        >
          {(field) => (
            <Select {...field} disabled={!projectId} {...form.register('assigneeEmployeeId')}>
              <option value="">{t(projectId ? 'unassigned' : 'form.projectFirst')}</option>
              {people.map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </div>

      <Segments legend={t('form.priority')}>
        {PROJECT_PRIORITIES.map((v) => {
          const { icon: Icon, text } = PRIORITY[v];
          return (
            <Segment key={v} value={v} {...form.register('priority')}>
              <Icon className={cn('size-4 shrink-0', text)} aria-hidden="true" />
              {t(`priority.${v}`)}
            </Segment>
          );
        })}
      </Segments>

      <div className="grid items-start gap-x-4 gap-y-2 sm:grid-cols-2">
        <Field label={t('form.dueDate')} error={messages.validation(fieldErrors.dueDate)}>
          {(field) => <Input {...field} type="date" {...form.register('dueDate')} />}
        </Field>
        <div
          role="group"
          aria-label={t('form.due.label')}
          className="flex flex-wrap gap-2 sm:pt-[1.625rem]"
        >
          {DUE_IN.map(([name, days]) => {
            const date = addDays(today, days);
            return (
              <QuickPick
                key={name}
                picked={dueDate === date}
                // A second tap takes the date away again.
                onClick={() =>
                  form.setValue('dueDate', dueDate === date ? '' : date, {
                    shouldDirty: true,
                    shouldValidate: form.formState.isSubmitted,
                  })
                }
              >
                {t(`form.due.${name}`)}
              </QuickPick>
            );
          })}
        </div>
      </div>

      <TaskExtraFields form={form} milestones={milestones} extras={extras} />
      {mutation.isError && <Alert tone="danger">{errors.apiError(mutation.error)}</Alert>}
      {/* Always in sight: a long form scrolls behind it. */}
      <div className="sticky -bottom-4 z-10 -mx-4 -mb-4 flex flex-wrap justify-end gap-2 border-t border-border bg-surface p-4 md:rounded-b-xl">
        <Button variant="secondary" disabled={mutation.isPending} onClick={onCancel}>
          {t('form.cancel')}
        </Button>
        {/* still on screen while the dialog closes: it must not send twice */}
        <Button type="submit" disabled={mutation.isPending || mutation.isSuccess}>
          {mutation.isPending ? t('form.saving') : t(task ? 'form.save' : 'form.create')}
        </Button>
      </div>
    </form>
  );
}
