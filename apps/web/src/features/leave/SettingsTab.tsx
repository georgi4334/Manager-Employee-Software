import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useMessages } from '@/features/auth/messages';
import { useChart } from '@/features/organization/hooks';
import { PersonSelect } from '@/features/organization/PersonSelect';
import { formatNumber } from '@/shared/lib/format';
import { Alert } from '@/shared/ui/alert';
import { Button } from '@/shared/ui/button';
import { Card, CardTitle } from '@/shared/ui/card';
import { Field } from '@/shared/ui/field';
import { Input } from '@/shared/ui/input';
import {
  adjustFormSchema,
  settingsFormSchema,
  toAdjustRequest,
  type AdjustFormValues,
  type SettingsFormValues,
} from './forms';
import { useAdjustBalance, useLeaveSettings, useLeaveTypes, useUpdateSettings } from './hooks';
import { HolidaysSection } from './HolidaysSection';
import { TypesSection } from './TypesSection';
import { useLeaveErrors } from './use-leave-errors';

/** HR/Admin: leave types and policies, holidays, privacy and balance corrections. */
export function SettingsTab({ currentYear }: { currentYear: number }) {
  return (
    <div className="space-y-4">
      <TypesSection />
      <HolidaysSection currentYear={currentYear} />
      <WorkspaceSection />
      <AdjustSection currentYear={currentYear} />
    </div>
  );
}

// ----- workspace settings --------------------------------------------------------------------------

function WorkspaceSection() {
  const settings = useLeaveSettings();
  if (!settings.data) return null;
  return <WorkspaceForm initial={settings.data} />;
}

function WorkspaceForm({
  initial,
}: {
  initial: { hideSickTypeFromTeam: boolean; defaultCountry: string | null };
}) {
  const { t } = useTranslation('leave');
  const messages = useMessages();
  const errors = useLeaveErrors();
  const update = useUpdateSettings();
  const form = useForm<SettingsFormValues>({
    resolver: zodResolver(settingsFormSchema),
    defaultValues: {
      hideSickTypeFromTeam: initial.hideSickTypeFromTeam,
      defaultCountry: initial.defaultCountry ?? '',
    },
  });

  return (
    <Card className="space-y-3">
      <CardTitle>{t('settings.privacy.title')}</CardTitle>
      <form
        noValidate
        className="space-y-3"
        onSubmit={form.handleSubmit((values) =>
          update.mutate({
            hideSickTypeFromTeam: values.hideSickTypeFromTeam,
            defaultCountry:
              values.defaultCountry.trim() === ''
                ? null
                : values.defaultCountry.trim().toUpperCase(),
          }),
        )}
      >
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input type="checkbox" className="size-5" {...form.register('hideSickTypeFromTeam')} />
          {t('settings.privacy.hideSick')}
        </label>
        <Field
          label={t('settings.privacy.country')}
          hint={t('settings.privacy.countryHint')}
          error={messages.validation(form.formState.errors.defaultCountry)}
        >
          {(field) => <Input {...field} maxLength={2} {...form.register('defaultCountry')} />}
        </Field>
        {update.isError && <Alert tone="danger">{errors.apiError(update.error)}</Alert>}
        {update.isSuccess && <Alert tone="success">{t('settings.privacy.saved')}</Alert>}
        <Button type="submit" disabled={update.isPending}>
          {update.isPending ? t('settings.privacy.saving') : t('settings.privacy.save')}
        </Button>
      </form>
    </Card>
  );
}

// ----- balance corrections -------------------------------------------------------------------------

function AdjustSection({ currentYear }: { currentYear: number }) {
  const { t, i18n } = useTranslation('leave');
  const language = i18n.resolvedLanguage ?? 'en';
  const messages = useMessages();
  const errors = useLeaveErrors();
  const chart = useChart();
  const types = useLeaveTypes();
  const adjust = useAdjustBalance();
  const annual = (types.data ?? []).find((type) => type.tracksBalance && type.key === 'annual');
  const form = useForm<AdjustFormValues>({
    resolver: zodResolver(adjustFormSchema),
    defaultValues: { employeeId: '', year: String(currentYear), delta: '' },
  });
  const fieldErrors = form.formState.errors;
  if (!annual) return null;

  return (
    <Card className="space-y-3">
      <CardTitle>{t('settings.adjust.title')}</CardTitle>
      <form
        noValidate
        className="grid gap-3 sm:grid-cols-2"
        onSubmit={form.handleSubmit((values) =>
          adjust.mutate(toAdjustRequest(values, annual.id), {
            onSuccess: () => form.setValue('delta', ''),
          }),
        )}
      >
        <div className="sm:col-span-2">
          <Field
            label={t('settings.adjust.employee')}
            error={messages.validation(fieldErrors.employeeId)}
          >
            {(field) => (
              <PersonSelect
                {...field}
                people={chart.data?.nodes ?? []}
                emptyLabel={t('settings.adjust.choose')}
                {...form.register('employeeId')}
              />
            )}
          </Field>
        </div>
        <Field label={t('settings.adjust.year')} error={messages.validation(fieldErrors.year)}>
          {(field) => <Input {...field} inputMode="numeric" {...form.register('year')} />}
        </Field>
        <Field
          label={t('settings.adjust.delta')}
          hint={t('settings.adjust.deltaHint')}
          error={messages.validation(fieldErrors.delta)}
        >
          {(field) => <Input {...field} inputMode="decimal" {...form.register('delta')} />}
        </Field>
        {adjust.isError && (
          <div className="sm:col-span-2">
            <Alert tone="danger">{errors.apiError(adjust.error)}</Alert>
          </div>
        )}
        {adjust.isSuccess && (
          <div className="sm:col-span-2">
            <Alert tone="success">
              {t('settings.adjust.done', { value: formatNumber(adjust.data.remaining, language) })}
            </Alert>
          </div>
        )}
        <div className="sm:col-span-2">
          <Button type="submit" disabled={adjust.isPending}>
            {adjust.isPending ? t('settings.adjust.working') : t('settings.adjust.submit')}
          </Button>
        </div>
      </form>
    </Card>
  );
}
