import type { ChecklistDetail } from '@intime/contracts';
import { Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmployeeAvatar } from '@/components/ui/employee-avatar';
import { LateBadge } from '@/components/ui/late-badge';
import { formatDate, formatDay } from '@/utils/format';
import { ChecklistProgress, KindPill, StatusPill } from './ui';

/** Who and what it is about, how far it is, and what may be done with it. */
export function ChecklistHeader({
  checklist: c,
  name,
  onAdd,
  onCancel,
}: {
  checklist: ChecklistDetail;
  name: string;
  onAdd: () => void;
  onCancel: () => void;
}) {
  const { t, i18n } = useTranslation('checklists');
  const language = i18n.resolvedLanguage ?? 'en';
  return (
    <Card className="space-y-4">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <EmployeeAvatar
            firstName={c.employee.firstName}
            lastName={c.employee.lastName}
            className="size-12 text-base"
          />
          <div className="min-w-0 space-y-1.5">
            <h1 className="break-words text-2xl font-semibold leading-tight">{name}</h1>
            <p className="break-words text-sm">
              {c.name} · {t(`anchor.${c.kind}`, { date: formatDay(c.anchorDate, language) })}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <KindPill kind={c.kind} />
              <StatusPill status={c.status} />
              {c.status === 'open' && c.overdue > 0 && (
                <LateBadge>{t('overdue', { count: c.overdue })}</LateBadge>
              )}
            </div>
          </div>
        </div>
        {c.canManage && (
          <div className="flex shrink-0 flex-wrap gap-2">
            <Button aria-haspopup="dialog" onClick={onAdd}>
              <Plus className="size-4" aria-hidden="true" />
              {t('detail.add')}
            </Button>
            {c.status === 'open' && (
              <Button variant="secondary" aria-haspopup="dialog" onClick={onCancel}>
                {t('detail.cancelChecklist')}
              </Button>
            )}
          </div>
        )}
      </div>
      <div className="border-t border-border pt-4">
        <ChecklistProgress checklist={c} />
      </div>
      {c.status === 'cancelled' && c.cancelledAt && (
        <Alert tone="info">
          {t('detail.cancelled', { date: formatDate(c.cancelledAt, language) })}
        </Alert>
      )}
      {c.status === 'done' && <Alert tone="success">{t('detail.completed')}</Alert>}
    </Card>
  );
}
