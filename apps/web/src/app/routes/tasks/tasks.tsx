import { TASK_STATUSES, TASK_TYPES, type Task } from '@intime/contracts';
import { Plus, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { useProjects } from '@/api/projects/get-projects';
import { PAGE_SIZE, useTasks } from '@/api/tasks/get-tasks';
import type { ListParams } from '@/api/tasks/keys';
import { useVisibleSections } from '@/app/navigation/sections';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { Select } from '@/components/ui/select';
import { Skeleton, SkeletonGroup } from '@/components/ui/skeleton';
import { TabList, TabContent } from '@/components/ui/tabs';
import { BottomToast } from '@/components/ui/toast';
import { paths } from '@/config/paths';
import { Board } from '@/features/tasks/components/board';
import { DeleteTaskDialog } from '@/features/tasks/components/delete-task-dialog';
import { TaskCard } from '@/features/tasks/components/task-card';
import { TaskForm } from '@/features/tasks/components/task-form';
import { useTaskErrors } from '@/features/tasks/hooks/use-task-errors';
import { useSectionPage } from '@/hooks/use-section-page';
import { usePermission } from '@/lib/authorization';

export default function TasksPage() {
  const { t } = useTranslation('tasks');
  const errors = useTaskErrors();
  const [params, setParams] = useSearchParams();
  const canCreate = usePermission('task.manage');
  // The task stays while the dialog closes; the stamp gives every opening a fresh form.
  const [dialog, setDialog] = useState<{ open: boolean; task?: Task; stamp: number }>({
    open: false,
    stamp: 0,
  });
  const show = (task?: Task) => setDialog({ open: true, task, stamp: Date.now() });
  const close = () => setDialog((current) => ({ ...current, open: false }));
  const [deleting, setDeleting] = useState<{ open: boolean; task?: Task }>({ open: false });
  const ask = (task: Task) => setDeleting({ open: true, task });
  const closeQuestion = () => setDeleting((current) => ({ ...current, open: false }));
  const [toast, setToast] = useState<{ text: string; stamp: number } | null>(null);
  const say = (text: string) => setToast({ text, stamp: Date.now() });
  // A link may carry a search (the command palette opens a task by its key, docs/adr/0039-command-palette.md).
  const [search, setSearch] = useState(() => params.get('q') ?? '');
  const [q, setQ] = useState(search);
  const [mine, setMine] = useState(false);
  const [status, setStatus] = useState<ListParams['status']>(() =>
    params.get('q') ? 'all' : 'open',
  );
  const [type, setType] = useState<ListParams['type']>('all');
  const projectId = params.get('project') ?? '';
  const views = useVisibleSections(paths.tasks.path);
  const view = views.find((name) => name === params.get('view')) ?? 'list';
  const [page, setPage] = useSectionPage(`${view} ${projectId}`);
  // A new search in the address (the palette opening a task while this page is open) replaces the current one.
  const urlQ = params.get('q') ?? '';
  const [seenQ, setSeenQ] = useState(urlQ);
  if (urlQ !== seenQ) {
    setSeenQ(urlQ);
    if (urlQ) {
      setSearch(urlQ);
      setQ(urlQ);
      setStatus('all');
      setPage(1);
    }
  }
  // Only a changed search goes back to page 1: on opening the page nothing was typed, and a quick
  // "Next" must not be undone 300 ms later.
  useEffect(() => {
    if (search === q) return;
    const timer = setTimeout(() => {
      setQ(search);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search, q, setPage]);

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };

  const projects = useProjects({ q: '', status: 'all', clientId: '', page: 1 });
  const query = useTasks({ projectId, mine, status, type, q, page });
  const data = query.data;
  const pages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;
  const editable = (projects.data?.items ?? []).filter((p) => p.canEdit);

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold">{t('title')}</h1>
        {canCreate && editable.length > 0 && (
          <Button aria-haspopup="dialog" onClick={() => show()}>
            <Plus className="size-4" aria-hidden="true" />
            {t('new')}
          </Button>
        )}
      </div>
      <Modal
        open={dialog.open}
        onClose={close}
        title={t(dialog.task ? 'form.editTitle' : 'form.newTitle')}
        subtitle={dialog.task?.key}
      >
        <TaskForm
          key={dialog.stamp}
          task={dialog.task}
          projects={editable}
          defaultProjectId={projectId}
          onCancel={close}
          onSaved={(saved) => {
            close();
            if (!saved) return;
            say(t(dialog.task ? 'saved' : 'created', { key: saved.key }));
          }}
        />
      </Modal>
      <DeleteTaskDialog
        open={deleting.open}
        task={deleting.task}
        onClose={closeQuestion}
        onDeleted={(task) => {
          closeQuestion();
          say(t('deleted', { key: task.key }));
        }}
      />
      <BottomToast
        message={toast?.text ?? null}
        stamp={toast?.stamp ?? 0}
        dismissLabel={t('dismiss')}
        onDismiss={() => setToast(null)}
      />

      <TabList
        mode="toggle"
        label={t('tabs.label')}
        tabs={views.map((name) => ({ name, label: t(`tabs.${name}`) }))}
        value={view}
        onChange={(name) => setParam('view', name === 'list' ? '' : name)}
      />

      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative sm:col-span-2 lg:col-span-4">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            className="pl-9"
            aria-label={t('search')}
            placeholder={t('search')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Select
          aria-label={t('filters.project')}
          value={projectId}
          onChange={(e) => setParam('project', e.target.value)}
        >
          <option value="">{t('filters.allProjects')}</option>
          {(projects.data?.items ?? []).map((p) => (
            <option key={p.id} value={p.id}>
              {p.code} · {p.name}
            </option>
          ))}
        </Select>
        <Select
          aria-label={t('filters.status')}
          value={status}
          onChange={(e) => {
            setStatus(e.target.value as ListParams['status']);
            setPage(1);
          }}
        >
          <option value="all">{t('filters.allStatuses')}</option>
          <option value="open">{t('filters.open')}</option>
          {TASK_STATUSES.map((s) => (
            <option key={s} value={s}>
              {t(`status.${s}`)}
            </option>
          ))}
        </Select>
        <Select
          aria-label={t('filters.type')}
          value={type}
          onChange={(e) => {
            setType(e.target.value as ListParams['type']);
            setPage(1);
          }}
        >
          <option value="all">{t('filters.allTypes')}</option>
          {TASK_TYPES.map((v) => (
            <option key={v} value={v}>
              {t(`type.${v}`)}
            </option>
          ))}
        </Select>
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="size-5"
            checked={mine}
            onChange={(e) => {
              setMine(e.target.checked);
              setPage(1);
            }}
          />
          {t('filters.mine')}
        </label>
      </div>

      <TabContent value={view}>
        {query.isPending && (
          <SkeletonGroup
            label={t('loading')}
            className={view === 'board' ? 'grid gap-4 md:grid-cols-2 xl:grid-cols-4' : 'space-y-2'}
          >
            {view === 'board'
              ? Array.from({ length: 4 }, (_, n) => (
                  <div key={n} className="space-y-4 rounded-xl glass p-3.5">
                    <Skeleton className="h-5 w-20 rounded-full" />
                    <Skeleton className="h-5 w-4/5" />
                    <Skeleton className="h-1.5 w-full rounded-full" />
                    <Skeleton className="h-4 w-24" />
                    <div className="flex items-center gap-2 border-t border-border pt-3">
                      <Skeleton className="size-7 shrink-0 rounded-full" />
                      <Skeleton className="h-4 w-28" />
                    </div>
                  </div>
                ))
              : Array.from({ length: 3 }, (_, n) => (
                  <div key={n} className="space-y-3 rounded-xl glass p-4">
                    <div className="flex items-center gap-3">
                      <Skeleton className="size-11 shrink-0 rounded-xl" />
                      <div className="flex-1 space-y-2">
                        <Skeleton className="h-4 w-3/5" />
                        <Skeleton className="h-3 w-2/5" />
                      </div>
                    </div>
                    <Skeleton className="h-6 w-full" />
                  </div>
                ))}
          </SkeletonGroup>
        )}
        {query.isError && (
          <Card className="space-y-3 text-center">
            <Alert tone="danger">{errors.apiError(query.error)}</Alert>
            <Button onClick={() => void query.refetch()}>{t('retry')}</Button>
          </Card>
        )}
        {data && (
          <>
            <p className="text-sm text-muted-foreground" aria-live="polite">
              {t('total', { count: data.total })}
            </p>
            {data.items.length === 0 ? (
              <Card>
                <p className="text-center text-sm text-muted-foreground">{t('empty')}</p>
              </Card>
            ) : view === 'list' ? (
              <ul className="space-y-2" aria-label={t('title')}>
                {data.items.map((task) => (
                  <TaskCard
                    key={task.id}
                    task={task}
                    onEdit={() => show(task)}
                    onDelete={() => ask(task)}
                  />
                ))}
              </ul>
            ) : (
              <Board items={data.items} onEdit={show} onDelete={ask} />
            )}
            {pages > 1 && (
              <nav className="flex items-center justify-between gap-2" aria-label={t('pagination')}>
                <Button variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                  {t('previous')}
                </Button>
                <span className="text-sm text-muted-foreground">{t('page', { page, pages })}</span>
                <Button
                  variant="secondary"
                  disabled={page >= pages}
                  onClick={() => setPage(page + 1)}
                >
                  {t('next')}
                </Button>
              </nav>
            )}
          </>
        )}
      </TabContent>
    </div>
  );
}
