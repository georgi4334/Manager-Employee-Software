import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent,
} from 'react';
import { flushSync } from 'react-dom';
import { canAnimate, token } from './use-flip-motion';

/**
 * Drag and drop with a mouse (docs/adr/0032-motion.md, "Dragging"). The element stays in the page as an empty
 * place that the page moves to where it would land; a copy follows the pointer and glides into that place at the end.
 * Touch, pen, keyboard and screen readers keep the buttons and lists every draggable thing also has.
 */

export interface Point {
  x: number;
  y: number;
}

/** A press only becomes a drag after this many pixels, so a click stays a click. */
const THRESHOLD = 6;
/** How long the pointer must rest on a new target before the others make room. */
const DWELL_MS = 100;
/** Movement needed after the others moved, so containers sliding under a resting pointer change nothing. */
const SETTLED_PX = 4;
const EDGE = { top: 120, bottom: 90 };
const MAX_SCROLL = 16;
const EASE = 'cubic-bezier(0.32, 0.72, 0, 1)'; // --ease-ios

/** Pressing one of these does what it always does. */
const CONTROLS =
  'a, button, input, select, textarea, label, summary, [role="menu"], [contenteditable]';

export interface DragOptions<T> {
  /** The drag began: remember the layout as it is. */
  onStart: (id: string) => void;
  /** What is under the pointer (viewport coordinates); null keeps the current place. */
  locate: (point: Point, id: string) => T | null;
  /** Show the layout for this target. Runs inside `flushSync`. */
  preview: (target: T, id: string) => void;
  /** Dropped; the last preview is what the person sees. */
  onDrop: (id: string) => void;
  /** Escape or a lost pointer: go back to the layout at the start. Runs inside `flushSync`. */
  onCancel: (id: string) => void;
  /** The element that is the empty place now. */
  place: (id: string) => Element | null;
  /** The copy is shrunk to at most this width, so it does not hide what is below it. */
  maxWidth?: number;
}

/** Pixels to scroll per frame when the pointer is near the top or bottom edge of the screen. */
export function edgeScroll(y: number, height: number): number {
  if (y < EDGE.top) return -Math.ceil(MAX_SCROLL * Math.min(1, (EDGE.top - y) / EDGE.top));
  const below = y - (height - EDGE.bottom);
  if (below > 0) return Math.ceil(MAX_SCROLL * Math.min(1, below / EDGE.bottom));
  return 0;
}

/** The copy under the pointer: `outer` is at the pointer, `inner` scales around it. */
function lift(source: HTMLElement, at: Point, maxWidth: number | undefined) {
  const rect = source.getBoundingClientRect();
  const scale = (maxWidth && rect.width > maxWidth ? maxWidth / rect.width : 1) * 1.02;
  const copy = source.cloneNode(true) as HTMLElement;
  for (const el of [copy, ...copy.querySelectorAll('*')])
    for (const name of ['id', 'data-flip', 'data-widget', 'data-toolbar']) el.removeAttribute(name);
  // a copied select forgets what was chosen
  const selects = source.querySelectorAll('select');
  copy.querySelectorAll('select').forEach((el, i) => (el.value = selects[i]!.value));

  const outer = document.createElement('div');
  outer.setAttribute('aria-hidden', 'true');
  outer.dataset.dragCopy = '';
  outer.inert = true;
  outer.className = 'pointer-events-none fixed left-0 top-0 z-[60]';
  const inner = document.createElement('div');
  inner.className = 'drag-copy absolute grid list-none';
  const x = at.x - rect.left;
  const y = at.y - rect.top;
  Object.assign(inner.style, {
    left: `${-x}px`,
    top: `${-y}px`,
    width: `${rect.width}px`,
    height: `${rect.height}px`,
    transformOrigin: `${x}px ${y}px`,
    transform: `scale(${scale})`,
  });
  inner.appendChild(copy);
  outer.appendChild(inner);
  document.body.appendChild(outer);
  if (canAnimate())
    inner.animate([{ transform: 'none' }, { transform: `scale(${scale})` }], {
      duration: token('--dur-fast', 180),
      easing: EASE,
    });
  const follow = (p: Point) => void (outer.style.transform = `translate3d(${p.x}px, ${p.y}px, 0)`);
  follow(at);
  return { outer, inner, rect, x, y, follow };
}

/** Letting go of something that was dragged is not a click on what is below. The click follows at once, or never. */
function swallowClick() {
  const swallow = (click: MouseEvent) => {
    click.preventDefault();
    click.stopPropagation();
  };
  window.addEventListener('click', swallow, { capture: true, once: true });
  setTimeout(() => window.removeEventListener('click', swallow, true), 0);
}

