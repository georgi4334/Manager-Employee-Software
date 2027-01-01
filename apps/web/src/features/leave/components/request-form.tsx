import { zodResolver } from '@hookform/resolvers/zod';
import type { LeaveType } from '@intime/contracts';
import { useEffect } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { useDialogBusy } from '@/components/ui/modal';
import { Select } from '@/components/ui/select';
import { useMessages } from '@/hooks/use-messages';
import { cn } from '@/utils/cn';
import { formatNumber } from '@/utils/format';
import { useCreateRequest } from '../api/create-request';
import { useLeaveTypes } from '../api/get-leave-types';
import { usePreviewRequest } from '../api/preview-request';
import { useLeaveErrors } from '../hooks/use-leave-errors';
import { requestFormSchema, toPreview, toRequest, type RequestFormValues } from '../utils/forms';
import { useTypeName } from '../utils/names';

const PREVIEW_DELAY_MS = 400;
const EMPTY: RequestFormValues = {
  leaveTypeId: '',
  startDate: '',
  endDate: '',
  halfDayStart: false,
  halfDayEnd: false,
  reason: '',
};

/** Asks for time off; the days it counts and what is left show while the dates are typed. */
export function RequestForm({ onSent }: { onSent: (text: string) => void }) {
  const { t, i18n } = useTranslation('leave');
  const messages = useMessages();
  const errors = useLeaveErrors();
  const language = i18n.resolvedLanguage ?? 'en';
  const typeName = useTypeName();
  const types = useLeaveTypes();
  const create = useCreateRequest();
  useDialogBusy(create.isPending);
  const preview = usePreviewRequest();
  const active = (types.data ?? []).filter((type) => type.isActive);
  const form = useForm<RequestFormValues>({
    resolver: zodResolver(requestFormSchema),
    defaultValues: EMPTY,
  });
  const values = useWatch({ control: form.control }) as RequestFormValues;
  const selected: LeaveType | undefined = active.find((type) => type.id === values.leaveTypeId);
  const fieldErrors = form.formState.errors;

  // Live feedback: how many days this will count and what is left, once the dates make sense.
  const ready =
    Boolean(values.leaveTypeId && values.startDate && values.endDate) &&
    values.endDate >= values.startDate &&
    !(values.startDate === values.endDate && values.halfDayStart && values.halfDayEnd);
  const key = ready ? JSON.stringify(toPreview(values)) : '';
  useEffect(() => {
    if (!key) return;
    const timer = setTimeout(
      () => preview.mutate(JSON.parse(key) as ReturnType<typeof toPreview>),
      PREVIEW_DELAY_MS,
    );
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the key stands for the form values
  }, [key]);
  const result = ready ? preview.data : undefined;

  const submit = (v: RequestFormValues) =>
    create.mutate(toRequest(v, selected?.isSick ?? false), {
      onSuccess: (request) => {
        onSent(request.status === 'approved' ? t('form.sentApproved') : t('form.sentApproval'));
      },
    });

  return (
    <form noValidate className="grid gap-4 sm:grid-cols-2" onSubmit={form.handleSubmit(submit)}>
      <div className="sm:col-span-2">
        <Field label={t('form.type')} error={messages.validation(fieldErrors.leaveTypeId)}>
          {(field) => (
            <Select {...field} {...form.register('leaveTypeId')}>
              <option value="">—</option>
              {active.map((type) => (
                <option key={type.id} value={type.id}>
                  {typeName(type)}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </div>
      <Field label={t('form.from')} error={messages.validation(fieldErrors.startDate)}>
        {(field) => <Input {...field} type="date" {...form.register('startDate')} />}
      </Field>
      <Field label={t('form.to')} error={messages.validation(fieldErrors.endDate)}>
        {(field) => <Input {...field} type="date" {...form.register('endDate')} />}
      </Field>
      <label className="flex min-h-11 items-center gap-2 text-sm">
        <input type="checkbox" className="size-5" {...form.register('halfDayStart')} />
        {t('form.halfStart')}
      </label>
      <label className="flex min-h-11 items-center gap-2 text-sm">
        <input type="checkbox" className="size-5" {...form.register('halfDayEnd')} />
        {t('form.halfEnd')}
      </label>
      {fieldErrors.halfDayEnd && (
        <p role="alert" className="text-sm text-danger sm:col-span-2">
          {messages.validation(fieldErrors.halfDayEnd)}
        </p>
      )}

      {selected?.isSick ? (
        <p className="text-sm text-muted-foreground sm:col-span-2">{t('form.sickNote')}</p>
      ) : (
        <div className="sm:col-span-2">
          <Field
            label={t('form.reason')}
            hint={t('form.reasonHint')}
            error={messages.validation(fieldErrors.reason)}
          >
            {(field) => (
              <Input {...field} maxLength={300} autoComplete="off" {...form.register('reason')} />
            )}
          </Field>
        </div>
      )}

      <div className="space-y-1 sm:col-span-2" aria-live="polite">
        {ready && preview.isPending && (
          <p className="text-sm text-muted-foreground">{t('form.preview.checking')}</p>
        )}
        {preview.isError && ready && <Alert tone="danger">{errors.apiError(preview.error)}</Alert>}
        {result && result.days === 0 && (
          <p className="text-sm text-danger">{t('form.preview.noDays')}</p>
        )}
        {result && result.days > 0 && (
          <>
            <p className="text-sm font-medium">
              {t('form.preview.counted', {
                count: result.days,
                formattedCount: formatNumber(result.days, language),
              })}
            </p>
            {result.remainingAfter !== null && (
              <p
                className={result.enough ? 'text-sm text-muted-foreground' : 'text-sm text-danger'}
              >
                {result.enough
                  ? t('form.preview.remainingAfter', {
                      value: formatNumber(result.remainingAfter, language),
                    })
                  : t('form.preview.notEnough')}
              </p>
            )}
            {result.team && (
              <p className={cn('text-sm', result.team.away === 0 && 'text-muted-foreground')}>
                {t('form.preview.team', {
                  away: formatNumber(result.team.away, language),
                  size: formatNumber(result.team.size, language),
                })}
              </p>
            )}
          </>
        )}
      </div>

      {create.isError && (
        <div className="sm:col-span-2">
          <Alert tone="danger">{errors.apiError(create.error)}</Alert>
        </div>
      )}
      <div className="flex justify-end sm:col-span-2">
        <Button
          type="submit"
          className="w-full sm:w-auto"
          // still on screen while the dialog closes: it must not send twice
          disabled={create.isPending || create.isSuccess}
        >
          {create.isPending ? t('form.submitting') : t('form.submit')}
        </Button>
      </div>
    </form>
  );
}
