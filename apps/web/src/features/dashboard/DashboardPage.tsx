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
import { WidgetPicker } from './widget-picker';
import { motionEnabled } from '@/shared/lib/motion';
import { useDashboardLayout, useResetLayout, useSaveLayout } from './hooks';
import { GRID_CLASS, renderedSpan, SPAN_CLASS, useGridColumns, WidgetSpanProvider } from './grid';
import { canUse, WIDGETS } from './widgets';

interface Draft {
  widgets: DashboardWidget[];
  spans: DashboardSpan[];
}

/** The last removal, kept so it can be undone until the next one, Save or Cancel. */
interface Removed {
  id: DashboardWidget;
  /** Where it was and how wide, so Undo puts it back into the layout as it is now (later edits stay). */
  index: number;
  span: DashboardSpan;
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
  const focusAfter = useRef<{ id: DashboardWidget; first: boolean } | null>(null);
  const [picking, setPicking] = useState(false);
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

  // After Undo or adding, the widget is brought into view and focus goes to its toolbar.
  useEffect(() => {
    const target = focusAfter.current;
    if (!target) return;
    focusAfter.current = null;
    const toolbar = document.querySelector<HTMLElement>(`[data-toolbar="${target.id}"]`);
    toolbar?.closest('li')?.scrollIntoView?.({
      block: 'center',
      behavior: motionEnabled() ? 'smooth' : 'auto',
    });
    const buttons = toolbar?.querySelectorAll<HTMLButtonElement>('button');
    (target.first ? buttons?.[0] : buttons?.[buttons.length - 1])?.focus({ preventScroll: true });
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
      id: ids[index]!,
      index,
      span: spans[index] ?? WIDGET_DEFAULT_SPAN[ids[index]!],
      stamp: (removed?.stamp ?? 0) + 1,
    });
    setDraft({
      widgets: ids.filter((_, i) => i !== index),
      spans: spans.filter((_, i) => i !== index),
    });
  };
  const undoRemove = () => {
    if (!removed) return;
    setRemoved(null);
    // added back meanwhile: nothing to restore
    if (ids.includes(removed.id)) return;
    const at = Math.min(removed.index, ids.length);
    capture(removed.id);
    setDraft({
      widgets: [...ids.slice(0, at), removed.id, ...ids.slice(at)],
      spans: [...spans.slice(0, at), removed.span, ...spans.slice(at)],
    });
    focusAfter.current = { id: removed.id, first: false };
  };
  const addWidget = (id: DashboardWidget) => {
    setPicking(false);
    if (removed?.id === id) setRemoved(null);
    focusAfter.current = { id, first: true };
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
          className="motion-enter sticky top-20 z-[5] flex flex-wrap items-center justify-between gap-3 rounded-xl glass border-primary/30 p-3"
        >
          <p className="max-w-prose text-sm text-muted-foreground">{t('editHint')}</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => setPicking(true)}>
              <Plus className="size-4" aria-hidden="true" />
              {t('addWidget')}
            </Button>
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
          {editing && missing.length > 0 && (
            <li>
              <button
                type="button"
                onClick={() => setPicking(true)}
                className="flex h-full min-h-40 w-full flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-primary/40 p-4 text-sm font-medium text-primary transition-colors hover:border-primary hover:bg-primary/5"
              >
                <Plus className="size-6" aria-hidden="true" />
                {t('addTile')}
                <span className="text-xs font-normal text-muted-foreground">
                  {t('available', { count: missing.length })}
                </span>
              </button>
            </li>
          )}
        </ul>
      </div>
      <WidgetPicker
        open={picking}
        onClose={() => setPicking(false)}
        missing={missing}
        granted={granted}
        onAdd={addWidget}
      />

      {editing && (
        <p aria-live="polite" className="sr-only">
          {announcement}
        </p>
      )}
      <UndoToast
        name={removed ? title(removed.id) : null}
        stamp={removed?.stamp ?? 0}
        onUndo={undoRemove}
        onDismiss={() => setRemoved(null)}
      />
    </div>
  );
}
