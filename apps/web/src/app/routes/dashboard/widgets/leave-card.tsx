import { CalendarOff } from 'lucide-react';
import { useOwnEmployee } from '@/api/employees/get-own-employee';
import { paths } from '@/config/paths';
import { Muted, Rows, Row } from '@/features/dashboard/components/ui';
import { useBalances } from '@/features/leave/api/get-balances';
import { useLeaveTypes } from '@/features/leave/api/get-leave-types';
import { useTypeName } from '@/features/leave/utils/names';
import { useToday } from '@/hooks/use-today';
import { formatNumber } from '@/utils/format';
import { useLang, Card, State } from './widget-parts';

export function LeaveCard() {
  const { t, language } = useLang();
  const today = useToday();
  const own = useOwnEmployee();
  const balances = useBalances(own.data?.id, Number(today.slice(0, 4)), Boolean(own.data));
  const types = useLeaveTypes();
  const typeName = useTypeName();
  const byId = new Map((types.data ?? []).map((ty) => [ty.id, ty]));
  return (
    <Card id="leave" icon={CalendarOff} to={paths.leave.getHref()}>
      <State query={own.data ? balances : own}>
        {(balances.data?.balances ?? []).length === 0 ? (
          <Muted>{t('widgets.leave.empty')}</Muted>
        ) : (
          <Rows>
            {(balances.data?.balances ?? []).map((b) => {
              const type = byId.get(b.leaveTypeId);
              return (
                <Row
                  key={b.leaveTypeId}
                  title={type ? typeName(type) : '—'}
                  aside={t('widgets.leave.left', {
                    count: b.remaining,
                    days: formatNumber(b.remaining, language),
                  })}
                />
              );
            })}
          </Rows>
        )}
      </State>
    </Card>
  );
}
