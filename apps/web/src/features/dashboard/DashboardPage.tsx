import {
  DASHBOARD_WIDGETS,
  gridMoveTarget,
  moveInGrid,
  WIDGET_DEFAULT_SPAN,
  type DashboardSpan,
  type DashboardWidget,
  type GrantedPermissions,
  type GridDirection,
} from '@intime/contracts';
import { Plus, Settings2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMessages } from '@/features/auth/messages';
import { useCurrentUser } from '@/features/auth/use-auth';
import { cn } from '@/shared/lib/cn';
import { Alert } from '@/shared/ui/alert';
import { Button } from '@/shared/ui/button';
import { SkeletonCard, SkeletonGroup, SkeletonStatCard } from '@/shared/ui/skeleton';
import { UndoToast, WidgetToolbar } from './edit-toolbar';
import { useGridMotion } from './grid-motion';
import { useDashboardLayout, useResetLayout, useSaveLayout } from './hooks';
import { GRID_CLASS, renderedSpan, SPAN_CLASS, useGridColumns, WidgetSpanProvider } from './grid';
import { canUse, WIDGETS } from './widgets';

interface Draft {
  widgets: DashboardWidget[];
  spans: DashboardSpan[];
}

/** The last removal, kept so it can be undone until the next one, Save or Cancel. */
interface Removed {
  draft: Draft;
  id: DashboardWidget;
  stamp: number;
}