export function useDrag<T>(options: DragOptions<T>) {
  const latest = useRef(options);
  useLayoutEffect(() => {
    latest.current = options;
  });
  const [dragging, setDragging] = useState<string | null>(null);
  /** Ends whatever runs at once: a new press takes a running drag back, a closing page only cleans up. */
  const abort = useRef<((closing: boolean) => void) | null>(null);
  useEffect(() => () => abort.current?.(true), []);

  /** `onPointerDown` of the handle; `source` is the element that is lifted. */
  const press = useCallback((event: PointerEvent, id: string, source: HTMLElement | null) => {
    // Ctrl+click opens the context menu on a Mac; a pen scrolls the page instead of dragging
    if (!source || event.button !== 0 || event.ctrlKey || event.pointerType !== 'mouse') return;
    const control = (event.target as Element).closest(CONTROLS);
    // the link that covers a card is the card: pressed it opens, moved it drags
    const through = control?.hasAttribute('data-drag-through');
    if (control && !through && event.currentTarget.contains(control)) return;
    abort.current?.(false);

    const pointer = event.pointerId;
    const from: Point = { x: event.clientX, y: event.clientY };
    let point = from;
    let copy: ReturnType<typeof lift> | null = null;
    let shown = '';
    let pending: { key: string; timer: ReturnType<typeof setTimeout> } | null = null;
    let rest: Point | null = null;
    let frame = 0;
    let scrolls = false;

    const forget = () => {
      if (pending) clearTimeout(pending.timer);
      pending = null;
    };
    const show = (target: T, key: string) => {
      forget();
      shown = key;
      rest = point;
      flushSync(() => latest.current.preview(target, id));
    };
    const look = (now: boolean) => {
      if (rest && Math.hypot(point.x - rest.x, point.y - rest.y) < SETTLED_PX) return forget();
      const target = latest.current.locate(point, id);
      const key = JSON.stringify(target);
      if (target === null || key === shown) return forget();
      if (now) return show(target, key);
      if (pending?.key === key) return;
      forget();
      pending = { key, timer: setTimeout(() => show(target, key), DWELL_MS) };
    };

    const tick = () => {
      const by = edgeScroll(point.y, window.innerHeight);
      // picked up near the edge: only scroll once the person moves towards it
      if (by === 0 || (by < 0 ? from.y - point.y : point.y - from.y) > 24) scrolls = true;
      if (scrolls && by !== 0) {
        const before = window.scrollY;
        window.scrollBy({ top: by, behavior: 'instant' });
        if (window.scrollY !== before) {
          rest = null;
          look(false);
        }
      }
      frame = requestAnimationFrame(tick);
    };

    const release = () => {
      forget();
      cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onLost);
      window.removeEventListener('blur', onLost);
      window.removeEventListener('keydown', onKey, true);
      document.documentElement.classList.remove('is-dragging');
    };
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      copy?.outer.remove();
      abort.current = null;
      setDragging(null);
    };
    /** The copy glides into the empty place, then the real element is back. */
    const settle = () => {
      const target = latest.current.place(id)?.getBoundingClientRect();
      if (!copy || !target || !canAnimate()) return finish();
      const { outer, inner, rect, x, y } = copy;
      const scale = rect.width > 0 ? target.width / rect.width : 1;
      const timing = { duration: 250, easing: EASE, fill: 'forwards' } as const;
      const glide = outer.animate(
        [
          { transform: outer.style.transform },
          // the copy scales around the point it was picked up at
          {
            transform: `translate3d(${target.left + x * scale}px, ${target.top + y * scale}px, 0)`,
          },
        ],
        timing,
      );
      inner.animate(
        [{ transform: inner.style.transform }, { transform: `scale(${scale})` }],
        timing,
      );
      abort.current = () => finish();
      glide.finished.then(finish, finish);
    };

    const onMove = (e: globalThis.PointerEvent) => {
      if (e.pointerId !== pointer) return;
      // the release was missed (a context menu, another window): nothing may stick to the pointer
      if ((e.buttons & 1) === 0) return onLost();
      point = { x: e.clientX, y: e.clientY };
      if (!copy) {
        if (Math.hypot(point.x - from.x, point.y - from.y) < THRESHOLD) return;
        window.getSelection()?.removeAllRanges();
        document.documentElement.classList.add('is-dragging');
        copy = lift(source, from, latest.current.maxWidth);
        flushSync(() => {
          latest.current.onStart(id);
          setDragging(id);
        });
        frame = requestAnimationFrame(tick);
      }
      copy.follow(point);
      look(false);
    };
    const onUp = (e: globalThis.PointerEvent) => {
      if (e.pointerId !== pointer) return;
      if (!copy) {
        release();
        abort.current = null;
        return;
      }
      point = { x: e.clientX, y: e.clientY };
      look(true);
      release();
      swallowClick();
      flushSync(() => latest.current.onDrop(id));
      settle();
    };
    const onLost = () => {
      release();
      if (!copy) {
        abort.current = null;
        return;
      }
      flushSync(() => latest.current.onCancel(id));
      settle();
    };
    const onKey = (e: KeyboardEvent) => {
      if (!copy || e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      onLost();
      // the button is still down: letting it go is no click either, unless a new press comes first
      const waiting = new AbortController();
      const over = { capture: true, signal: waiting.signal };
      window.addEventListener('pointerdown', () => waiting.abort(), over);
      window.addEventListener(
        'pointerup',
        (up) => {
          if (up.pointerId !== pointer) return;
          waiting.abort();
          swallowClick();
        },
        over,
      );
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onLost);
    window.addEventListener('blur', onLost);
    window.addEventListener('keydown', onKey, true);
    abort.current = (closing) => {
      release();
      if (copy && !closing) flushSync(() => latest.current.onCancel(id));
      finish();
    };
  }, []);

  return { dragging, press };
}
