import { Check } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { InboxItem } from '@/app/inbox/use-inbox';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { initials } from '@/components/ui/tiles';
import { useDecideRequest } from '@/features/leave/api/decide-request';
import { useTypeName } from '@/features/leave/utils/names';
import { useMessages } from '@/hooks/use-messages';
import { formatDay, formatNumber } from '@/utils/format';
import { nameOf } from './kinds';
import { Shell, Age } from './row';
import { SelectBox } from './select-box';

export function LeaveRow({
  item,
  selected,
  onToggle,
  onDone,
}: {
  item: Extract<InboxItem, { kind: 'leave' }>;
  selected: boolean;
  onToggle: () => void;
  onDone: (text: string) => void;
}) {
  const { t, i18n } = useTranslation('inbox');
  const language = i18n.resolvedLanguage ?? 'en';
  const messages = useMessages();
  const typeName = useTypeName();
  const approve = useDecideRequest('approve');
  const reject = useDecideRequest('reject');
  const { request } = item;
  const name = nameOf(request.employee);
  const range =
    request.startDate === request.endDate
      ? formatDay(request.startDate, language, { weekday: 'short', day: 'numeric', month: 'short' })
      : t('range', {
          from: formatDay(request.startDate, language, {
            weekday: 'short',
            day: 'numeric',
            month: 'short',
          }),
          to: formatDay(request.endDate, language, {
            weekday: 'short',
            day: 'numeric',
            month: 'short',
          }),
        });
  const busy = approve.isPending || reject.isPending;
  const error = approve.error ?? reject.error;
  return (
    <Shell
      who={initials(request.employee.firstName, request.employee.lastName)}
      select={<SelectBox label={t('select', { name })} checked={selected} onChange={onToggle} />}
      title={t('leave.title', {
        name,
        type:
          request.leaveType && !request.masked ? typeName(request.leaveType) : t('leave.absent'),
      })}
      meta={t('leave.meta', {
        range,
        days: formatNumber(request.days, language),
        count: request.days,
      })}
      age={<Age since={request.createdAt} />}
      actions={
        <>
          <Button
            disabled={busy}
            aria-label={t('leave.approve', { name })}
            onClick={() =>
              approve.mutate({ request }, { onSuccess: () => onDone(t('done.approved', { name })) })
            }
          >
            <Check className="size-4" aria-hidden="true" />
            {t('approve')}
          </Button>
          <Button
            variant="secondary"
            disabled={busy}
            aria-label={t('leave.reject', { name })}
            onClick={() =>
              reject.mutate({ request }, { onSuccess: () => onDone(t('done.rejected', { name })) })
            }
          >
            {t('reject')}
          </Button>
        </>
      }
      error={error && <Alert tone="danger">{messages.apiError(error)}</Alert>}
    />
  );
}
