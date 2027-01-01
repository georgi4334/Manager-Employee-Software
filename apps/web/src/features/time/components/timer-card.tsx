import { zodResolver } from '@hookform/resolvers/zod';
import type { TimeEntry } from '@intime/contracts';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { useMessages } from '@/hooks/use-messages';
import { useTimer } from '../api/get-timer';
import { useStartTimer } from '../api/start-timer';
import { useStopTimer } from '../api/stop-timer';
import { useTimeErrors } from '../hooks/use-time-errors';
import { timerFormSchema, toStartTimer, type TimerFormValues } from '../utils/forms';
import { Elapsed } from './elapsed';
import { TargetFields } from './target-fields';

export function TimerCard() {
  const { t } = useTranslation('time');
  const errors = useTimeErrors();
  const query = useTimer();
  const stop = useStopTimer();
  const timer = query.data?.timer ?? null;

  return (
    <Card className="space-y-3">
      <CardTitle>{t('timer.title')}</CardTitle>
      {query.isError && <Alert tone="danger">{errors.apiError(query.error)}</Alert>}
      {timer ? (
        <div className="space-y-3">
          <Running timer={timer} />
          {stop.isError && <Alert tone="danger">{errors.apiError(stop.error)}</Alert>}
          <Button disabled={stop.isPending} onClick={() => stop.mutate()}>
            {t('timer.stop')}
          </Button>
        </div>
      ) : (
        query.data && <StartForm />
      )}
    </Card>
  );
}

function Running({ timer }: { timer: TimeEntry }) {
  const { t } = useTranslation('time');
  return (
    <div className="space-y-1" role="status">
      <p className="text-sm text-muted-foreground">
        {t('timer.runningOn', {
          project: `${timer.project.code} · ${timer.project.name}`,
        })}
        {timer.task && ` · ${timer.task.key}`}
      </p>
      {timer.startedAt && (
        <Elapsed startedAt={timer.startedAt} className="text-3xl font-semibold tabular-nums" />
      )}
      {timer.note && <p className="text-sm">{timer.note}</p>}
    </div>
  );
}

function StartForm() {
  const { t } = useTranslation('time');
  const messages = useMessages();
  const errors = useTimeErrors();
  const start = useStartTimer();
  const form = useForm<TimerFormValues>({
    resolver: zodResolver(timerFormSchema),
    defaultValues: { projectId: '', taskId: '', note: '' },
  });
  const fieldErrors = form.formState.errors;

  return (
    <form
      noValidate
      className="grid gap-4 sm:grid-cols-2"
      aria-label={t('timer.startTitle')}
      onSubmit={form.handleSubmit((v) =>
        start.mutate(toStartTimer(v), { onSuccess: () => form.reset() }),
      )}
    >
      <Controller
        control={form.control}
        name="projectId"
        render={({ field: project }) => (
          <Controller
            control={form.control}
            name="taskId"
            render={({ field: task }) => (
              <TargetFields
                projectId={project.value}
                taskId={task.value}
                onProject={project.onChange}
                onTask={task.onChange}
                projectError={messages.validation(fieldErrors.projectId)}
              />
            )}
          />
        )}
      />
      <div className="sm:col-span-2">
        <Field label={t('form.note')} error={messages.validation(fieldErrors.note)}>
          {(field) => (
            <Input {...field} maxLength={500} autoComplete="off" {...form.register('note')} />
          )}
        </Field>
      </div>
      {start.isError && (
        <div className="sm:col-span-2">
          <Alert tone="danger">{errors.apiError(start.error)}</Alert>
        </div>
      )}
      <div className="sm:col-span-2">
        <Button type="submit" disabled={start.isPending}>
          {t('timer.start')}
        </Button>
      </div>
    </form>
  );
}
