import { zodResolver } from '@hookform/resolvers/zod';
import { LEAVE_COLORS, type LeaveType } from '@intime/contracts';
import { Check, Plus } from 'lucide-react';
import { useId, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Modal, useDialogBusy } from '@/components/ui/modal';
import { Skeleton, SkeletonGroup } from '@/components/ui/skeleton';
import { SwitchField } from '@/components/ui/switch-field';
import { BottomToast } from '@/components/ui/toast';
import { useMessages } from '@/hooks/use-messages';
import { cn } from '@/utils/cn';
import { formatNumber } from '@/utils/format';
import { useCreateType } from '../api/create-type';
import { useLeaveTypes } from '../api/get-leave-types';
import { useUpdateType } from '../api/update-type';
import { useLeaveErrors } from '../hooks/use-leave-errors';
import { COLOR_DOT, COLOR_MARK } from '../utils/colors';
import { toTypeRequest, typeFormSchema, type TypeFormValues } from '../utils/forms';
import { useTypeName } from '../utils/names';

/** Headings and rows share these columns, so every fact sits under its heading. */
const COLUMNS = 'lg:grid-cols-[minmax(0,1fr)_7rem_7rem_8rem_8rem] lg:gap-x-4';

/** HR/Admin: the leave types with their rules side by side; adding and editing happen in a dialog. */
export function TypesSection() {
  const { t } = useTranslation(['leave', 'common']);
  const errors = useLeaveErrors();
  const typeName = useTypeName();
  const types = useLeaveTypes();
  // The type stays while the dialog closes, so its content does not change on the way out.
  const [dialog, setDialog] = useState<{ open: boolean; type?: LeaveType; stamp: number }>({
    open: false,
    stamp: 0,
  });
  const [toast, setToast] = useState<number | null>(null);
  const show = (type?: LeaveType) => setDialog({ open: true, type, stamp: Date.now() });
  const close = () => setDialog((current) => ({ ...current, open: false }));

  const active = (types.data ?? []).filter((type) => type.isActive);
  const inactive = (types.data ?? []).filter((type) => !type.isActive);

  return (
    <Card className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <CardTitle>{t('settings.types.title')}</CardTitle>
        <Button aria-haspopup="dialog" onClick={() => show()}>
          <Plus className="size-4" aria-hidden="true" />
          {t('settings.types.add')}
        </Button>
      </div>

      {types.isPending && (
        <SkeletonGroup label={t('loading')} className="divide-y divide-border">
          {[0, 1, 2].map((row) => (
            <div key={row} className="flex items-center justify-between gap-4 py-4">
              <Skeleton className="h-5 w-40" />
              <Skeleton className="h-5 w-24" />
            </div>
          ))}
        </SkeletonGroup>
      )}
      {types.isError && (
        <div className="space-y-3">
          <Alert tone="danger">{errors.apiError(types.error)}</Alert>
          <Button variant="secondary" onClick={() => void types.refetch()}>
            {t('common:retry')}
          </Button>
        </div>
      )}
      {types.data && (
        <div>
          <div
            aria-hidden="true"
            className={cn(
              'hidden border-b border-border pb-2 text-xs font-medium text-muted-foreground lg:grid',
              COLUMNS,
            )}
          >
            <span />
            <span>{t('settings.types.perYear')}</span>
            <span>{t('settings.types.carryOverShort')}</span>
            <span>{t('settings.types.approval')}</span>
          </div>
          <ul className="divide-y divide-border" aria-label={t('settings.types.title')}>
            {active.map((type) => (
              <TypeRow key={type.id} type={type} onEdit={() => show(type)} />
            ))}
          </ul>
          {inactive.length > 0 && (
            <>
              <h3 className="border-t border-border pt-5 text-sm font-semibold">
                {t('settings.types.inactive')}
              </h3>
              <ul className="divide-y divide-border" aria-label={t('settings.types.inactive')}>
                {inactive.map((type) => (
                  <TypeRow key={type.id} type={type} onEdit={() => show(type)} />
                ))}
              </ul>
            </>
          )}
        </div>
      )}

      <Modal
        open={dialog.open}
        onClose={close}
        title={
          dialog.type
            ? t('settings.types.editNamed', { name: typeName(dialog.type) })
            : t('settings.types.addTitle')
        }
      >
        <TypeForm
          key={dialog.stamp}
          type={dialog.type}
          onCancel={close}
          onSaved={() => {
            close();
            setToast(Date.now());
          }}
        />
      </Modal>
      <BottomToast
        message={toast === null ? null : t('settings.types.saved')}
        stamp={toast ?? 0}
        dismissLabel={t('form.dismiss')}
        onDismiss={() => setToast(null)}
      />
    </Card>
  );
}

function TypeRow({ type, onEdit }: { type: LeaveType; onEdit: () => void }) {
  const { t, i18n } = useTranslation('leave');
  const language = i18n.resolvedLanguage ?? 'en';
  const name = useTypeName()(type);
  const days = (value: number) =>
    t('days', { count: value, formattedCount: formatNumber(value, language) });
  const origin = type.key
    ? t(type.isSick ? 'settings.types.systemSick' : 'settings.types.system')
    : type.isSick
      ? t('settings.types.sickNote')
      : null;
  const facts = [
    {
      term: t('settings.types.perYear'),
      value: type.tracksBalance ? days(type.allowanceDays ?? 0) : t('settings.types.noLimit'),
    },
    {
      term: t('settings.types.carryOverShort'),
      value:
        type.tracksBalance && type.carryOverMaxDays
          ? days(type.carryOverMaxDays)
          : t('settings.types.none'),
    },
    {
      term: t('settings.types.approval'),
      value: t(type.requiresApproval ? 'settings.types.needed' : 'settings.types.automatic'),
    },
  ];

  return (
    <li
      className={cn(
        'grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-3 py-3',
        COLUMNS,
      )}
    >
      <div className="flex min-w-0 items-start gap-3">
        <span
          aria-hidden="true"
          className={cn(
            'mt-1.5 size-3 shrink-0 rounded-full',
            type.isActive ? COLOR_DOT[type.color] : 'border-2 border-muted-foreground',
          )}
        />
        <div className="min-w-0">
          <p className="break-words font-medium">{name}</p>
          {origin && <p className="text-xs text-muted-foreground">{origin}</p>}
        </div>
      </div>
      <Button
        variant="secondary"
        aria-haspopup="dialog"
        aria-label={t('settings.types.editNamed', { name })}
        className="lg:order-last lg:justify-self-end"
        onClick={onEdit}
      >
        {t('settings.types.edit')}
      </Button>
      <dl className="col-span-2 grid grid-cols-3 gap-3 text-sm lg:contents">
        {facts.map((fact) => (
          <div key={fact.term} className="min-w-0">
            <dt className="text-xs text-muted-foreground lg:sr-only">{fact.term}</dt>
            <dd className="break-words tabular-nums">{fact.value}</dd>
          </div>
        ))}
      </dl>
    </li>
  );
}

function TypeForm({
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
