import { formatDuration } from '@intime/contracts';
import { Check } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { InboxItem } from '@/app/inbox/use-inbox';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { initials } from '@/components/ui/tiles';
import { useDecideTimesheet } from '@/features/time/api/decide-timesheet';
import { useMessages } from '@/hooks/use-messages';
import { formatDay } from '@/utils/format';
import { nameOf } from './kinds';
import { Shell, Age } from './row';
import { SelectBox } from './select-box';

export function SheetRow({
  item,
  selected,
  onToggle,
  onDone,
}: {
  item: Extract<InboxItem, { kind: 'timesheet' }>;
  selected: boolean;
  onToggle: () => void;
  onDone: (text: string) => void;
}) {
  const { t, i18n } = useTranslation('inbox');
  const language = i18n.resolvedLanguage ?? 'en';
  const messages = useMessages();
  const decide = useDecideTimesheet();
  const { sheet } = item;
  const name = nameOf(sheet.employee);
  return (
    <Shell
      who={initials(sheet.employee.firstName, sheet.employee.lastName)}
      select={<SelectBox label={t('select', { name })} checked={selected} onChange={onToggle} />}
      title={t('timesheet.title', {
        name,
        week: formatDay(sheet.weekStart, language, { day: 'numeric', month: 'short' }),
      })}
      meta={t('timesheet.meta', { hours: formatDuration(sheet.totalMinutes) })}
      age={<Age since={sheet.submittedAt} />}
      actions={
        <>
          <Button
            disabled={decide.isPending}
            aria-label={t('timesheet.approve', { name })}
            onClick={() =>
              decide.mutate(
                { id: sheet.id, action: 'approve' },
                { onSuccess: () => onDone(t('done.approved', { name })) },
              )
            }
          >
            <Check className="size-4" aria-hidden="true" />
            {t('approve')}
          </Button>
          <Button
            variant="secondary"
            disabled={decide.isPending}
            aria-label={t('timesheet.reject', { name })}
            onClick={() =>
              decide.mutate(
                { id: sheet.id, action: 'reject' },
                { onSuccess: () => onDone(t('done.rejected', { name })) },
              )
            }
          >
            {t('reject')}
          </Button>
        </>
      }
      error={decide.error && <Alert tone="danger">{messages.apiError(decide.error)}</Alert>}
    />
  );
}
