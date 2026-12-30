import { zodResolver } from '@hookform/resolvers/zod';
import type { ChartNode, Department, Team } from '@intime/contracts';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { useDialogBusy } from '@/components/ui/modal';
import { PersonSelect } from '@/components/ui/person-select';
import { Select } from '@/components/ui/select';
import { useMessages } from '@/hooks/use-messages';
import { useCreateTeam } from '../api/create-team';
import { useUpdateTeam } from '../api/update-team';
import { useOrgErrors } from '../hooks/use-org-errors';
import { teamFormSchema, toTeamRequest, type TeamFormValues } from '../utils/forms';

/** Name, department and lead of a team; the content of a dialog. */
export function TeamForm({
  team,
  departments,
  people,
  onCancel,
  onSaved,
}: {
  /** Editing this team; adding a new one when omitted. */
  team?: Team;
  departments: Department[];
  people: ChartNode[];
  onCancel: () => void;
  onSaved: (name: string) => void;
}) {
  const { t } = useTranslation('organization');
  const messages = useMessages();
  const errors = useOrgErrors();
  const create = useCreateTeam();
  const update = useUpdateTeam(team?.id ?? '');
  const mutation = team ? update : create;
  useDialogBusy(mutation.isPending);
  const form = useForm<TeamFormValues>({
    resolver: zodResolver(teamFormSchema),
    defaultValues: {
      name: team?.name ?? '',
      departmentId: team?.department.id ?? departments[0]?.id ?? '',
      leadEmployeeId: team?.lead?.id ?? '',
    },
  });

  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={form.handleSubmit((values) => {
        const body = toTeamRequest(values);
        mutation.mutate(body, { onSuccess: () => onSaved(body.name) });
      })}
    >
      <Field label={t('fields.name')} error={messages.validation(form.formState.errors.name)}>
        {(field) => (
          <Input
            {...field}
            autoComplete="off"
            data-autofocus={team ? undefined : ''}
            {...form.register('name')}
          />
        )}
      </Field>
      <Field
        label={t('fields.department')}
        error={messages.validation(form.formState.errors.departmentId)}
      >
        {(field) => (
          <Select {...field} {...form.register('departmentId')}>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field label={t('fields.lead')}>
        {(field) => (
          <PersonSelect
            {...field}
            people={people}
            emptyLabel={t('noLead')}
            {...form.register('leadEmployeeId')}
          />
        )}
      </Field>
      {mutation.isError && <Alert tone="danger">{errors.apiError(mutation.error)}</Alert>}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" disabled={mutation.isPending} onClick={onCancel}>
          {t('actions.cancel')}
        </Button>
        {/* still on screen while the dialog closes: it must not send twice */}
        <Button type="submit" disabled={mutation.isPending || mutation.isSuccess}>
          {mutation.isPending ? t('actions.saving') : t('actions.save')}
        </Button>
      </div>
    </form>
  );
}
