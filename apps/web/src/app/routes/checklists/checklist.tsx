import type { ChecklistItem } from '@intime/contracts';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { BackLink } from '@/components/ui/back-link';
import { Modal } from '@/components/ui/modal';
import { SkeletonCard, SkeletonGroup } from '@/components/ui/skeleton';
import { BottomToast } from '@/components/ui/toast';
import { paths } from '@/config/paths';
import { useChecklist } from '@/features/checklists/api/get-checklist';
import { CancelDialog } from '@/features/checklists/components/cancel-dialog';
import { ChecklistHeader } from '@/features/checklists/components/checklist-header';
import { ChecklistSteps } from '@/features/checklists/components/checklist-steps';
import { ItemForm } from '@/features/checklists/components/item-form';
import { useChecklistErrors } from '@/features/checklists/hooks/use-checklist-errors';
import { useItemDialog } from '@/hooks/use-item-dialog';
import { isApiError } from '@/lib/api-error';

/** One checklist: the steps by due date, ticked by whoever does them (docs/adr/0040-onboarding-checklists.md). */
export default function ChecklistDetailPage() {
  const { id = '' } = useParams();
  const { t } = useTranslation('checklists');
  const errors = useChecklistErrors();
  const query = useChecklist(id);
  const step = useItemDialog<ChecklistItem>();
  const [cancelling, setCancelling] = useState(false);
  const [toast, setToast] = useState<{ text: string; stamp: number } | null>(null);

  if (query.isPending)
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <BackLink to={paths.checklists.list.getHref()}>{t('detail.back')}</BackLink>
        <SkeletonGroup label={t('loading')}>
          <SkeletonCard rows={5} />
        </SkeletonGroup>
      </div>
    );
  if (query.isError)
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <BackLink to={paths.checklists.list.getHref()}>{t('detail.back')}</BackLink>
        {isApiError(query.error, 'NOT_FOUND') ? (
          <>
            <h1 className="text-2xl font-semibold">{t('detail.notFoundTitle')}</h1>
            <p className="text-sm text-muted-foreground">{t('detail.notFoundText')}</p>
          </>
        ) : (
          <Alert tone="danger">{errors.apiError(query.error)}</Alert>
        )}
      </div>
    );
  const checklist = query.data;
  const name = `${checklist.employee.firstName} ${checklist.employee.lastName}`;
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <BackLink to={paths.checklists.list.getHref()}>{t('detail.back')}</BackLink>
      <ChecklistHeader
        checklist={checklist}
        name={name}
        onAdd={() => step.show()}
        onCancel={() => setCancelling(true)}
      />
      <ChecklistSteps checklist={checklist} onEdit={step.show} />
      <Modal
        open={step.open}
        onClose={step.close}
        title={t(step.item ? 'detail.editTitle' : 'detail.add')}
        subtitle={step.item?.title ?? name}
      >
        <ItemForm
          key={step.stamp}
          checklistId={checklist.id}
          item={step.item}
          onCancel={step.close}
          onSaved={(title) => {
            step.close();
            setToast({
              text: t(step.item ? 'detail.saved' : 'detail.added', { title }),
              stamp: Date.now(),
            });
          }}
        />
      </Modal>
      <CancelDialog
        open={cancelling}
        checklistId={checklist.id}
        subtitle={name}
        onClose={() => setCancelling(false)}
      />
      <BottomToast
        message={toast?.text ?? null}
        stamp={toast?.stamp ?? 0}
        dismissLabel={t('dismiss')}
        onDismiss={() => setToast(null)}
      />
    </div>
  );
}
