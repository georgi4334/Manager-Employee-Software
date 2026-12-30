import type { ChecklistDetail, ChecklistItem } from '@intime/contracts';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { BackLink } from '@/components/ui/back-link';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmployeeAvatar } from '@/components/ui/employee-avatar';
import { LateBadge } from '@/components/ui/late-badge';
import { Modal } from '@/components/ui/modal';
import { SkeletonCard, SkeletonGroup } from '@/components/ui/skeleton';
import { BottomToast } from '@/components/ui/toast';
import { paths } from '@/config/paths';
import { useDeleteItem } from '@/features/checklists/api/delete-item';
import { useChecklist } from '@/features/checklists/api/get-checklist';
import { useTickItem } from '@/features/checklists/api/tick-item';
import { CancelDialog } from '@/features/checklists/components/cancel-dialog';
import { ItemForm } from '@/features/checklists/components/item-form';
import {
  ChecklistProgress,
  DueBadge,
  DueTile,
  KindPill,
  StatusPill,
  TickButton,
} from '@/features/checklists/components/ui';
import { useChecklistErrors } from '@/features/checklists/hooks/use-checklist-errors';
import { useItemDialog } from '@/hooks/use-item-dialog';
import { useToday } from '@/hooks/use-today';
import { isApiError } from '@/lib/api-error';
import { cn } from '@/utils/cn';
import { formatDate, formatDay } from '@/utils/format';

/** One checklist: the steps by due date, ticked by whoever does them (docs/adr/0040-onboarding-checklists.md). */
export default function ChecklistDetailPage() {
  const { id = '' } = useParams();
  const { t } = useTranslation('checklists');
  const errors = useChecklistErrors();
  const query = useChecklist(id);
  const step = useItemDialog<ChecklistItem>();
  const [cancelling, setCancelling] = useState(false);
  const [toast, setToast] = useState<{ text: string; stamp: number } | null>(null);

  if (query.isPending)
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <BackLink to={paths.checklists.list.getHref()}>{t('detail.back')}</BackLink>
        <SkeletonGroup label={t('loading')}>
          <SkeletonCard rows={5} />
        </SkeletonGroup>
      </div>
    );
  if (query.isError)
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <BackLink to={paths.checklists.list.getHref()}>{t('detail.back')}</BackLink>
        {isApiError(query.error, 'NOT_FOUND') ? (
          <>
            <h1 className="text-2xl font-semibold">{t('detail.notFoundTitle')}</h1>
            <p className="text-sm text-muted-foreground">{t('detail.notFoundText')}</p>
          </>
        ) : (
          <Alert tone="danger">{errors.apiError(query.error)}</Alert>
        )}
      </div>
    );
  const checklist = query.data;
  const name = `${checklist.employee.firstName} ${checklist.employee.lastName}`;
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <BackLink to={paths.checklists.list.getHref()}>{t('detail.back')}</BackLink>
      <Header
        checklist={checklist}
        name={name}
        onAdd={() => step.show()}
        onCancel={() => setCancelling(true)}
      />
      <Steps checklist={checklist} onEdit={step.show} />
      <Modal
        open={step.open}
        onClose={step.close}
        title={t(step.item ? 'detail.editTitle' : 'detail.add')}
        subtitle={step.item?.title ?? name}
      >
        <ItemForm
          key={step.stamp}
          checklistId={checklist.id}
          item={step.item}
          onCancel={step.close}
          onSaved={(title) => {
            step.close();
            setToast({
              text: t(step.item ? 'detail.saved' : 'detail.added', { title }),
              stamp: Date.now(),
            });
          }}
        />
      </Modal>
      <CancelDialog
        open={cancelling}
        checklistId={checklist.id}
        subtitle={name}
        onClose={() => setCancelling(false)}
      />
      <BottomToast
        message={toast?.text ?? null}
        stamp={toast?.stamp ?? 0}
        dismissLabel={t('dismiss')}
        onDismiss={() => setToast(null)}
      />
    </div>
  );
}

/** Who and what it is about, how far it is, and what may be done with it. */
function Header({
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

function Steps({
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

function StepRow({
  item,
  language,
  today,
  manage,
  busy,
  onTick,
  onEdit,
  onRemove,
}: {
  item: ChecklistItem;
  language: string;
  today: string;
  manage: boolean;
  busy: boolean;
  onTick: () => void;
  onEdit: () => void;
  onRemove: () => void;
}) {
  const { t } = useTranslation('checklists');
  const who = item.assignee ? `${item.assignee.firstName} ${item.assignee.lastName}` : t('hrGroup');
  return (
    <li className="flex items-start gap-2 p-3 sm:gap-3 sm:p-4">
      <TickButton
        title={item.title}
        done={item.done}
        disabled={busy || !item.canTick}
        onToggle={onTick}
        className="mt-1.5"
      />
      <DueTile item={item} today={today} />
      <div className="min-w-0 flex-1 space-y-1 sm:flex sm:items-start sm:justify-between sm:gap-3 sm:space-y-0">
        <div className="min-w-0 space-y-0.5">
          <p
            className={cn(
              'break-words font-semibold leading-snug',
              item.done && 'text-muted-foreground line-through',
            )}
          >
            {item.title}
          </p>
          {item.description && (
            <p className="break-words text-sm text-muted-foreground">{item.description}</p>
          )}
          <p className="break-words text-sm text-muted-foreground">
            {t(`responsible.${item.responsible}`)} · {who} ·{' '}
            {t('due', { date: formatDay(item.dueDate, language) })}
          </p>
          {item.done && item.doneAt && (
            <p className="text-xs text-muted-foreground">
              {item.doneBy
                ? t('detail.doneBy', {
                    name: `${item.doneBy.firstName} ${item.doneBy.lastName}`,
                    date: formatDate(item.doneAt, language),
                  })
                : t('detail.doneOn', { date: formatDate(item.doneAt, language) })}
            </p>
          )}
        </div>
        <div className="flex shrink-0 items-center justify-between gap-1 sm:flex-col sm:items-end">
          <DueBadge item={item} today={today} />
          {manage && (
            <div className="flex">
              <Button
                variant="ghost"
                size="icon"
                aria-haspopup="dialog"
                aria-label={t('detail.edit', { title: item.title })}
                onClick={onEdit}
              >
                <Pencil className="size-4" aria-hidden="true" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                aria-label={t('detail.remove', { title: item.title })}
                disabled={busy}
                onClick={onRemove}
              >
                <Trash2 className="size-4" aria-hidden="true" />
              </Button>
            </div>
          )}
        </div>
      </div>
    </li>
  );
}
