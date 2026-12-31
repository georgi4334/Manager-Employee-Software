import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useOwnEmployee } from '@/api/employees/get-own-employee';
import { Alert } from '@/components/ui/alert';
import { Modal } from '@/components/ui/modal';
import { BottomToast } from '@/components/ui/toast';
import { isApiError } from '@/lib/api-error';
import { BalanceCards } from './balance-cards';
import { MyRequests } from './my-requests';
import { RequestForm } from './request-form';

export function MyLeaveTab({ currentYear }: { currentYear: number }) {
  const { t } = useTranslation(['leave', 'common']);
  const own = useOwnEmployee();
  if (own.isPending) {
    return (
      <p role="status" className="text-sm text-muted-foreground">
        {t('loading')}
      </p>
    );
  }
  if (own.isError) {
    return isApiError(own.error, 'NOT_FOUND') ? (
      <Alert tone="info">{t('noRecord')}</Alert>
    ) : (
      <Alert tone="danger">{t('common:connectionProblemText')}</Alert>
    );
  }
  return <MyLeaveContent currentYear={currentYear} employeeId={own.data.id} />;
}

function MyLeaveContent({ currentYear, employeeId }: { currentYear: number; employeeId: string }) {
  const { t } = useTranslation('leave');
  const [open, setOpen] = useState(false);
  const [toast, setToast] = useState<{ text: string; stamp: number } | null>(null);
  return (
    <div className="space-y-6">
      <BalanceCards currentYear={currentYear} />
      <MyRequests employeeId={employeeId} onRequest={() => setOpen(true)} />
      <Modal open={open} onClose={() => setOpen(false)} title={t('form.title')}>
        <RequestForm
          onSent={(text) => {
            setOpen(false);
            setToast({ text, stamp: Date.now() });
          }}
        />
      </Modal>
      <BottomToast
        message={toast?.text ?? null}
        stamp={toast?.stamp ?? 0}
        dismissLabel={t('form.dismiss')}
        onDismiss={() => setToast(null)}
      />
    </div>
  );
}
