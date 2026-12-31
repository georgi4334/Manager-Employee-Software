import type { LeaveType } from '@intime/contracts';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { cn } from '@/utils/cn';
import { formatNumber } from '@/utils/format';
import { COLOR_DOT } from '../utils/colors';
import { useTypeName } from '../utils/names';
import { TYPE_COLUMNS } from './type-columns';

/** One leave type with its rules. */
export function TypeRow({ type, onEdit }: { type: LeaveType; onEdit: () => void }) {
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
        TYPE_COLUMNS,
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
