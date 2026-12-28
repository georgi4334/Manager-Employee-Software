import { zodResolver } from '@hookform/resolvers/zod';
import {
  addDays,
  PROJECT_PRIORITIES,
  TASK_STATUSES,
  TASK_TYPES,
  todayIn,
  type ProjectSummary,
  type Task,
} from '@intime/contracts';
import {
  AlignLeft,
  ArrowDown,
  ArrowUp,
  CircleDashed,
  Clock,
  Equal,
  Flag,
  Shapes,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useMessages } from '@/features/auth/messages';
import { useCurrentUser } from '@/features/auth/use-auth';
import { useProject } from '@/features/projects/hooks';
import { cn } from '@/shared/lib/cn';
import { Alert } from '@/shared/ui/alert';
import { Button } from '@/shared/ui/button';
import { Field } from '@/shared/ui/field';
import { Input } from '@/shared/ui/input';
import { useDialogBusy } from '@/shared/ui/modal';
import { QuickPick } from '@/shared/ui/quick-pick';
import { Segment, Segments } from '@/shared/ui/segments';
import { Select } from '@/shared/ui/select';
import { Textarea } from '@/shared/ui/textarea';
import {
  emptyTask,
  taskFormSchema,
  toCreateTask,
  toUpdateTask,
  valuesOfTask,
  type TaskFormValues,
} from './forms';
import { useCreateTask, useUpdateTask } from './hooks';
import { useTaskErrors } from './use-task-errors';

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

/** What most tasks do without; each opens with its button. */
type Extra = 'description' | 'milestone' | 'estimate' | 'type' | 'status';
const EXTRAS = [
  ['description', AlignLeft],
  ['milestone', Flag],
  ['estimate', Clock],
  ['type', Shapes],
  ['status', CircleDashed],
] as const satisfies readonly (readonly [Extra, LucideIcon])[];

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
  const { data: user } = useCurrentUser();
  const today = todayIn(user?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone);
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
  const [extras, setExtras] = useState<ReadonlySet<Extra>>(
    () =>
      new Set<Extra>(
        task
          ? [
              ...(task.description ? (['description'] as const) : []),
              ...(task.milestone ? (['milestone'] as const) : []),
              ...(task.estimateHours !== null ? (['estimate'] as const) : []),
              'type',
              'status',
            ]
          : [],
      ),
  );
  // The field that was just asked for takes the focus.
  const [asked, setAsked] = useState<Extra | null>(null);
  const element = useRef<HTMLFormElement>(null);
  useEffect(() => {
    // Clear of the docked buttons, which would cover the lower half of a tall field.
    const field = asked && element.current?.querySelector(':focus');
    if (field) field.scrollIntoView?.({ block: 'center' });
  }, [asked]);
  const fieldErrors = form.formState.errors;
  const [projectId, dueDate] = useWatch({ control: form.control, name: ['projectId', 'dueDate'] });
  const project = useProject(projectId);
  const people = useMemo(() => {
    const found = new Map<string, string>();
    const detail = project.data;
    if (detail?.lead) found.set(detail.lead.id, `${detail.lead.firstName} ${detail.lead.lastName}`);
    for (const a of detail?.assignments ?? []) {
      found.set(a.employee.id, `${a.employee.firstName} ${a.employee.lastName}`);
    }
    if (task?.assignee) {
      found.set(task.assignee.id, `${task.assignee.firstName} ${task.assignee.lastName}`);
    }
    return [...found];
  }, [project.data, task]);
  const milestones = useMemo(() => {
    const found = new Map((project.data?.milestones ?? []).map((m) => [m.id, m.title]));
    if (task?.milestone) found.set(task.milestone.id, task.milestone.title);
    return [...found];
  }, [project.data, task]);
  const shown = (extra: Extra) =>
    extras.has(extra) && (extra !== 'milestone' || milestones.length > 0);
  const offered = EXTRAS.filter(
    ([extra]) => !extras.has(extra) && (extra !== 'milestone' || milestones.length > 0),
  );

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
          hint={project.data && people.length === 0 ? t('form.nobody') : undefined}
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
              onClick={() => {
                setExtras(new Set([...extras, extra]));
                setAsked(extra);
              }}
            >
              <Icon className="size-4" aria-hidden="true" />
              {t(`form.more.${extra}`)}
            </Button>
          ))}
        </div>
      )}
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
