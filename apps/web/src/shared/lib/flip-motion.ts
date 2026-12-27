import { useLayoutEffect, useRef, type RefObject } from 'react';
import { motionEnabled } from '@/shared/lib/motion';

/**
 * Motion while something is arranged: the dashboard (docs/adr/0044-dashboard-grid.md, "Motion") and the task board.
 * FLIP: before a change the cards (`data-flip="<id>"`) are measured, after it every card that moved slides from its old
 * place to the new one. A card that changed width shows a tinted box growing or shrinking from the old size to the new
 * one while the card fades in; a removed card fades and shrinks where it was; an added one fades in. The card that was
 * acted on gets a short ring. A change in the middle of the motion continues from where the cards are. Transform and
 * opacity only (ADR 0032); nothing runs with reduced motion, in tests or without `element.animate`.
 */

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

export type FlipKind = 'none' | 'move' | 'resize';

/** How a card changed between two measurements (positions relative to the grid, sub-pixel noise ignored). */
export function flipDelta(
  before: Box,
  after: Box,
): { kind: FlipKind; dx: number; dy: number; sx: number; sy: number } {
  const dx = before.left - after.left;
  const dy = before.top - after.top;
  const sx = after.width > 0 ? before.width / after.width : 1;
  const sy = after.height > 0 ? before.height / after.height : 1;
  const resized = Math.abs(before.width - after.width) > 1;
  const moved = Math.abs(dx) > 1 || Math.abs(dy) > 1;
  return { kind: resized ? 'resize' : moved ? 'move' : 'none', dx, dy, sx, sy };
}

/** A duration token from `tokens.css` in ms (the fallback when it cannot be read). */
export function token(name: string, fallback: number): number {
  const raw = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const ms = raw.endsWith('ms')
    ? parseFloat(raw)
    : raw.endsWith('s')
      ? parseFloat(raw) * 1000
      : NaN;
  return Number.isFinite(ms) ? ms : fallback;
}

const EASE = 'cubic-bezier(0.32, 0.72, 0, 1)'; // --ease-ios

const relative = (rect: DOMRect, frame: DOMRect): Box => ({
  left: rect.left - frame.left,
  top: rect.top - frame.top,
  width: rect.width,
  height: rect.height,
});

function cards(frame: HTMLElement): HTMLElement[] {
  return [...frame.querySelectorAll<HTMLElement>('[data-flip]')];
}

/** An overlay placed over the grid at a box (decoration only, never in the way). */
function overlay(frame: HTMLElement, box: Box, className: string): HTMLElement {
  const el = document.createElement('div');
  el.setAttribute('aria-hidden', 'true');
  // under the widget toolbars (z-[4]) and the sticky edit bar (z-[5])
  el.className = `pointer-events-none absolute z-[3] ${className}`;
  Object.assign(el.style, {
    left: `${box.left}px`,
    top: `${box.top}px`,
    width: `${box.width}px`,
    height: `${box.height}px`,
  });
  frame.appendChild(el);
  return el;
}

const nextFrame = (run: () => void) =>
  typeof requestAnimationFrame === 'function' ? requestAnimationFrame(run) : setTimeout(run, 16);

export const canAnimate = () =>
  motionEnabled() && typeof HTMLElement !== 'undefined' && 'animate' in HTMLElement.prototype;

interface Snapshot {
  boxes: Map<string, Box>;
  parents: Map<string, Element | null>;
  /** A card that only takes its new place (the empty place of the dragged one). */
  skip: string | null;
  focus: string | null;
  ghost: { box: Box; node: HTMLElement } | null;
}

/**
 * `capture(focus, { removing, skip })` before changing the layout; the change plays when `layoutKey` changes. `frame` is
 * a `relative` element around the cards (overlays go there).
 */
