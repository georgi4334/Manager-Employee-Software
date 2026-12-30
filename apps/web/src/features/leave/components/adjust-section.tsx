import { zodResolver } from '@hookform/resolvers/zod';
import type { LeaveType } from '@intime/contracts';
import { Minus, Plus } from 'lucide-react';
import { useId, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useChart } from '@/api/organization/get-chart';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { PersonSelect } from '@/components/ui/person-select';
import { Skeleton } from '@/components/ui/skeleton';
import { BottomToast } from '@/components/ui/toast';
import { YearNav } from '@/components/ui/year-nav';
import { useMessages } from '@/hooks/use-messages';
import { isApiError } from '@/lib/api-error';
import { formatNumber } from '@/utils/format';
import { useAdjustBalance } from '../api/adjust-balance';
import { useBalances } from '../api/get-balances';
import { useLeaveTypes } from '../api/get-leave-types';
import { useLeaveErrors } from '../hooks/use-leave-errors';
import { adjustFormSchema, toAdjustRequest, type AdjustFormValues } from '../utils/forms';

const DIRECTIONS = [
  { value: 'add', icon: Plus },
  { value: 'remove', icon: Minus },
] as const;

/** HR/Admin: adds or removes days of a person's annual leave, showing what is left before and after. */
export function AdjustSection({ currentYear }: { currentYear: number }) {
  const { t } = useTranslation('leave');
  const types = useLeaveTypes();
  const annual = (types.data ?? []).find((type) => type.tracksBalance && type.key === 'annual');
  if (!annual) return null;
  return (
    <Card className="space-y-4">
      <CardTitle>{t('settings.adjust.title')}</CardTitle>
      <AdjustForm annual={annual} currentYear={currentYear} />
    </Card>
  );
}

function AdjustForm({ annual, currentYear }: { annual: LeaveType; currentYear: number }) {
  const { t, i18n } = useTranslation(['leave', 'common']);
  const language = i18n.resolvedLanguage ?? 'en';
  const messages = useMessages();
  const errors = useLeaveErrors();
  const changeId = useId();
  const chart = useChart();
  const adjust = useAdjustBalance();
  const [toast, setToast] = useState<{ text: string; stamp: number } | null>(null);
  const form = useForm<AdjustFormValues>({
    resolver: zodResolver(adjustFormSchema),
    defaultValues: { employeeId: '', year: currentYear, direction: 'add', days: '' },
  });
  const fieldErrors = form.formState.errors;
  const values = useWatch({ control: form.control }) as AdjustFormValues;

  // Reading a balance creates and freezes it (carry-over included), so only the running year is read here.
  const readable = values.employeeId !== '' && values.year === currentYear;
  const balances = useBalances(values.employeeId, values.year, readable);
  const balance = readable
    ? balances.data?.balances.find((item) => item.leaveTypeId === annual.id)
    : undefined;
  const parsed = adjustFormSchema.safeParse(values);
  const delta = parsed.success ? toAdjustRequest(values, annual.id).delta : null;
  const days = (value: number) =>
    t('days', { count: value, formattedCount: formatNumber(value, language) });

  const submit = (input: AdjustFormValues) =>
    adjust.mutate(toAdjustRequest(input, annual.id), {
      onSuccess: (result) => {
        form.setValue('days', '');
        setToast({
          text: t('settings.adjust.done', { value: days(result.remaining) }),
          stamp: Date.now(),
        });
      },
    });

  const belowZero =
    isApiError(adjust.error, 'VALIDATION_FAILED') &&
    adjust.error.details?.some((detail) => detail.code === 'below_zero');

  return (
    <form
      noValidate
      className="space-y-4"
      // An answer about the previous input would mislead next to a changed one.
      onChange={() => adjust.isError && adjust.reset()}
      onSubmit={form.handleSubmit(submit)}
    >
      {chart.isError && (
        <div className="space-y-3">
          <Alert tone="danger">{errors.apiError(chart.error)}</Alert>
          <Button variant="secondary" onClick={() => void chart.refetch()}>
            {t('common:retry')}
          </Button>
        </div>
      )}
      <div className="grid items-start gap-4 sm:grid-cols-2">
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
        <div className="space-y-1.5">
          <p className="text-sm font-medium" aria-hidden="true">
            {t('settings.adjust.year')}
          </p>
          <YearNav
            className="w-fit"
            year={values.year}
            onChange={(year) => {
              adjust.reset();
              form.setValue('year', year);
            }}
            label={t('settings.adjust.year')}
            previousLabel={t('balance.previousYear')}
            nextLabel={t('balance.nextYear')}
          />
        </div>
        <div className="space-y-1.5">
          <p id={changeId} className="text-sm font-medium">
            {t('settings.adjust.change')}
          </p>
          <div
            role="radiogroup"
            aria-labelledby={changeId}
            className="grid grid-cols-2 overflow-hidden rounded-md bg-surface outline outline-1 -outline-offset-1 outline-border"
          >
            {DIRECTIONS.map(({ value, icon: Icon }) => (
              <label
                key={value}
                className="flex min-h-11 cursor-pointer items-center justify-center gap-2 px-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground has-[:checked]:bg-accent has-[:checked]:text-accent-foreground has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:-outline-offset-2 has-[:focus-visible]:outline-ring"
              >
                <input
                  type="radio"
                  value={value}
                  className="sr-only"
                  {...form.register('direction')}
                />
                <Icon className="size-4 shrink-0" aria-hidden="true" />
                {t(`settings.adjust.${value}`)}
              </label>
            ))}
          </div>
        </div>
        <Field
          label={t('settings.adjust.days')}
          hint={t('settings.adjust.daysHint')}
          error={messages.validation(fieldErrors.days)}
        >
          {(field) => (
            <Input {...field} inputMode="decimal" autoComplete="off" {...form.register('days')} />
          )}
        </Field>
      </div>

      {adjust.isError && (
        <Alert tone="danger">
          {belowZero ? t('settings.adjust.belowZero') : errors.apiError(adjust.error)}
        </Alert>
      )}
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4 border-t border-border pt-4">
        {values.employeeId !== '' && values.year !== currentYear && (
          <p className="min-w-0 flex-1 basis-60 self-center text-sm">
            {t('settings.adjust.otherYear')}
          </p>
        )}
        {readable && balances.isPending && <Skeleton className="h-11 w-40" />}
        {balance && (
          <dl className="flex gap-8" aria-live="polite">
            <Figure term={t('settings.adjust.leftNow')} value={days(balance.remaining)} />
            {delta !== null && (
              <Figure
                term={t('settings.adjust.leftAfter')}
                value={days(balance.remaining + delta)}
              />
            )}
          </dl>
        )}
        <Button type="submit" className="ml-auto" disabled={adjust.isPending}>
          {adjust.isPending ? t('settings.adjust.working') : t('settings.adjust.submit')}
        </Button>
      </div>
      <BottomToast
        message={toast?.text ?? null}
        stamp={toast?.stamp ?? 0}
        dismissLabel={t('form.dismiss')}
        onDismiss={() => setToast(null)}
      />
    </form>
  );
}

function Figure({ term, value }: { term: string; value: string }) {
  return (
    <div>
      <dt className="text-sm">{term}</dt>
      <dd className="text-base font-semibold tabular-nums">{value}</dd>
    </div>
  );
}
