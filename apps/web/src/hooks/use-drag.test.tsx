import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { edgeScroll, useDrag } from './use-drag';

const mouse = { pointerId: 1, button: 0, buttons: 1, pointerType: 'mouse', clientX: 0, clientY: 0 };

function setup() {
  // jsdom cannot scroll
  vi.spyOn(window, 'scrollBy').mockImplementation(() => undefined);
  const calls = {
    onStart: vi.fn(),
    preview: vi.fn(),
    onDrop: vi.fn(),
    onCancel: vi.fn(),
    clicked: vi.fn(),
  };
  function Page() {
    const { dragging, press } = useDrag<string>({
      ...calls,
      // left of 100 nothing, then one target per 100px
      locate: ({ x }) => (x < 100 ? null : `t${Math.floor(x / 100)}`),
      place: () => document.querySelector('[data-testid="card"]'),
    });
    return (
      <div
        data-testid="card"
        data-dragging={dragging ?? undefined}
        onPointerDown={(e) => press(e, 'a', e.currentTarget)}
        onClick={calls.clicked}
      >
        text
        <button type="button">Edit</button>
        <a href="#other">Other</a>
        <a href="#card" data-drag-through>
          Title
        </a>
        <select aria-label="Status" defaultValue="two">
          <option value="one">1</option>
          <option value="two">2</option>
        </select>
      </div>
    );
  }
  const view = render(<Page />);
  return { ...calls, ...view, card: screen.getByTestId('card') };
}
const move = (x: number, y = 0, more = {}) =>
  fireEvent.pointerMove(window, { ...mouse, clientX: x, clientY: y, ...more });
const up = (x: number) => fireEvent.pointerUp(window, { ...mouse, clientX: x });
const copy = () => document.querySelector<HTMLElement>('[data-drag-copy]');