export function useFlipMotion(frame: RefObject<HTMLElement | null>, layoutKey: string) {
  const snapshot = useRef<Snapshot | null>(null);
  /** What the last change still plays, so the next one can take over. */
  const running = useRef<Animation[]>([]);

  const capture = (
    focus: string | null,
    { removing, skip = null }: { removing?: string; skip?: string | null } = {},
  ) => {
    const outer = frame.current;
    if (!outer || !canAnimate()) return;
    const frameRect = outer.getBoundingClientRect();
    const boxes = new Map<string, Box>();
    const parents = new Map<string, Element | null>();
    let ghost: Snapshot['ghost'] = null;

    for (const el of cards(outer)) {
      const box = relative(el.getBoundingClientRect(), frameRect);
      boxes.set(el.dataset.flip!, box);
      parents.set(el.dataset.flip!, el.parentElement);
      if (el.dataset.flip === removing) ghost = { box, node: el.cloneNode(true) as HTMLElement };
    }
    const shot = { boxes, parents, skip, focus, ghost };
    snapshot.current = shot;
    // A change that did not alter the layout never plays: the measurement is only good for the next commit.
    nextFrame(() => {
      if (snapshot.current === shot) snapshot.current = null;
    });
  };

  useLayoutEffect(() => {
    const shot = snapshot.current;
    snapshot.current = null;
    const outer = frame.current;
    if (!shot || !outer) return;
    // measured where they are now; from here on the new motion replaces the old
    for (const animation of running.current) animation.cancel?.();
    running.current = [];
    const play = (animation: Animation) => {
      running.current.push(animation);
      return animation;
    };
    // slow enough to follow, never sluggish: about 400 ms for a move, 300 ms for a removal
    const move = token('--dur-base', 300) * 1.3;
    const quick = token('--dur-base', 300);
    const frameRect = outer.getBoundingClientRect();

    if (shot.ghost) {
      const ghost = overlay(outer, shot.ghost.box, '');
      shot.ghost.node.removeAttribute('data-flip');
      shot.ghost.node.style.margin = '0';
      shot.ghost.node.style.height = '100%';
      ghost.appendChild(shot.ghost.node);
      ghost.inert = true;
      ghost
        .animate(
          [
            { opacity: 1, transform: 'none' },
            { opacity: 0, transform: 'scale(0.92)' },
          ],
          { duration: quick, easing: EASE, fill: 'forwards' },
        )
        .finished.then(
          () => ghost.remove(),
          () => ghost.remove(),
        );
    }

    const ring = (box: Box, delay: number) => {
      const el = overlay(
        outer,
        box,
        'rounded-xl ring-2 ring-primary ring-offset-2 ring-offset-background',
      );
      el.animate([{ opacity: 0 }, { opacity: 1, offset: 0.3 }, { opacity: 0 }], {
        duration: move + 700,
        delay,
        fill: 'both',
      }).finished.then(
        () => el.remove(),
        () => el.remove(),
      );
    };

    for (const el of cards(outer)) {
      const id = el.dataset.flip!;
      if (id === shot.skip) continue;
      const after = relative(el.getBoundingClientRect(), frameRect);
      const before = shot.boxes.get(id);
      if (!before) {
        play(
          el.animate(
            [
              { opacity: 0, transform: 'scale(0.96)' },
              { opacity: 1, transform: 'none' },
            ],
            { duration: move, easing: EASE },
          ),
        );
        if (id === shot.focus) ring(after, move * 0.5);
        continue;
      }
      const d = flipDelta(before, after);
      if (d.kind === 'move') {
        const slide = play(
          el.animate([{ transform: `translate(${d.dx}px, ${d.dy}px)` }, { transform: 'none' }], {
            duration: move,
            easing: EASE,
          }),
        );
        // from one column to another: its new column passes over the ones in between
        const layer = el.closest<HTMLElement>('[data-flip-layer]');
        if (layer && shot.parents.get(id) !== el.parentElement) {
          layer.style.zIndex = '1';
          const lower = () => void (layer.style.zIndex = '');
          slide.finished.then(lower, lower);
        }
      } else if (d.kind === 'resize') {
        // the card itself only fades in at its new size, so its text never stretches
        play(el.animate([{ opacity: 0.35 }, { opacity: 1 }], { duration: move, easing: EASE }));
        const box = overlay(outer, after, 'origin-top-left rounded-xl bg-primary/15');
        play(
          box.animate(
            [
              {
                opacity: 1,
                transform: `translate(${d.dx}px, ${d.dy}px) scale(${d.sx}, ${d.sy})`,
              },
              { opacity: 1, transform: 'none', offset: 0.8 },
              { opacity: 0, transform: 'none' },
            ],
            { duration: move * 1.3, easing: EASE, fill: 'forwards' },
          ),
        ).finished.then(
          () => box.remove(),
          () => box.remove(),
        );
      }
      if (id === shot.focus) ring(after, d.kind === 'none' ? 0 : move * 0.6);
    }
    // plays once per layout change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layoutKey]);

  return capture;
}
