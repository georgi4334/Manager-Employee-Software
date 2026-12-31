import type { Task } from '@intime/contracts';
import { Plus } from 'lucide-react';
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
import { Modal } from '@/components/ui/modal';
import { TabList, TabContent } from '@/components/ui/tabs';
import { BottomToast } from '@/components/ui/toast';
import { paths } from '@/config/paths';
import { Board } from '@/features/tasks/components/board';
import { DeleteTaskDialog } from '@/features/tasks/components/delete-task-dialog';
import { TaskCard } from '@/features/tasks/components/task-card';
import { TaskFilters } from '@/features/tasks/components/task-filters';
import { TaskForm } from '@/features/tasks/components/task-form';
import { TasksSkeleton } from '@/features/tasks/components/tasks-skeleton';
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

  // The project is part of the address, where a new one starts on page 1 by itself.
  const filter = (change: Partial<Pick<ListParams, 'projectId' | 'status' | 'type' | 'mine'>>) => {
    if (change.projectId !== undefined) return setParam('project', change.projectId);
    if (change.status) setStatus(change.status);
    if (change.type) setType(change.type);
    if (change.mine !== undefined) setMine(change.mine);
    setPage(1);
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

      <TaskFilters
        search={search}
        onSearch={setSearch}
        projects={projects.data?.items ?? []}
        value={{ projectId, status, type, mine }}
        onChange={filter}
      />

      <TabContent value={view}>
        {query.isPending && <TasksSkeleton board={view === 'board'} />}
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