describe('useDrag', () => {
  it('a press with a little movement stays a click', () => {
    const t = setup();
    fireEvent.pointerDown(t.card, mouse);
    move(4);
    up(4);
    fireEvent.click(t.card);
    expect(t.onStart).not.toHaveBeenCalled();
    expect(t.clicked).toHaveBeenCalledTimes(1);
    // the press is over: later movement starts nothing
    move(300);
    expect(copy()).toBeNull();
  });

  it('lifts an inert copy that keeps the chosen option, and drops once', () => {
    const t = setup();
    screen.getByLabelText<HTMLSelectElement>('Status').value = 'one';
    fireEvent.pointerDown(t.card, mouse);
    move(250);
    expect(t.onStart).toHaveBeenCalledWith('a');
    expect(t.card).toHaveAttribute('data-dragging', 'a');
    expect(copy()).toHaveAttribute('aria-hidden', 'true');
    expect(copy()!).toHaveStyle({ transform: 'translate3d(250px, 0px, 0px)' });
    expect(copy()!.querySelector('select')!.value).toBe('one');
    up(250);
    expect(t.preview).toHaveBeenCalledWith('t2', 'a');
    expect(t.onDrop).toHaveBeenCalledTimes(1);
    expect(copy()).toBeNull();
    expect(document.documentElement).not.toHaveClass('is-dragging');
    // letting go is not a click
    fireEvent.click(t.card);
    expect(t.clicked).not.toHaveBeenCalled();
  });

  it('the link that covers a card opens it, and picks it up when it is moved', () => {
    const t = setup();
    const title = screen.getByRole('link', { name: 'Title' });
    fireEvent.pointerDown(title, mouse);
    up(0);
    fireEvent.click(title);
    expect(t.onStart).not.toHaveBeenCalled();
    expect(t.clicked).toHaveBeenCalledTimes(1);

    fireEvent.pointerDown(title, mouse);
    move(250);
    expect(t.onStart).toHaveBeenCalledWith('a');
    up(250);
    expect(t.onDrop).toHaveBeenCalledTimes(1);
    fireEvent.click(title); // letting go opens nothing
    expect(t.clicked).toHaveBeenCalledTimes(1);
  });

  it('letting go after Escape opens nothing, the next click does', () => {
    const t = setup();
    const title = screen.getByRole('link', { name: 'Title' });
    fireEvent.pointerDown(title, mouse);
    move(250);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(t.onCancel).toHaveBeenCalledTimes(1);
    up(250);
    fireEvent.click(title);
    expect(t.clicked).not.toHaveBeenCalled();

    // the button was let go somewhere else: a new press is a new click
    fireEvent.pointerDown(title, mouse);
    move(250);
    fireEvent.keyDown(window, { key: 'Escape' });
    fireEvent.pointerDown(title, mouse);
    up(0);
    fireEvent.click(title);
    expect(t.clicked).toHaveBeenCalledTimes(1);
  });

  it('other links and buttons of a card never pick it up', () => {
    const t = setup();
    for (const control of [
      screen.getByRole('link', { name: 'Other' }),
      screen.getByRole('button', { name: 'Edit' }),
    ]) {
      fireEvent.pointerDown(control, mouse);
      move(250);
      up(250);
    }
    expect(t.onStart).not.toHaveBeenCalled();
  });

  it('previews a target only once the pointer rests on it', () => {
    vi.useFakeTimers();
    try {
      const t = setup();
      fireEvent.pointerDown(t.card, mouse);
      move(150);
      vi.advanceTimersByTime(60);
      move(250);
      vi.advanceTimersByTime(60);
      expect(t.preview).not.toHaveBeenCalled();
      vi.advanceTimersByTime(60);
      expect(t.preview.mock.calls).toEqual([['t2', 'a']]);
      // back over nothing: the place stays, the drop shows nothing new
      move(50);
      up(50);
      expect(t.preview).toHaveBeenCalledTimes(1);
      expect(t.onDrop).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it.each([
    ['Escape', () => fireEvent.keyDown(window, { key: 'Escape' })],
    ['a lost pointer', () => fireEvent.pointerCancel(window, mouse)],
    ['another window', () => fireEvent.blur(window)],
  ])('%s cancels', (_, stop) => {
    const t = setup();
    fireEvent.pointerDown(t.card, mouse);
    move(250);
    stop();
    up(250);
    expect(t.onCancel).toHaveBeenCalledTimes(1);
    expect(t.onDrop).not.toHaveBeenCalled();
    expect(copy()).toBeNull();
    expect(t.card).not.toHaveAttribute('data-dragging');
  });

  it('a missed release cancels instead of sticking to the pointer', () => {
    const t = setup();
    fireEvent.pointerDown(t.card, mouse);
    move(250);
    move(260, 0, { buttons: 0 });
    expect(t.onCancel).toHaveBeenCalledTimes(1);
    expect(copy()).toBeNull();
    // the same before it became a drag
    fireEvent.pointerDown(t.card, mouse);
    move(250, 0, { buttons: 0 });
    move(260);
    expect(t.onStart).toHaveBeenCalledTimes(1);
  });

  it('a new press takes a running drag back before it starts its own', () => {
    const t = setup();
    fireEvent.pointerDown(t.card, mouse);
    move(250);
    fireEvent.pointerDown(t.card, mouse);
    expect(t.onCancel).toHaveBeenCalledTimes(1);
    expect(copy()).toBeNull();
    move(250);
    up(250);
    expect(t.onStart).toHaveBeenCalledTimes(2);
    expect(t.onDrop).toHaveBeenCalledTimes(1);
  });

  it('does not start on a control, by touch or pen, with another button or for another pointer', () => {
    const t = setup();
    const press = (el: Element, more = {}) => {
      fireEvent.pointerDown(el, { ...mouse, ...more });
      move(250);
      up(250);
    };
    press(screen.getByRole('button', { name: 'Edit' }));
    press(screen.getByLabelText('Status'));
    press(t.card, { pointerType: 'touch' });
    press(t.card, { pointerType: 'pen' });
    press(t.card, { button: 2 });
    press(t.card, { ctrlKey: true });
    press(t.card, { pointerId: 7 });
    expect(t.onStart).not.toHaveBeenCalled();
  });

  it('leaves nothing behind when the page closes in the middle', () => {
    const t = setup();
    fireEvent.pointerDown(t.card, mouse);
    move(250);
    t.unmount();
    expect(copy()).toBeNull();
    expect(document.documentElement).not.toHaveClass('is-dragging');
    up(250);
    expect(t.onCancel).not.toHaveBeenCalled();
    expect(t.onDrop).not.toHaveBeenCalled();
  });
});

describe('edgeScroll', () => {
  it('scrolls near the edges, faster the closer, and not in between', () => {
    expect(edgeScroll(400, 800)).toBe(0);
    expect(edgeScroll(100, 800)).toBeLessThan(0);
    expect(edgeScroll(10, 800)).toBeLessThan(edgeScroll(100, 800));
    expect(edgeScroll(790, 800)).toBeGreaterThan(edgeScroll(720, 800));
    expect(edgeScroll(2000, 800)).toBe(16);
  });
});