/** The workspace dashboard (docs/adr/0034-dashboard.md): an administrator arranges it for everybody. */
export function DashboardPage() {
  const { t } = useTranslation('dashboard');
  const messages = useMessages();
  const { data: user } = useCurrentUser();
  const layout = useDashboardLayout();
  const save = useSaveLayout();
  const reset = useResetLayout();
  const columns = useGridColumns();
  const [draft, setDraftState] = useState<Draft | null>(null);
  const [removed, setRemoved] = useState<Removed | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const focusAfterUndo = useRef<DashboardWidget | null>(null);
  const frame = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const editing = draft !== null;
  const setDraft = (next: Draft | null) => {
    setDraftState(next);
    if (next === null) {
      setRemoved(null);
      setAnnouncement('');
    }
  };

  // After Undo, focus goes back to the restored widget's toolbar.
  useEffect(() => {
    const id = focusAfterUndo.current;
    if (!id) return;
    focusAfterUndo.current = null;
    const buttons = document.querySelectorAll<HTMLButtonElement>(`[data-toolbar="${id}"] button`);
    buttons[buttons.length - 1]?.focus();
  }, [draft]);
  const granted = user?.permissions as GrantedPermissions | undefined;

  const ids = draft?.widgets ?? layout.data?.widgets ?? [];
  const spans = draft?.spans ?? layout.data?.spans ?? [];
  // a change of order or width while arranging plays the grid motion (FLIP)
  const capture = useGridMotion(frame, list, editing ? `${ids.join()}|${spans.join()}` : '');
  const spanOf = (id: DashboardWidget) => spans[ids.indexOf(id)] ?? WIDGET_DEFAULT_SPAN[id];
  // While arranging every widget is placed (moves follow what is on screen); otherwise only the usable ones.
  const shown = editing ? ids : ids.filter((id) => canUse(WIDGETS[id], granted));
  const move = (index: number, direction: GridDirection) => {
    const id = ids[index]!;
    capture(id);
    const next = moveInGrid(ids, spans, index, direction, columns);
    setDraft({ widgets: next.list, spans: next.spans });
    setAnnouncement(
      t('moved', { name: title(id), position: next.list.indexOf(id) + 1, count: next.list.length }),
    );
  };
  const resize = (index: number, span: DashboardSpan) => {
    capture(ids[index]!);
    setDraft({ widgets: ids, spans: spans.map((s, i) => (i === index ? span : s)) });
  };
  const removeAt = (index: number) => {
    capture(null, ids[index]);
    setRemoved({
      draft: { widgets: ids, spans },
      id: ids[index]!,
      stamp: (removed?.stamp ?? 0) + 1,
    });
    setDraft({
      widgets: ids.filter((_, i) => i !== index),
      spans: spans.filter((_, i) => i !== index),
    });
  };
  const undoRemove = () => {
    if (!removed) return;
    capture(removed.id);
    setDraft(removed.draft);
    setRemoved(null);
    focusAfterUndo.current = removed.id;
  };
  const addWidget = (id: DashboardWidget) => {
    capture(id);
    setDraft({ widgets: [...ids, id], spans: [...spans, WIDGET_DEFAULT_SPAN[id]] });
  };
  const missing = DASHBOARD_WIDGETS.filter((id) => !ids.includes(id));
  const title = (id: DashboardWidget) => t(`widgets.${id}.title`);
  const failed = save.error ?? reset.error;

  const finish = (run: Promise<unknown>) =>
    void run.then(
      () => setDraft(null),
      () => undefined,
    );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">{t('title')}</h1>
          <p className="text-sm text-muted-foreground">{t('intro')}</p>
        </div>
        {layout.data?.canEdit && !editing && (
          <Button
            variant="secondary"
            onClick={() => setDraft({ widgets: [...ids], spans: [...spans] })}
          >
            <Settings2 className="size-4" aria-hidden="true" />
            {t('customize')}
          </Button>
        )}
      </div>

      {editing && (
        <section
          aria-label={t('editing')}
          className="motion-enter sticky top-16 z-[5] flex flex-wrap items-center justify-between gap-3 rounded-xl glass border-primary/30 p-3"
        >
          <p className="max-w-prose text-sm text-muted-foreground">{t('editHint')}</p>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="ghost"
              onClick={() => finish(reset.mutateAsync())}
              disabled={reset.isPending}
            >
              {t('reset')}
            </Button>
            <Button variant="secondary" onClick={() => setDraft(null)}>
              {t('cancel')}
            </Button>
            <Button onClick={() => finish(save.mutateAsync(draft))} disabled={save.isPending}>
              {t('save')}
            </Button>
          </div>
        </section>
      )}
      {failed && <Alert tone="danger">{messages.apiError(failed)}</Alert>}

      {layout.isPending && (
        <SkeletonGroup label={t('loading')} className={GRID_CLASS}>
          {Array.from({ length: 3 }, (_, i) => (
            <SkeletonStatCard key={i} />
          ))}
          <SkeletonCard className={SPAN_CLASS[2]} />
          <SkeletonCard />
        </SkeletonGroup>
      )}
      {layout.isError && <Alert tone="danger">{messages.apiError(layout.error)}</Alert>}

      {layout.data && shown.length === 0 && (
        <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          {t('empty')}
        </p>
      )}

      <div ref={frame} className="relative">
        <ul ref={list} className={GRID_CLASS} aria-label={t('title')}>
          {shown.map((id, index) => {
            const widget = WIDGETS[id];
            const usable = canUse(widget, granted);
            const { Component } = widget;
            const span = spanOf(id);
            return (
              <li
                key={id}
                data-widget={id}
                className={cn(
                  // minmax(0, 1fr): a card's longest unbreakable line must never widen its column
                  'grid min-w-0 grid-cols-[minmax(0,1fr)] gap-1',
                  editing ? 'grid-rows-[auto_1fr]' : 'grid-rows-1',
                  SPAN_CLASS[span],
                  editing &&
                    'rounded-xl outline-2 outline-offset-2 outline-dashed outline-primary/40',
                )}
              >
                {editing && (
                  <WidgetToolbar
                    id={id}
                    name={title(id)}
                    icon={widget.icon}
                    span={span}
                    position={index}
                    canMove={(direction) =>
                      gridMoveTarget(spans, index, direction, columns) !== null
                    }
                    onMove={(direction) => move(index, direction)}
                    onResize={(option) => resize(index, option)}
                    onRemove={() => removeAt(index)}
                  />
                )}
                {/* While arranging, the widgets are a preview: their links must not navigate away. */}
                <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] grid-rows-1" inert={editing}>
                  {usable ? (
                    <WidgetSpanProvider value={renderedSpan(span, columns)}>
                      <Component />
                    </WidgetSpanProvider>
                  ) : (
                    <section className="flex min-h-36 flex-col gap-1 rounded-xl glass border-dashed p-4">
                      <h2 className="text-base font-semibold">{title(id)}</h2>
                      <p className="text-sm text-muted-foreground">{t('hiddenForYou')}</p>
                    </section>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      {editing && (
        <p aria-live="polite" className="sr-only">
          {announcement}
        </p>
      )}
      <UndoToast
        message={removed ? t('removed', { name: title(removed.id) }) : null}
        stamp={removed?.stamp ?? 0}
        onUndo={undoRemove}
        onDismiss={() => setRemoved(null)}
      />

      {editing && (
        <section aria-labelledby="dashboard-add" className="space-y-3">
          <h2 id="dashboard-add" className="text-base font-semibold">
            {t('addTitle')}
          </h2>
          {missing.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t('allAdded')}</p>
          ) : (
            <ul className="flex flex-wrap gap-2">
              {missing.map((id) => {
                const Icon = WIDGETS[id].icon;
                return (
                  <li key={id}>
                    <Button variant="secondary" onClick={() => addWidget(id)}>
                      <Plus className="size-4" aria-hidden="true" />
                      <Icon className="size-4" aria-hidden="true" />
                      <span className="sr-only">{t('add', { name: title(id) })}</span>
                      <span aria-hidden="true">{title(id)}</span>
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
