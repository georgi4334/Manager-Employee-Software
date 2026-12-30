import { zodResolver } from '@hookform/resolvers/zod';
import type { LeaveSettings } from '@intime/contracts';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { Skeleton, SkeletonGroup } from '@/components/ui/skeleton';
import { SwitchField } from '@/components/ui/switch-field';
import { BottomToast } from '@/components/ui/toast';
import { useMessages } from '@/hooks/use-messages';
import { useLeaveSettings } from '../api/get-leave-settings';
import { useUpdateSettings } from '../api/update-settings';
import { useLeaveErrors } from '../hooks/use-leave-errors';
import { settingsFormSchema, type SettingsFormValues } from '../utils/forms';
import { CountrySelect, type CountryChoice } from './country-select';

/** HR/Admin: what colleagues see of sick leave, and the holiday country of people without one. */
export function WorkspaceSection() {
  const { t } = useTranslation(['leave', 'common']);
  const errors = useLeaveErrors();
  const settings = useLeaveSettings();

  return (
    <Card className="space-y-3">
      <CardTitle>{t('settings.privacy.title')}</CardTitle>
      {settings.isPending && (
        <SkeletonGroup label={t('loading')} className="space-y-4">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-11 w-full sm:w-64" />
        </SkeletonGroup>
      )}
      {settings.isError && !settings.data && (
        <div className="space-y-3">
          <Alert tone="danger">{errors.apiError(settings.error)}</Alert>
          <Button variant="secondary" onClick={() => void settings.refetch()}>
            {t('common:retry')}
          </Button>
        </div>
      )}
      {settings.data && <WorkspaceForm initial={settings.data} />}
    </Card>
  );
}

function WorkspaceForm({ initial }: { initial: LeaveSettings }) {
  const { t } = useTranslation('leave');
  const messages = useMessages();
  const errors = useLeaveErrors();
  const update = useUpdateSettings();
  const [country, setCountry] = useState<CountryChoice>({
    code: initial.defaultCountry ?? '',
    other: false,
  });
  const [toast, setToast] = useState<number | null>(null);
  const form = useForm<SettingsFormValues>({
    resolver: zodResolver(settingsFormSchema),
    defaultValues: {
      hideSickTypeFromTeam: initial.hideSickTypeFromTeam,
      defaultCountry: initial.defaultCountry ?? '',
    },
  });

  const submit = (values: SettingsFormValues) => {
    // An empty code means no default; with "Other country" chosen it is a country still to be typed.
    if (country.other && country.code.trim() === '') {
      form.setError('defaultCountry', { message: 'required' });
      return;
    }
    const code = values.defaultCountry.trim().toUpperCase();
    update.mutate(
      { hideSickTypeFromTeam: values.hideSickTypeFromTeam, defaultCountry: code || null },
      {
        onSuccess: () => {
          setCountry({ code, other: false });
          setToast(Date.now());
        },
      },
    );
  };

  return (
    <form noValidate onSubmit={form.handleSubmit(submit)}>
      <div className="divide-y divide-border">
        <div className="pb-3">
          <SwitchField
            label={t('settings.privacy.hideSick')}
            hint={t('settings.privacy.hideSickHint')}
            {...form.register('hideSickTypeFromTeam')}
          />
        </div>
        <div className="grid items-start gap-4 py-4 sm:grid-cols-2">
          <CountrySelect
            label={t('settings.privacy.country')}
            hint={t('settings.privacy.countryHint')}
            everyoneLabel={t('settings.privacy.noCountry')}
            value={country}
            extra={initial.defaultCountry}
            error={messages.validation(form.formState.errors.defaultCountry)}
            onChange={(next) => {
              setCountry(next);
              form.clearErrors('defaultCountry');
              form.setValue('defaultCountry', next.code);
            }}
          />
        </div>
      </div>
      {update.isError && <Alert tone="danger">{errors.apiError(update.error)}</Alert>}
      <div className="mt-1 flex justify-end">
        <Button type="submit" disabled={update.isPending}>
          {update.isPending ? t('settings.privacy.saving') : t('settings.privacy.save')}
        </Button>
      </div>
      <BottomToast
        message={toast === null ? null : t('settings.privacy.saved')}
        stamp={toast ?? 0}
        dismissLabel={t('form.dismiss')}
        onDismiss={() => setToast(null)}
      />
    </form>
  );
}
