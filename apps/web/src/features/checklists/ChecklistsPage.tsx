import type { ChecklistQuery, MyChecklistItem } from '@intime/contracts';
import { ClipboardList, Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router';
import { usePermission } from '@/features/auth/permissions';
import { useVisibleSections } from '@/app/sections';
import { formatDay } from '@/shared/lib/format';
import { useItemDialog } from '@/shared/lib/use-item-dialog';
import { Alert } from '@/shared/ui/alert';
import { Button } from '@/shared/ui/button';
import { Card } from '@/shared/ui/card';
import { Field } from '@/shared/ui/field';
import { LateBadge } from '@/shared/ui/late-badge';
import { Modal } from '@/shared/ui/modal';
import { Select } from '@/shared/ui/select';
import { SkeletonCard, SkeletonGroup } from '@/shared/ui/skeleton';
import { TabContent, TabList } from '@/shared/ui/tabs';
import { Chip, initials } from '@/shared/ui/tiles';
import { BottomToast } from '@/shared/ui/toast';
import { PAGE_SIZE } from './api';
import { useChecklists, useMyItems, useTemplates, useTickItem } from './hooks';
import { StartForm } from './StartForm';
import { TemplateCard } from './TemplateCard';
import { TemplateForm } from './TemplateForm';
import {
  ChecklistProgress,
  DueBadge,
  DueTile,
  KindPill,
  StatusPill,
  TickButton,
  useToday,
} from './ui';
import { useChecklistErrors } from './use-checklist-errors';

type Tab = 'mine' | 'people' | 'templates';

/** Onboarding and offboarding checklists (docs/adr/0040-onboarding-checklists.md). */
export function ChecklistsPage() {
  const { t } = useTranslation('checklists');
  const [params, setParams] = useSearchParams();
  const tabs: Tab[] = useVisibleSections('/checklists');
  const tab: Tab = tabs.find((x) => x === params.get('tab')) ?? tabs[0] ?? 'mine';

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">{t('title')}</h1>
        <p className="text-sm text-muted-foreground">{t('intro')}</p>
      </div>
      {tabs.length > 1 && (
        <TabList
          mode="toggle"
          label={t('tabs.label')}
          tabs={tabs.map((name) => ({ name, label: t(`tabs.${name}`) }))}
          value={tab}
          onChange={(name) => {
            const next = new URLSearchParams(params);
            if (name === tabs[0]) next.delete('tab');
            else next.set('tab', name);
            setParams(next, { replace: true });
          }}
        />
      )}
      <TabContent value={tab}>
        {tab === 'mine' && <MineTab />}
        {tab === 'people' && <PeopleTab />}
        {tab === 'templates' && <TemplatesTab />}
      </TabContent>
    </div>
  );
}

// ----- My to-dos ---------------------------------------------------------------------------------

function MineTab() {
  const { t, i18n } = useTranslation('checklists');
  const language = i18n.resolvedLanguage ?? 'en';
  const errors = useChecklistErrors();
  const query = useMyItems();
  const tick = useTickItem();
  const today = useToday();
  const [said, setSaid] = useState('');

  if (query.isPending) return <Loading />;
  if (query.isError)
    return (
      <Alert tone="danger">
        {errors.apiError(query.error)}{' '}
        <button
          type="button"
          className="font-semibold underline"
          onClick={() => void query.refetch()}
        >
          {t('retry')}
        </button>
      </Alert>
    );
  const items = query.data.items;
  return (
    <div className="space-y-3">
      <p className="sr-only" role="status" aria-live="polite">
        {said}
      </p>
      {tick.isError && <Alert tone="danger">{errors.apiError(tick.error)}</Alert>}
      {items.length === 0 ? (
        <Empty text={t('mine.empty')} />
      ) : (
        <ul aria-label={t('tabs.mine')} className="space-y-3">
          {items.map((item) => (
            <MyItemRow
              key={item.id}
              item={item}
              today={today}
              language={language}
              busy={tick.isPending}
              onTick={() =>
                tick.mutate(
                  { checklistId: item.checklist.id, itemId: item.id, done: true },
                  { onSuccess: () => setSaid(t('ticked', { title: item.title })) },
                )
              }
            />
          ))}
        </ul>
      )}
    </div>
  );
}

