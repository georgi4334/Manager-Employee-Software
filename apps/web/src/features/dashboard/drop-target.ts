import {
  dropSwapsWith,
  placeWidgets,
  type DashboardSpan,
  type DropTarget,
} from '@intime/contracts';

/** A card of the grid as it is laid out now (while arranging, with the preview applied). */
export interface CardBox {
  id: string;
  left: number;
  top: number;
  width: number;
  height: number;
}

/** `home`: back to the layout at the start of the drag. */
export type DashboardTarget = DropTarget | { kind: 'home' };

/** How far the zone between two rows reaches into the rows, and the first and last one out of the grid. */
const EDGE = 8;
const OUTSIDE = 60;

/**
 * What a dragged widget is over (docs/adr/0044-dashboard-grid.md, "Drag and drop"). The cards are where the preview
 * shows them, the answer is in terms of the layout at the start of the drag. Null: keep the current place (over the
 * empty place itself, between two columns, or outside the grid).
 */
export function dashboardTarget({
  point,
  boxes,
  dragged,
  origin,
  current,
  columns,
  tile,
}: {
  /** Relative to the same corner as the boxes. */
  point: { x: number; y: number };
  boxes: readonly CardBox[];
  dragged: string;
  origin: { widgets: readonly string[]; spans: readonly DashboardSpan[] };
  current: DashboardTarget | null;
  columns: number;
  /** The "Add a widget" tile after the last card. */
  tile?: Omit<CardBox, 'id'> | null;
}): DashboardTarget | null {
  const from = origin.widgets.indexOf(dragged);
  const places = placeWidgets(origin.spans, columns);
  const swapped =
    current && current.kind !== 'home' ? dropSwapsWith(origin.spans, from, current, columns) : null;
  const indexOf = (id: string) => origin.widgets.indexOf(id);
  /** The row a card had at the start; one that traded places stands for the dragged widget. */
  const rowOf = (id: string) =>
    places[indexOf(id) === swapped ? from : indexOf(id)]?.row ?? places.length;

  const rows: { top: number; bottom: number; cards: CardBox[] }[] = [];
  for (const box of boxes) {
    const row = rows.at(-1);
    if (row && Math.abs(row.top - box.top) < 4) {
      row.cards.push(box);
      row.bottom = Math.max(row.bottom, box.top + box.height);
    } else rows.push({ top: box.top, bottom: box.top + box.height, cards: [box] });
  }
  if (rows.length === 0) return null;
  const { x, y } = point;
  const inside = (box: Omit<CardBox, 'id'>) =>
    x >= box.left && x < box.left + box.width && y >= box.top && y < box.top + box.height;

  if (tile && inside(tile)) {
    const last = boxes.at(-1)!;
    if (Math.abs(last.top - tile.top) < 4)
      return last.id === dragged
        ? null
        : { kind: 'beside', index: indexOf(last.id), side: 'after' };
    return { kind: 'row', row: places.at(-1)!.row + 1 };
  }

  if (y < rows[0]!.top - OUTSIDE || y > rows.at(-1)!.bottom + OUTSIDE) return null;
  const own = (index: number) => rows[index]?.cards.every((card) => card.id === dragged) ?? false;
  for (let gap = 0; gap <= rows.length; gap++) {
    const above = rows[gap - 1];
    const below = rows[gap];
    if (above && y <= above.bottom - EDGE) continue;
    if (below && y >= below.top + EDGE) continue;
    // beside its own row a widget is where it is
    if (own(gap - 1) || own(gap)) return null;
    const next = below?.cards.find((card) => card.id !== dragged);
    // a narrow grid only reorders, and the preview has moved cards between rows: the next card says where, not its row
    if (next && columns < 4) return { kind: 'beside', index: indexOf(next.id), side: 'before' };
    return { kind: 'row', row: next ? rowOf(next.id) : places.at(-1)!.row + 1 };
  }

  const row = rows.find((r) => y >= r.top && y <= r.bottom);
  const over = row?.cards.find((card) => x >= card.left && x < card.left + card.width);
  if (!row || !over || over.id === dragged) return null;
  const index = indexOf(over.id);
  if (index < 0) return null;
  if (index === swapped) return { kind: 'home' };
  // on a narrow grid a card that fills its row has nothing beside it, only something above and below
  const stacked = columns < 4 && row.cards.length === 1 && (origin.spans[index] ?? 1) >= columns;
  const first = stacked
    ? y < (over.top + over.top + over.height) / 2
    : x < over.left + over.width / 2;
  return { kind: 'beside', index, side: first ? 'before' : 'after' };
}
