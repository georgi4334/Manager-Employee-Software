import type { ChecklistQuery } from '@intime/contracts';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { LateBadge } from '@/components/ui/late-badge';
import { Modal } from '@/components/ui/modal';
import { Select } from '@/components/ui/select';
import { initials } from '@/components/ui/tiles';
import { BottomToast } from '@/components/ui/toast';
import { paths } from '@/config/paths';
import { useItemDialog } from '@/hooks/use-item-dialog';
import { usePermission } from '@/lib/authorization';
import { formatDay } from '@/utils/format';
import { useChecklists, PAGE_SIZE } from '../api/get-checklists';
import { useChecklistErrors } from '../hooks/use-checklist-errors';
import { Loading, Empty } from './list-states';
import { StartForm } from './start-form';
import { KindPill, StatusPill, ChecklistProgress } from './ui';

// ----- People ------------------------------------------------------------------------------------

export function PeopleTab() {
  const { t, i18n } = useTranslation('checklists');
  const language = i18n.resolvedLanguage ?? 'en';
  const errors = useChecklistErrors();
  const canStart = usePermission('checklist.manage');
  const [kind, setKind] = useState<ChecklistQuery['kind']>('all');
  const [status, setStatus] = useState<ChecklistQuery['status']>('open');
  const starting = useItemDialog();
  const [toast, setToast] = useState<{ text: string; stamp: number } | null>(null);
  const [page, setPage] = useState(1);
  const query = useChecklists({ kind, status, page });
  const pages = query.data ? Math.max(1, Math.ceil(query.data.total / PAGE_SIZE)) : 1;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-40 flex-1 sm:flex-none">
          <Field label={t('filters.kind')}>
            {(p) => (
              <Select
                {...p}
                value={kind}
                onChange={(e) => {
                  setKind(e.target.value as typeof kind);
                  setPage(1);
                }}
              >
                <option value="all">{t('filters.all')}</option>
                <option value="onboarding">{t('kind.onboarding')}</option>
                <option value="offboarding">{t('kind.offboarding')}</option>
              </Select>
            )}
          </Field>
        </div>
        <div className="min-w-40 flex-1 sm:flex-none">
          <Field label={t('filters.status')}>
            {(p) => (
              <Select
                {...p}
                value={status}
                onChange={(e) => {
                  setStatus(e.target.value as typeof status);
                  setPage(1);
                }}
              >
                <option value="open">{t('status.open')}</option>
                <option value="done">{t('status.done')}</option>
                <option value="cancelled">{t('status.cancelled')}</option>
                <option value="all">{t('filters.all')}</option>
              </Select>
            )}
          </Field>
        </div>
        {canStart && (
          <Button
            className="w-full sm:ml-auto sm:w-auto"
            aria-haspopup="dialog"
            onClick={() => starting.show()}
          >
            <Plus className="size-4" aria-hidden="true" />
            {t('people.start')}
          </Button>
        )}
      </div>
      <Modal open={starting.open} onClose={starting.close} title={t('people.start')}>
        <StartForm
          key={starting.stamp}
          onCancel={starting.close}
          onStarted={(name) => {
            starting.close();
            setToast({ text: t('people.started', { name }), stamp: Date.now() });
          }}
        />
      </Modal>
      <BottomToast
        message={toast?.text ?? null}
        stamp={toast?.stamp ?? 0}
        dismissLabel={t('dismiss')}
        onDismiss={() => setToast(null)}
      />
      {query.isPending ? (
        <Loading />
      ) : query.isError ? (
        <Alert tone="danger">{errors.apiError(query.error)}</Alert>
      ) : query.data.items.length === 0 ? (
        <Empty text={t('people.empty')} />
      ) : (
        <ul aria-label={t('tabs.people')} className="grid gap-3 sm:grid-cols-2">
          {query.data.items.map((c) => {
            return (
              <li key={c.id} className="relative space-y-3 rounded-xl glass glass-hover p-4">
                <div className="flex items-start gap-3">
                  <span
                    aria-hidden="true"
                    className="grid size-10 shrink-0 place-items-center rounded-full bg-accent text-sm font-semibold text-accent-foreground"
                  >
                    {initials(c.employee.firstName, c.employee.lastName)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <Link
                      to={paths.checklists.detail.getHref(c.id)}
                      className="break-words font-semibold after:absolute after:inset-0 after:content-['']"
                    >
                      {c.employee.firstName} {c.employee.lastName}
                    </Link>
                    <p className="break-words text-sm text-muted-foreground">
                      {c.name} ·{' '}
                      {t(`anchor.${c.kind}`, { date: formatDay(c.anchorDate, language) })}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <KindPill kind={c.kind} />
                  <StatusPill status={c.status} />
                  {c.overdue > 0 && <LateBadge>{t('overdue', { count: c.overdue })}</LateBadge>}
                </div>
                <ChecklistProgress checklist={c} />
              </li>
            );
          })}
        </ul>
      )}
      {pages > 1 && (
        <nav className="flex items-center justify-between gap-2" aria-label={t('pagination')}>
          <Button variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            {t('previous')}
          </Button>
          <span className="text-sm text-muted-foreground">{t('page', { page, pages })}</span>
          <Button variant="secondary" disabled={page >= pages} onClick={() => setPage(page + 1)}>
            {t('next')}
          </Button>
        </nav>
      )}
    </div>
  );
}
