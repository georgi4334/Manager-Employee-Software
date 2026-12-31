import type { ChecklistDetail, ChecklistItem } from '@intime/contracts';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { useToday } from '@/hooks/use-today';
import { useDeleteItem } from '../api/delete-item';
import { useTickItem } from '../api/tick-item';
import { useChecklistErrors } from '../hooks/use-checklist-errors';
import { StepRow } from './step-row';

/** The steps by due date; ticking one is said aloud. */
export function ChecklistSteps({
  checklist,
  onEdit,
}: {
  checklist: ChecklistDetail;
  onEdit: (item: ChecklistItem) => void;
}) {
  const { t, i18n } = useTranslation('checklists');
  const language = i18n.resolvedLanguage ?? 'en';
  const errors = useChecklistErrors();
  const today = useToday();
  const tick = useTickItem();
  const remove = useDeleteItem(checklist.id);
  const [said, setSaid] = useState('');
  const items = [...checklist.items].sort(
    (a, b) => a.dueDate.localeCompare(b.dueDate) || a.title.localeCompare(b.title),
  );

  return (
    <section aria-labelledby="checklist-steps" className="space-y-2">
      <h2 id="checklist-steps" className="text-base font-semibold">
        {t('detail.items')}
      </h2>
      <p className="sr-only" role="status" aria-live="polite">
        {said}
      </p>
      {(tick.isError || remove.isError) && (
        <Alert tone="danger">{errors.apiError(tick.error ?? remove.error)}</Alert>
      )}
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('detail.empty')}</p>
      ) : (
        <ul aria-labelledby="checklist-steps" className="divide-y divide-border rounded-xl glass">
          {items.map((item) => (
            <StepRow
              key={item.id}
              item={item}
              language={language}
              today={today}
              manage={checklist.canManage}
              busy={tick.isPending || remove.isPending}
              onTick={() =>
                tick.mutate(
                  { checklistId: checklist.id, itemId: item.id, done: !item.done },
                  {
                    onSuccess: () =>
                      setSaid(t(item.done ? 'unticked' : 'ticked', { title: item.title })),
                  },
                )
              }
              onEdit={() => onEdit(item)}
              onRemove={() => remove.mutate(item.id)}
            />
          ))}
        </ul>
      )}
    </section>
  );
}
