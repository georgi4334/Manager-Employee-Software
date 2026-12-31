import {
  DASHBOARD_WIDGETS,
  moveInGrid,
  WIDGET_DEFAULT_SPAN,
  type DashboardSpan,
  type DashboardWidget,
  type GridDirection,
} from '@intime/contracts';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { useFlipMotion } from '@/hooks/use-flip-motion';
import { motionEnabled } from '@/hooks/use-presence';
import type { GridColumns } from '../components/grid';

export interface Draft {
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

export const sameLayout = (a: Draft, b: Draft) =>
  a.widgets.join() === b.widgets.join() && a.spans.join() === b.spans.join();

/** The layout while somebody arranges it: every change stays here until it is saved. */
export function useDashboardDraft({
  frame,
  saved,
  columns,
}: {
  frame: RefObject<HTMLElement | null>;
  saved: Draft | undefined;
  columns: GridColumns;
}) {
  const { t } = useTranslation('dashboard');
  const [draft, setDraftState] = useState<Draft | null>(null);
  const [removed, setRemoved] = useState<Removed | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const focusAfter = useRef<{ id: DashboardWidget; first: boolean } | null>(null);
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

  const ids = draft?.widgets ?? saved?.widgets ?? [];
  const spans = draft?.spans ?? saved?.spans ?? [];
  // a change of order or width while arranging plays the grid motion (FLIP)
  const capture = useFlipMotion(frame, editing ? `${ids.join()}|${spans.join()}` : '');

  /** Says where a widget is now. */
  const announce = (id: DashboardWidget, widgets: readonly DashboardWidget[]) =>
    setAnnouncement(
      t('moved', {
        name: t(`widgets.${id}.title`),
        position: widgets.indexOf(id) + 1,
        count: widgets.length,
      }),
    );

  return {
    /** What is being arranged, or null. */
    draft,
    editing,
    ids,
    spans,
    spanOf: (id: DashboardWidget) => spans[ids.indexOf(id)] ?? WIDGET_DEFAULT_SPAN[id],
    /** The widgets that can still be added. */
    missing: DASHBOARD_WIDGETS.filter((id) => !ids.includes(id)),
    removed,
    announcement,
    announce,
    start: () => setDraft({ widgets: [...ids], spans: [...spans] }),
    stop: () => setDraft(null),
    move: (index: number, direction: GridDirection) => {
      const id = ids[index]!;
      capture(id);
      const next = moveInGrid(ids, spans, index, direction, columns);
      setDraft({ widgets: next.list, spans: next.spans });
      announce(id, next.list);
    },
    resize: (index: number, span: DashboardSpan) => {
      capture(ids[index]!);
      setDraft({ widgets: ids, spans: spans.map((s, i) => (i === index ? span : s)) });
    },
    removeAt: (index: number) => {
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
    },
    undoRemove: () => {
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
    },
    forgetRemoved: () => setRemoved(null),
    add: (id: DashboardWidget) => {
      if (removed?.id === id) setRemoved(null);
      focusAfter.current = { id, first: true };
      capture(id);
      setDraft({ widgets: [...ids, id], spans: [...spans, WIDGET_DEFAULT_SPAN[id]] });
    },
    /** Shows the layout a drag would give; the others make room, the dragged widget itself does not slide. */
    show: (next: Draft, dragged: string) => {
      if (sameLayout(next, { widgets: ids, spans })) return;
      capture(null, { skip: dragged });
      setDraft(next);
    },
  };
}

export type DashboardDraft = ReturnType<typeof useDashboardDraft>;
