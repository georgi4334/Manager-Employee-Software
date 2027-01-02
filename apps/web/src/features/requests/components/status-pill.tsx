import type { RequestStatus } from '@intime/contracts';
import { useTranslation } from 'react-i18next';
import { cn } from '@/utils/cn';
import { STATUS_STYLE } from '../utils/kinds';

export function StatusPill({ status }: { status: RequestStatus }) {
  const { t } = useTranslation('requests');
  const { icon: Icon, pill } = STATUS_STYLE[status];
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold',
        pill,
      )}
    >
      <Icon className="size-3.5 shrink-0" aria-hidden="true" />
      {t(`status.${status}`)}
    </span>
  );
}
