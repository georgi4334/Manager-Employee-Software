import { dropWidget } from '@intime/contracts';
import { useRef, type RefObject } from 'react';
import { useDrag } from '@/hooks/use-drag';
import type { GridColumns } from '../components/grid';
import { dashboardTarget, type CardBox, type DashboardTarget } from '../utils/drop-target';
import { sameLayout, type DashboardDraft, type Draft } from './use-dashboard-draft';

/** A large widget's copy shrinks to this while it is dragged. */
const COPY_WIDTH = 360;

/** Where an element is laid out inside the frame; motion that is still running does not count. */
const boxOf = (el: HTMLElement) => ({
  left: el.offsetLeft,
  top: el.offsetTop,
  width: el.offsetWidth,
  height: el.offsetHeight,
});

/** Dragging widgets with the mouse while the dashboard is arranged (docs/adr/0044-dashboard-grid.md). */
export function useDashboardDrag({
  frame,
  list,
  layout: { editing, ids, spans, show, announce },
  columns,
}: {
  frame: RefObject<HTMLElement | null>;
  list: RefObject<HTMLElement | null>;
  layout: DashboardDraft;
  columns: GridColumns;
}) {
  /** The layout when the running drag began, and what it was last held over. */
  const drag = useRef<{ origin: Draft; target: DashboardTarget | null } | null>(null);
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
      if (target.kind === 'home') return show(origin, id);
      const from = origin.widgets.findIndex((widget) => widget === id);
      const next = dropWidget(origin.widgets, origin.spans, from, target, columns);
      show({ widgets: next.list, spans: next.spans }, id);
    },
    onDrop: (id) => {
      const origin = drag.current?.origin;
      drag.current = null;
      if (!editing || !origin || sameLayout(origin, { widgets: ids, spans })) return;
      announce(
        ids.find((widget) => widget === id)!,
        ids,
      );
    },
    onCancel: (id) => {
      if (drag.current && editing) show(drag.current.origin, id);
      drag.current = null;
    },
  });
  return { dragging, press, cardOf };
}
