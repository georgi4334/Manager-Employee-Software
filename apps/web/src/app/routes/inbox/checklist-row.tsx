import { Check } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import type { InboxItem } from '@/app/inbox/use-inbox';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { LateBadge } from '@/components/ui/late-badge';
import { initials } from '@/components/ui/tiles';
import { paths } from '@/config/paths';
import { useTickItem } from '@/features/checklists/api/tick-item';
import { useMessages } from '@/hooks/use-messages';
import { useToday } from '@/hooks/use-today';
import { formatDay } from '@/utils/format';
import { nameOf } from './kinds';
import { Shell } from './row';

export function ChecklistRow({
  item,
  onDone,
}: {
  item: Extract<InboxItem, { kind: 'checklist' }>;
  onDone: (text: string) => void;
}) {
  const { t, i18n } = useTranslation('inbox');
  const language = i18n.resolvedLanguage ?? 'en';
  const messages = useMessages();
  const tick = useTickItem();
  const { step } = item;
  const who = step.checklist.employee;
  const name = nameOf(who);
  const today = useToday();
  return (
    <Shell
      who={initials(who.firstName, who.lastName)}
      title={step.title}
      meta={t(`checklist.meta.${step.checklist.kind}`, {
        name,
        date: formatDay(step.dueDate, language),
      })}
      age={step.dueDate < today ? <LateBadge /> : null}
      actions={
        <>
          <Button
            disabled={tick.isPending}
            aria-label={t('checklist.doneOf', { title: step.title })}
            onClick={() =>
              tick.mutate(
                { checklistId: step.checklist.id, itemId: step.id, done: true },
                { onSuccess: () => onDone(t('done.ticked', { title: step.title })) },
              )
            }
          >
            <Check className="size-4" aria-hidden="true" />
            {t('checklist.done')}
          </Button>
          <Button asChild variant="secondary">
            <Link to={paths.checklists.detail.getHref(step.checklist.id)}>
              {t('checklist.open')}
            </Link>
          </Button>
        </>
      }
      error={tick.error && <Alert tone="danger">{messages.apiError(tick.error)}</Alert>}
    />
  );
}