function MyItemRow({
  item,
  today,
  language,
  busy,
  onTick,
}: {
  item: MyChecklistItem;
  today: string;
  language: string;
  busy: boolean;
  onTick: () => void;
}) {
  const { t } = useTranslation('checklists');
  const who = item.checklist.employee;
  return (
    <li className="relative flex items-start gap-2 rounded-xl glass glass-hover p-4 sm:gap-3 sm:px-5 sm:py-6">
      {/* Above the stretched link of the title, which makes the rest of the card open the checklist. */}
      <TickButton
        title={item.title}
        done={false}
        disabled={busy}
        onToggle={onTick}
        className="relative z-10 mt-1.5"
      />
      <DueTile item={item} today={today} />
      <div className="min-w-0 flex-1 space-y-2 sm:flex sm:items-start sm:justify-between sm:gap-3 sm:space-y-0">
        <div className="min-w-0 space-y-1">
          <Link
            to={`/checklists/${item.checklist.id}`}
            className="block break-words text-base font-semibold leading-snug after:absolute after:inset-0 after:content-['']"
          >
            {item.title}
          </Link>
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
            <span className="min-w-0 break-words">
              {t('mine.of', {
                kind: t(`kind.${item.checklist.kind}`),
                name: `${who.firstName} ${who.lastName}`,
              })}
            </span>
            {!item.mine && <Chip>{t('mine.forHr')}</Chip>}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-x-2 gap-y-1 sm:flex-col sm:items-end">
          <DueBadge item={item} today={today} />
          <span className="text-sm font-medium">{formatDay(item.dueDate, language)}</span>
        </div>
      </div>
    </li>
  );
}

// ----- People ------------------------------------------------------------------------------------

function PeopleTab() {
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
                      to={`/checklists/${c.id}`}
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

// ----- Templates ---------------------------------------------------------------------------------

function TemplatesTab() {
  const { t } = useTranslation('checklists');
  const errors = useChecklistErrors();
  const query = useTemplates();
  const creating = useItemDialog();
  const [toast, setToast] = useState<{ text: string; stamp: number } | null>(null);
  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button className="w-full sm:w-auto" aria-haspopup="dialog" onClick={() => creating.show()}>
          <Plus className="size-4" aria-hidden="true" />
          {t('templates.new')}
        </Button>
      </div>
      <Modal open={creating.open} onClose={creating.close} title={t('editor.newTitle')}>
        <TemplateForm
          key={creating.stamp}
          onCancel={creating.close}
          onSaved={(name) => {
            creating.close();
            setToast({ text: t('templates.created', { name }), stamp: Date.now() });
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
        <Empty text={t('templates.empty')} />
      ) : (
        <ul aria-label={t('tabs.templates')} className="grid gap-3 sm:grid-cols-2">
          {query.data.items.map((tpl) => (
            <TemplateCard key={tpl.id} template={tpl} />
          ))}
        </ul>
      )}
    </div>
  );
}

// ----- shared ------------------------------------------------------------------------------------

function Loading() {
  const { t } = useTranslation('checklists');
  return (
    <SkeletonGroup label={t('loading')} className="grid gap-3 sm:grid-cols-2">
      <SkeletonCard rows={3} />
      <SkeletonCard rows={3} />
    </SkeletonGroup>
  );
}

function Empty({ text }: { text: string }) {
  return (
    <Card className="flex flex-col items-center gap-2 py-10 text-center">
      <ClipboardList className="size-8 text-muted-foreground" aria-hidden="true" />
      <p className="font-medium">{text}</p>
    </Card>
  );
}
