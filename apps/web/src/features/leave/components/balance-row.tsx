import type { LeaveBalance, LeaveType } from '@intime/contracts';
import { useTranslation } from 'react-i18next';
import { cn } from '@/utils/cn';
import { formatNumber } from '@/utils/format';
import { useTypeName } from '../utils/names';

/** One leave type: its name and what is used on the left, the days left on the right, a slim bar below. */
export function BalanceRow({
  balance,
  type,
}: {
  balance: LeaveBalance;
  type: LeaveType | undefined;
}) {
  const { t, i18n } = useTranslation('leave');
  const language = i18n.resolvedLanguage ?? 'en';
  const typeName = useTypeName();
  const n = (value: number) => formatNumber(value, language);
  const total = balance.entitled + balance.carriedOver + balance.adjustment;
  const used = total > 0 ? Math.min(100, (balance.used / total) * 100) : 0;
  const pending = total > 0 ? Math.min(100 - used, (balance.pending / total) * 100) : 0;
  const figures = [
    ['entitled', balance.entitled, null],
    ['carriedOver', balance.carriedOver, null],
    ['adjustment', balance.adjustment, null],
    ['used', balance.used, 'bg-info'],
    ['pending', balance.pending, 'bg-warning'],
  ] as const;

  return (
    <div className="space-y-3 py-4 first:pt-0 last:pb-0">
      <div className="flex items-end justify-between gap-4">
        <div className="min-w-0">
          <h3 className="break-words font-semibold">{type ? typeName(type) : ''}</h3>
          <p className="text-sm text-muted-foreground">
            {t('balance.usedOf', { count: total, used: n(balance.used), total: n(total) })}
          </p>
        </div>
        <p className="flex shrink-0 items-baseline gap-1.5">
          <span className="text-3xl font-semibold leading-none tabular-nums">
            {n(balance.remaining)}
          </span>{' '}
          <span className="text-sm text-muted-foreground">
            {t('balance.daysLeft', { count: balance.remaining })}
          </span>
        </p>
      </div>
      {total > 0 && (
        <div
          aria-hidden="true"
          className="flex h-2 gap-0.5 overflow-hidden rounded-full bg-foreground/10"
        >
          {used > 0 && <span className="bg-info" style={{ width: `${used}%` }} />}
          {pending > 0 && <span className="bg-warning" style={{ width: `${pending}%` }} />}
        </div>
      )}
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-5">
        {figures.map(([key, value, dot]) => (
          <div key={key}>
            <dt className="flex items-center gap-1.5 text-muted-foreground">
              {dot && <span aria-hidden="true" className={cn('size-2 rounded-full', dot)} />}
              {t(`balance.${key}`)}
            </dt>
            <dd className="font-medium tabular-nums">{n(value)}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
