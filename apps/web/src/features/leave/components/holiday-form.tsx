import { zodResolver } from '@hookform/resolvers/zod';
import type { CreateHolidayRequest } from '@intime/contracts';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { useDialogBusy } from '@/components/ui/modal';
import { SwitchField } from '@/components/ui/switch-field';
import { useMessages } from '@/hooks/use-messages';
import { useCreateHoliday } from '../api/create-holiday';
import { useLeaveErrors } from '../hooks/use-leave-errors';
import { holidayFormSchema, toHolidayRequest, type HolidayFormValues } from '../utils/forms';
import { CountrySelect, type CountryChoice } from './country-select';

/** Adds a day off of the company, for everyone or for one country. */
export function HolidayForm({
  extraCountry,
  onSaved,
  onCancel,
}: {
  extraCountry: string | null;
  onSaved: (request: CreateHolidayRequest) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation('leave');
  const messages = useMessages();
  const errors = useLeaveErrors();
  const create = useCreateHoliday();
  useDialogBusy(create.isPending);
  const [country, setCountry] = useState<CountryChoice>({ code: '', other: false });
  const form = useForm<HolidayFormValues>({
    resolver: zodResolver(holidayFormSchema),
    defaultValues: { date: '', name: '', country: '', halfDay: false },
  });
  const fieldErrors = form.formState.errors;

  const submit = (values: HolidayFormValues) => {
    // An empty code means everyone; with "Other country" chosen it is a country still to be typed.
    if (country.other && country.code.trim() === '') {
      form.setError('country', { message: 'required' });
      return;
    }
    const request = toHolidayRequest(values);
    create.mutate(request, { onSuccess: () => onSaved(request) });
  };

  return (
    <form noValidate className="space-y-5" onSubmit={form.handleSubmit(submit)}>
      <Field label={t('settings.holidays.date')} error={messages.validation(fieldErrors.date)}>
        {(field) => <Input {...field} type="date" {...form.register('date')} />}
      </Field>
      <Field label={t('settings.holidays.name')} error={messages.validation(fieldErrors.name)}>
        {(field) => <Input {...field} autoComplete="off" {...form.register('name')} />}
      </Field>
      <CountrySelect
        label={t('settings.holidays.appliesTo')}
        everyoneLabel={t('settings.holidays.everyone')}
        value={country}
        extra={extraCountry}
        error={messages.validation(fieldErrors.country)}
        onChange={(next) => {
          setCountry(next);
          form.clearErrors('country');
          form.setValue('country', next.code);
        }}
      />
      <div className="border-y border-border">
        <SwitchField
          label={t('settings.holidays.halfDay')}
          hint={t('settings.holidays.halfDayHint')}
          {...form.register('halfDay')}
        />
      </div>
      {create.isError && <Alert tone="danger">{errors.apiError(create.error)}</Alert>}
      <div className="flex justify-end gap-2">
        <Button variant="secondary" disabled={create.isPending} onClick={onCancel}>
          {t('settings.types.cancel')}
        </Button>
        {/* still on screen while the dialog closes: it must not send twice */}
        <Button type="submit" disabled={create.isPending || create.isSuccess}>
          {create.isPending ? t('settings.types.saving') : t('settings.holidays.addShort')}
        </Button>
      </div>
    </form>
  );
}
