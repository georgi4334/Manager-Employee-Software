import { zodResolver } from '@hookform/resolvers/zod';
import { LEAVE_COLORS, type LeaveType } from '@intime/contracts';
import { Check } from 'lucide-react';
import { useId } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { useDialogBusy } from '@/components/ui/modal';
import { SwitchField } from '@/components/ui/switch-field';
import { useMessages } from '@/hooks/use-messages';
import { cn } from '@/utils/cn';
import { useCreateType } from '../api/create-type';
import { useUpdateType } from '../api/update-type';
import { useLeaveErrors } from '../hooks/use-leave-errors';
import { COLOR_DOT, COLOR_MARK } from '../utils/colors';
import { toTypeRequest, typeFormSchema, type TypeFormValues } from '../utils/forms';

/** Adds a leave type or changes one; what a system type means stays fixed. */
export function TypeForm({
  type,
  onSaved,
  onCancel,
}: {
  type?: LeaveType;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation('leave');
  const messages = useMessages();
  const errors = useLeaveErrors();
  const colorId = useId();
  const create = useCreateType();
  const update = useUpdateType(type?.id ?? '');
  const mutation = type ? update : create;
  useDialogBusy(mutation.isPending);
  const form = useForm<TypeFormValues>({
    resolver: zodResolver(typeFormSchema),
    defaultValues: {
      // System types have no name; the field is not shown for them, so keep the schema satisfied.
      name: type?.name ?? type?.key ?? '',
      tracksBalance: type?.tracksBalance ?? false,
      requiresApproval: type?.requiresApproval ?? true,
      isSick: type?.isSick ?? false,
      color: type?.color ?? 'primary',
      isActive: type?.isActive ?? true,
      allowanceDays: String(type?.allowanceDays ?? 0),
      carryOverMaxDays: String(type?.carryOverMaxDays ?? 0),
    },
  });
  const [tracks, chosen] = useWatch({ control: form.control, name: ['tracksBalance', 'color'] });
  const system = Boolean(type?.key);
  const fieldErrors = form.formState.errors;

  const submit = (values: TypeFormValues) => {
    const request = toTypeRequest(values);
    if (type) {
      // System types cannot change what they mean; custom types send everything.
      const { name, tracksBalance, isSick, ...rest } = request;
      update.mutate(
        system
          ? { ...rest, isActive: values.isActive }
          : { name, tracksBalance, isSick, ...rest, isActive: values.isActive },
        { onSuccess: onSaved },
      );
    } else {
      create.mutate(request, { onSuccess: onSaved });
    }
  };

  return (
    <form noValidate className="space-y-5" onSubmit={form.handleSubmit(submit)}>
      {system ? (
        <p className="text-sm text-muted-foreground">{t('settings.types.locked')}</p>
      ) : (
        <Field label={t('settings.types.name')} error={messages.validation(fieldErrors.name)}>
          {(field) => <Input {...field} autoComplete="off" {...form.register('name')} />}
        </Field>
      )}

      <div role="radiogroup" aria-labelledby={colorId} className="space-y-1.5">
        <p className="text-sm">
          <span id={colorId} className="font-medium">
            {t('settings.types.color')}
          </span>{' '}
          <span aria-hidden="true" className="text-muted-foreground">
            {t(`settings.colors.${chosen}`)}
          </span>
        </p>
        <div className="-ml-1.5 flex flex-wrap">
          {LEAVE_COLORS.map((color) => (
            <label
              key={color}
              title={t(`settings.colors.${color}`)}
              className="relative grid size-11 cursor-pointer place-items-center"
            >
              <input
                type="radio"
                value={color}
                className="peer sr-only"
                {...form.register('color')}
              />
              <span className="sr-only">{t(`settings.colors.${color}`)}</span>
              <span
                aria-hidden="true"
                className={cn(
                  'grid size-8 place-items-center rounded-full ring-offset-2 ring-offset-surface peer-checked:ring-2 peer-checked:ring-foreground peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-ring',
                  COLOR_DOT[color],
                )}
              >
                {chosen === color && <Check className={cn('size-4', COLOR_MARK[color])} />}
              </span>
            </label>
          ))}
        </div>
      </div>

      <div className="divide-y divide-border border-y border-border">
        <SwitchField
          label={t('settings.types.requiresApproval')}
          hint={t('settings.types.approvalHint')}
          {...form.register('requiresApproval')}
        />
        {!system && (
          <SwitchField
            label={t('settings.types.isSick')}
            hint={t('settings.types.sickHint')}
            {...form.register('isSick')}
          />
        )}
        {(!system || tracks) && (
          <div>
            {!system && (
              <SwitchField
                label={t('settings.types.tracksBalance')}
                hint={t('settings.types.tracksHint')}
                {...form.register('tracksBalance')}
              />
            )}
            {tracks && (
              <div className="grid items-start gap-3 pb-4 pt-2 sm:grid-cols-2">
                <Field
                  label={t('settings.types.allowance')}
                  error={messages.validation(fieldErrors.allowanceDays)}
                >
                  {(field) => (
                    <Input {...field} inputMode="decimal" {...form.register('allowanceDays')} />
                  )}
                </Field>
                <Field
                  label={t('settings.types.carryOver')}
                  error={messages.validation(fieldErrors.carryOverMaxDays)}
                >
                  {(field) => (
                    <Input {...field} inputMode="decimal" {...form.register('carryOverMaxDays')} />
                  )}
                </Field>
              </div>
            )}
          </div>
        )}
        {type && (
          <SwitchField
            label={t('settings.types.active')}
            hint={t('settings.types.activeHint')}
            {...form.register('isActive')}
          />
        )}
      </div>

      {mutation.isError && <Alert tone="danger">{errors.apiError(mutation.error)}</Alert>}
      <div className="flex justify-end gap-2">
        <Button variant="secondary" disabled={mutation.isPending} onClick={onCancel}>
          {t('settings.types.cancel')}
        </Button>
        {/* still on screen while the dialog closes: it must not send twice */}
        <Button type="submit" disabled={mutation.isPending || mutation.isSuccess}>
          {mutation.isPending ? t('settings.types.saving') : t('settings.types.save')}
        </Button>
      </div>
    </form>
  );
}
