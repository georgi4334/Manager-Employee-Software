import { zodResolver } from '@hookform/resolvers/zod';
import {
  isBuiltInHolidayCountry,
  type CreateHolidayRequest,
  type Holiday,
} from '@intime/contracts';
import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { DateTile } from '@/components/ui/date-tile';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Modal, useDialogBusy } from '@/components/ui/modal';
import { Skeleton, SkeletonGroup } from '@/components/ui/skeleton';
import { SwitchField } from '@/components/ui/switch-field';
import { BottomToast } from '@/components/ui/toast';
import { FIRST_YEAR, LAST_YEAR, YearNav } from '@/components/ui/year-nav';
import { useMessages } from '@/hooks/use-messages';
import { cn } from '@/utils/cn';
import { formatCountry, formatDay, formatNumber } from '@/utils/format';
import { useCreateHoliday } from '../api/create-holiday';
import { useDeleteHoliday } from '../api/delete-holiday';
import { useHolidayYear } from '../api/get-holidays';
import { useLeaveSettings } from '../api/get-leave-settings';
import { useLeaveErrors } from '../hooks/use-leave-errors';
import { holidayFormSchema, toHolidayRequest, type HolidayFormValues } from '../utils/forms';
import { holidayCounts, holidayMonths } from '../utils/holiday-months';
import { useHolidayName } from '../utils/names';
import { CountrySelect, isCountryCode, type CountryChoice } from './country-select';

