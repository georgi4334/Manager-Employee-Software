import type { LeaveType } from '@intime/contracts';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { Modal } from '@/components/ui/modal';
import { Skeleton, SkeletonGroup } from '@/components/ui/skeleton';
import { BottomToast } from '@/components/ui/toast';
import { cn } from '@/utils/cn';
import { useLeaveTypes } from '../api/get-leave-types';
import { useLeaveErrors } from '../hooks/use-leave-errors';
import { useTypeName } from '../utils/names';
import { TYPE_COLUMNS } from './type-columns';
import { TypeForm } from './type-form';
import { TypeRow } from './type-row';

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
              TYPE_COLUMNS,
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
