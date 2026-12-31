import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Card, CardTitle } from '@/components/ui/card';
import { YearNav } from '@/components/ui/year-nav';
import { useBalances } from '../api/get-balances';
import { useLeaveTypes } from '../api/get-leave-types';
import { BalanceRow } from './balance-row';

/** The person's own balances of a year, one row per leave type. */
export function BalanceCards({ currentYear }: { currentYear: number }) {
  const { t } = useTranslation('leave');
  const types = useLeaveTypes();
  const [year, setYear] = useState(currentYear);
  const balances = useBalances(undefined, year);
  const typeOf = useMemo(
    () => new Map((types.data ?? []).map((type) => [type.id, type])),
    [types.data],
  );

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <CardTitle className="text-lg">{t('balance.title')}</CardTitle>
        <YearNav
          year={year}
          onChange={setYear}
          label={t('balance.year')}
          previousLabel={t('balance.previousYear')}
          nextLabel={t('balance.nextYear')}
        />
      </div>
      {balances.isPending && (
        <p role="status" className="text-sm text-muted-foreground">
          {t('loading')}
        </p>
      )}
      {balances.data && balances.data.balances.length === 0 && (
        <p className="text-sm text-muted-foreground">{t('balance.empty')}</p>
      )}
      {balances.data && balances.data.balances.length > 0 && (
        <div className="divide-y divide-border">
          {balances.data.balances.map((balance) => (
            <BalanceRow
              key={balance.leaveTypeId}
              balance={balance}
              type={typeOf.get(balance.leaveTypeId)}
            />
          ))}
        </div>
      )}
    </Card>
  );
}