/** HR/Admin: the days off of a country and year by month; company days are added and deleted in dialogs. */
export function HolidaysSection({ currentYear }: { currentYear: number }) {
  const { t, i18n } = useTranslation(['leave', 'common']);
  const language = i18n.resolvedLanguage ?? 'en';
  const messages = useMessages();
  const errors = useLeaveErrors();
  const settings = useLeaveSettings();
  const [year, setYear] = useState(currentYear);
  const [chosen, setChosen] = useState<CountryChoice | null>(null);
  const defaultCountry = settings.data?.defaultCountry ?? null;
  const country = chosen ?? { code: defaultCountry ?? 'BG', other: false };
  const code = isCountryCode(country.code) ? country.code.trim().toUpperCase() : null;
  // The list opens on the workspace's country, so wait until it is known (or cannot be read).
  const list = useHolidayYear(year, settings.isPending ? null : code);

  // What a dialog shows stays while it closes; the stamp gives every opening a fresh form.
  const [adding, setAdding] = useState({ open: false, stamp: 0 });
  const [deleting, setDeleting] = useState<{ open: boolean; holiday: Holiday | null }>({
    open: false,
    holiday: null,
  });
  const [toast, setToast] = useState<{ text: string; stamp: number } | null>(null);
  const closeAdding = () => setAdding((current) => ({ ...current, open: false }));
  const closeDeleting = () => setDeleting((current) => ({ ...current, open: false }));

  const added = (request: CreateHolidayRequest) => {
    closeAdding();
    setToast({ text: t('settings.holidays.added'), stamp: Date.now() });
    // Show the new day, also when it is in another year or for another country.
    const addedYear = Number(request.date.slice(0, 4));
    if (addedYear >= FIRST_YEAR && addedYear <= LAST_YEAR) setYear(addedYear);
    if (request.country) setChosen({ code: request.country, other: false });
  };

  const counts = holidayCounts(list.data ?? []);
  const count = (value: number) => ({
    count: value,
    formattedCount: formatNumber(value, language),
  });

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <CardTitle>{t('settings.holidays.title')}</CardTitle>
        <Button aria-haspopup="dialog" onClick={() => setAdding({ open: true, stamp: Date.now() })}>
          <Plus className="size-4" aria-hidden="true" />
          {t('settings.holidays.add')}
        </Button>
      </div>

      <div className="flex flex-wrap items-start gap-3">
        <div className="grid w-full gap-3 sm:w-64">
          <CountrySelect
            label={t('settings.holidays.country')}
            value={country}
            onChange={setChosen}
            extra={defaultCountry}
            error={
              country.code.length === 2 && !code
                ? messages.validation({ type: 'custom', message: 'invalidCountry' })
                : undefined
            }
          />
        </div>
        <YearNav
          className="sm:mt-[1.625rem]"
          year={year}
          onChange={setYear}
          label={t('settings.holidays.year')}
          previousLabel={t('balance.previousYear')}
          nextLabel={t('balance.nextYear')}
        />
      </div>

      {list.isPending && (settings.isPending || code) && (
        <SkeletonGroup label={t('loading')} className="grid gap-4 lg:grid-cols-2">
          {[0, 1, 2, 3].map((row) => (
            <div key={row} className="flex items-center gap-3">
              <Skeleton className="h-14 w-12 rounded-lg" />
              <Skeleton className="h-5 w-40" />
            </div>
          ))}
        </SkeletonGroup>
      )}
      {list.isError && (
        <div className="space-y-3">
          <Alert tone="danger">{errors.apiError(list.error)}</Alert>
          <Button variant="secondary" onClick={() => void list.refetch()}>
            {t('common:retry')}
          </Button>
        </div>
      )}
      {/* Without a complete country code there is no list: another country's days would mislead. */}
      {list.data && code && (
        <div
          role="group"
          aria-label={t('settings.holidays.title')}
          aria-busy={list.isPlaceholderData}
          className={cn('space-y-4 transition-opacity', list.isPlaceholderData && 'opacity-60')}
        >
          {list.data.length > 0 && (
            <p className="flex flex-wrap gap-x-4 text-sm text-muted-foreground">
              {counts.national > 0 && (
                <span>{t('settings.holidays.nationalCount', count(counts.national))}</span>
              )}
              {counts.company > 0 && (
                <span>{t('settings.holidays.companyCount', count(counts.company))}</span>
              )}
              {counts.weekend > 0 && (
                <span>{t('settings.holidays.weekendCount', count(counts.weekend))}</span>
              )}
            </p>
          )}
          {!list.isPlaceholderData && !isBuiltInHolidayCountry(code) && (
            <p className="text-sm">
              {t('settings.holidays.none', { country: formatCountry(code, language) })}
            </p>
          )}
          <div className="divide-y divide-border border-t border-border">
            {holidayMonths(list.data).map(({ month, days }) => (
              <section
                key={month}
                className="grid gap-x-6 gap-y-3 py-5 last:pb-0 lg:grid-cols-[8rem_minmax(0,1fr)]"
              >
                <div className="flex items-baseline justify-between gap-3 lg:block">
                  <h3 className="text-base font-semibold first-letter:uppercase">
                    {formatDay(`${month}-01`, language, { month: 'long' })}
                  </h3>
                  {days.length > 1 && (
                    <p className="text-xs text-muted-foreground">{t('days', count(days.length))}</p>
                  )}
                </div>
                <ul className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
                  {days.map(({ holiday, weekend }) => (
                    <HolidayRow
                      key={holiday.id ?? `${holiday.date}-${holiday.key}`}
                      holiday={holiday}
                      weekend={weekend}
                      onDelete={() => setDeleting({ open: true, holiday })}
                    />
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </div>
      )}

      <Modal open={adding.open} onClose={closeAdding} title={t('settings.holidays.add')}>
        <HolidayForm
          key={adding.stamp}
          extraCountry={defaultCountry}
          onCancel={closeAdding}
          onSaved={added}
        />
      </Modal>
      <DeleteDialog
        open={deleting.open}
        holiday={deleting.holiday}
        onClose={closeDeleting}
        onDeleted={() => {
          closeDeleting();
          setToast({ text: t('settings.holidays.deleted'), stamp: Date.now() });
        }}
      />
      <BottomToast
        message={toast?.text ?? null}
        stamp={toast?.stamp ?? 0}
        dismissLabel={t('form.dismiss')}
        onDismiss={() => setToast(null)}
      />
    </Card>
  );
}

function HolidayRow({
  holiday,
  weekend,
  onDelete,
}: {
  holiday: Holiday;
  weekend: boolean;
  onDelete: () => void;
}) {
  const { t, i18n } = useTranslation('leave');
  const language = i18n.resolvedLanguage ?? 'en';
  const name = useHolidayName()(holiday);
  const company = holiday.id !== null;
  const facts = [
    company && t('settings.holidays.companyDay'),
    holiday.halfDay && t('settings.holidays.halfDay'),
    weekend && t('settings.holidays.weekend'),
    company && holiday.country && formatCountry(holiday.country, language),
  ].filter(Boolean);

  return (
    <li className="flex items-center gap-3">
      <DateTile date={holiday.date} tinted={company} />
      <div className="min-w-0 flex-1">
        <p className="sr-only">{formatDay(holiday.date, language, { dateStyle: 'full' })}</p>
        <p className="break-words text-sm font-medium">{name}</p>
        {facts.length > 0 && <p className="text-xs text-muted-foreground">{facts.join(', ')}</p>}
      </div>
      {company && (
        <Button
          variant="ghost"
          size="icon"
          aria-haspopup="dialog"
          aria-label={t('settings.holidays.deleteNamed', { name })}
          onClick={onDelete}
        >
          <Trash2 className="size-4" aria-hidden="true" />
        </Button>
      )}
    </li>
  );
}

function HolidayForm({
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

function DeleteDialog({
  open,
  holiday,
  onClose,
  onDeleted,
}: {
  open: boolean;
  holiday: Holiday | null;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const { t, i18n } = useTranslation('leave');
  const language = i18n.resolvedLanguage ?? 'en';
  const errors = useLeaveErrors();
  const holidayName = useHolidayName();
  const remove = useDeleteHoliday();
  const close = () => {
    remove.reset();
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={close}
      busy={remove.isPending}
      title={holiday && t('settings.holidays.deleteTitle', { name: holidayName(holiday) })}
      subtitle={holiday && formatDay(holiday.date, language, { dateStyle: 'full' })}
    >
      <p className="text-sm">{t('settings.holidays.deleteText')}</p>
      {remove.isError && <Alert tone="danger">{errors.apiError(remove.error)}</Alert>}
      <div className="flex justify-end gap-2">
        <Button variant="secondary" disabled={remove.isPending} onClick={close}>
          {t('settings.types.cancel')}
        </Button>
        <Button
          variant="danger"
          disabled={remove.isPending || !open}
          onClick={() => {
            if (holiday?.id) remove.mutate(holiday.id, { onSuccess: onDeleted });
          }}
        >
          {remove.isPending ? t('settings.holidays.deleting') : t('settings.holidays.delete')}
        </Button>
      </div>
    </Modal>
  );
}
