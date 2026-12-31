import { CalendarPlus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useLeaveRequests } from '@/api/leave/get-leave-requests';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { usePermission } from '@/lib/authorization';
import { useLeaveErrors } from '../hooks/use-leave-errors';
import { RequestRow } from './request-row';

/** The person's own requests, newest first, with the button that asks for a new one. */
export function MyRequests({
  employeeId,
  onRequest,
}: {
  employeeId: string;
  onRequest: () => void;
}) {
  const { t } = useTranslation('leave');
  const errors = useLeaveErrors();
  const canView = usePermission('leave.view');
  const list = useLeaveRequests({ employeeId, page: 1, pageSize: 100 }, canView);
  const items = [...(list.data?.items ?? [])].sort((a, b) =>
    b.startDate.localeCompare(a.startDate),
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">{t('requests.mine')}</h2>
        <Button aria-haspopup="dialog" onClick={onRequest}>
          <CalendarPlus className="size-4" aria-hidden="true" />
          {t('form.title')}
        </Button>
      </div>
      {list.isPending && canView && (
        <p role="status" className="text-sm text-muted-foreground">
          {t('loading')}
        </p>
      )}
      {list.isError && <Alert tone="danger">{errors.apiError(list.error)}</Alert>}
      {list.data && items.length === 0 && (
        <Card>
          <p className="text-center text-sm text-muted-foreground">{t('requests.empty')}</p>
        </Card>
      )}
      {items.length > 0 && (
        <ul className="space-y-2" aria-label={t('requests.list')}>
          {items.map((request) => (
            <RequestRow key={request.id} request={request} cancel />
          ))}
        </ul>
      )}
    </div>
  );
}
