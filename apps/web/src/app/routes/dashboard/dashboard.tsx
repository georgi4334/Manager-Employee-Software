import {
  DASHBOARD_WIDGETS,
  dropWidget,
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
import { ErrorBoundary } from 'react-error-boundary';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { SkeletonCard, SkeletonGroup, SkeletonStatCard } from '@/components/ui/skeleton';
import { useDashboardLayout } from '@/features/dashboard/api/get-dashboard-layout';
import { useResetLayout } from '@/features/dashboard/api/reset-layout';
import { useSaveLayout } from '@/features/dashboard/api/save-layout';
import { WidgetToolbar } from '@/features/dashboard/components/edit-toolbar';
import {
  GRID_CLASS,
  renderedSpan,
  SPAN_CLASS,
  useGridColumns,
  WidgetSpanProvider,
} from '@/features/dashboard/components/grid';
import { UndoToast } from '@/features/dashboard/components/undo-toast';
import {
  dashboardTarget,
  type CardBox,
  type DashboardTarget,
} from '@/features/dashboard/utils/drop-target';
import { useDrag } from '@/hooks/use-drag';
import { useFlipMotion } from '@/hooks/use-flip-motion';
import { useMessages } from '@/hooks/use-messages';
import { motionEnabled } from '@/hooks/use-presence';
import { useCurrentUser } from '@/lib/auth';
import { cn } from '@/utils/cn';
import { WidgetFailed } from './widget-failed';
import { WidgetPicker } from './widget-picker';
import { canUse, WIDGETS } from './widgets/widgets';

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

/** A large widget's copy shrinks to this while it is dragged. */
const COPY_WIDTH = 360;

/** Where an element is laid out inside the frame; motion that is still running does not count. */
const boxOf = (el: HTMLElement) => ({
  left: el.offsetLeft,
  top: el.offsetTop,
  width: el.offsetWidth,
  height: el.offsetHeight,
});

/** The workspace dashboard (docs/adr/0034-dashboard.md): an administrator arranges it for everybody. */
export default function DashboardPage() {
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
  /** The layout when the running drag began, and what it was last held over. */
  const drag = useRef<{ origin: Draft; target: DashboardTarget | null } | null>(null);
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
  const capture = useFlipMotion(frame, editing ? `${ids.join()}|${spans.join()}` : '');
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
    capture(null, { removing: ids[index] });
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
  const showDraft = (next: Draft, dragged: string) => {
    if (next.widgets.join() === ids.join() && next.spans.join() === spans.join()) return;
    capture(null, { skip: dragged });
    setDraft(next);
  };
  const cardOf = (id: string) =>
    list.current?.querySelector<HTMLElement>(`[data-widget="${id}"]`) ?? null;
  const { dragging, press } = useDrag<DashboardTarget>({
    maxWidth: COPY_WIDTH,
    place: cardOf,
    onStart: () => {
      // saved meanwhile: there is nothing to arrange any more
      if (!editing) return;
      drag.current = { origin: { widgets: [...ids], spans: [...spans] }, target: null };
    },
    locate: (point, id) => {
      const outer = frame.current?.getBoundingClientRect();
      if (!outer || !list.current || !drag.current) return null;
      const cards = [...list.current.querySelectorAll<HTMLElement>('[data-widget]')];
      const tile = list.current.querySelector<HTMLElement>('[data-add-tile]');
      return dashboardTarget({
        point: { x: point.x - outer.left, y: point.y - outer.top },
        boxes: cards.map((el): CardBox => ({ id: el.dataset.widget!, ...boxOf(el) })),
        dragged: id,
        origin: drag.current.origin,
        current: drag.current.target,
        columns,
        tile: tile && boxOf(tile),
      });
    },
    preview: (target, id) => {
      if (!drag.current || !editing) return;
      const { origin } = drag.current;
      drag.current.target = target;
      if (target.kind === 'home') return showDraft(origin, id);
      const from = origin.widgets.findIndex((widget) => widget === id);
      const next = dropWidget(origin.widgets, origin.spans, from, target, columns);
      showDraft({ widgets: next.list, spans: next.spans }, id);
    },
    onDrop: (id) => {
      const origin = drag.current?.origin;
      drag.current = null;
      if (
        !editing ||
        !origin ||
        (origin.widgets.join() === ids.join() && origin.spans.join() === spans.join())
      )
        return;
      const at = ids.findIndex((widget) => widget === id);
      setAnnouncement(t('moved', { name: title(ids[at]!), position: at + 1, count: ids.length }));
    },
    onCancel: (id) => {
      if (drag.current && editing) showDraft(drag.current.origin, id);
      drag.current = null;
    },
  });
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
                data-flip={id}
                data-dragging={dragging === id || undefined}
                className={cn(
                  // minmax(0, 1fr): a card's longest unbreakable line must never widen its column
                  'grid min-w-0 grid-cols-[minmax(0,1fr)] gap-1',
                  editing ? 'grid-rows-[auto_1fr]' : 'grid-rows-1',
                  SPAN_CLASS[span],
                  editing &&
                    'rounded-xl outline-2 outline-offset-2 outline-dashed outline-primary/40',
                  // the empty place of the widget that is being dragged
                  dragging === id && 'bg-primary/10 outline-primary [&>*]:invisible',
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
                    onPress={(event) => {
                      // what is being saved is not changed any more
                      if (!save.isPending && !reset.isPending) press(event, id, cardOf(id));
                    }}
                  />
                )}
                {/* While arranging, the widgets are a preview: their links must not navigate away. */}
                <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] grid-rows-1" inert={editing}>
                  {usable ? (
                    <WidgetSpanProvider value={renderedSpan(span, columns)}>
                      <ErrorBoundary
                        fallbackRender={({ resetErrorBoundary }) => (
                          <WidgetFailed name={title(id)} onRetry={resetErrorBoundary} />
                        )}
                      >
                        <Component />
                      </ErrorBoundary>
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
            <li data-add-tile>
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
