import { Inbox } from 'lucide-react';
import { useLeaveRequests } from '@/api/leave/get-leave-requests';
import { paths } from '@/config/paths';
import { Rows, Row, Muted } from '@/features/dashboard/components/ui';
import { formatDay, formatNumber } from '@/utils/format';
import { useLang, Card, State } from './widget-parts';

export function ApprovalsCard() {
  const { t, language } = useLang();
  const query = useLeaveRequests({ status: 'pending', approvable: true, page: 1, pageSize: 4 });
  return (
    <Card id="approvals" icon={Inbox} to={paths.leave.getHref({ tab: 'approvals' })}>
      <State query={query}>
        {query.data?.items.length ? (
          <Rows>
            {query.data.items.map((r) => (
              <Row
                key={r.id}
                title={`${r.employee.firstName} ${r.employee.lastName}`}
                detail={`${formatDay(r.startDate, language)} – ${formatDay(r.endDate, language)}`}
                aside={t('widgets.approvals.days', {
                  count: r.days,
                  days: formatNumber(r.days, language),
                })}
              />
            ))}
          </Rows>
        ) : (
          <Muted>{t('widgets.approvals.empty')}</Muted>
        )}
      </State>
    </Card>
  );
}
