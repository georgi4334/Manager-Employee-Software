import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { initTestI18n } from '@/testing/i18n';
import { minutesIn } from '../hooks/use-now';
import type { CalendarItem } from '../utils/items';
import { TimeGrid } from './time-grid';

const week = [
  '2026-10-26',
  '2026-10-27',
  '2026-10-28',
  '2026-10-29',
  '2026-10-30',
  '2026-10-31',
  '2026-11-01',
];
const meeting: CalendarItem = {
  key: 'event:1',
  kind: 'team',
  title: 'Standup',
  startDate: '2026-10-27',
  endDate: '2026-10-27',
  allDay: false,
  startTime: '09:00',
  endTime: '10:00',
};
const holiday: CalendarItem = {
  key: 'holiday:x',
  kind: 'holiday',
  title: 'Founders day',
  startDate: '2026-10-28',
  endDate: '2026-10-28',
  allDay: true,
  startTime: null,
  endTime: null,
};

async function renderGrid(over: Partial<Parameters<typeof TimeGrid>[0]> = {}) {
  await initTestI18n('en');
  const onSelect = vi.fn();
  const onOpen = vi.fn();
  const utils = render(
    <TimeGrid
      days={week}
      items={[meeting, holiday]}
      today="2026-10-27"
      now={8 * 60 + 24}
      selected="2026-10-27"
      onSelect={onSelect}
      onOpen={onOpen}
      {...over}
    />,
  );
  return { ...utils, onSelect, onOpen };
}

describe('TimeGrid', () => {
  it('keeps the day header, the all-day row and the hours in one scroll container', async () => {
    // A scrollbar beside only the hours used to make their columns narrower than the header's.
    const { container } = await renderGrid();
    const scroller = (el: Element) => el.closest<HTMLElement>('.overflow-y-auto');
    const header = scroller(screen.getAllByRole('button')[0]!);
    const hours = scroller(container.querySelector('.relative.rounded-xl.border')!);
    const allDay = scroller(screen.getByText('All day'));
    expect(header).not.toBeNull();
    expect(hours).toBe(header);
    expect(allDay).toBe(header);
  });

  it('starts on Monday and tints Saturday and Sunday', async () => {
    await renderGrid();
    const days = screen.getAllByRole('button');
    expect(days).toHaveLength(7);
    expect(days[0]).toHaveAccessibleName(/^Monday/);
    expect(days[5]).toHaveClass('bg-surface-muted');
    expect(days[6]).toHaveClass('bg-surface-muted');
    expect(days[2]).not.toHaveClass('bg-surface-muted');
  });

  it('marks today and lets a day be chosen', async () => {
    const { onSelect } = await renderGrid();
    expect(screen.getByRole('button', { name: /Tuesday.*· Today$/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await userEvent.setup().click(screen.getByRole('button', { name: /^Friday/ }));
    expect(onSelect).toHaveBeenCalledWith('2026-10-30');
  });

  it('draws timed events in place, all-day items on top and the current time in red', async () => {
    const { container } = await renderGrid();
    expect(screen.getByText('Standup')).toBeInTheDocument();
    expect(screen.getByText('Founders day')).toBeInTheDocument();
    const block = screen.getByText('Standup').parentElement!;
    expect(block).toHaveStyle({ top: `${9 * 60 + 1}px` });
    expect(container.querySelector('.bg-danger')).not.toBeNull();
    expect(screen.getByText('08:24')).toHaveClass('text-danger');
  });

  it('draws an all-day item of several days as one bar with its dates', async () => {
    const trip = { ...holiday, key: 'trip', title: 'Trip', endDate: '2026-10-30' };
    const { onOpen } = await renderGrid({ items: [trip, holiday] });
    const bar = screen.getByText('Trip').parentElement!;
    expect(bar).toHaveStyle({ gridColumn: '3 / 6' });
    expect(bar).toHaveTextContent('28 Oct – 30 Oct');
    // Two rows fit, so there is nothing to open.
    expect(screen.getByText('Founders day')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^All day/ })).not.toBeInTheDocument();
    await userEvent.setup().click(bar);
    expect(onOpen).toHaveBeenCalledWith(trip, '2026-10-28');
  });

  it('folds more than two all-day rows into one and opens them with the button or a count', async () => {
    const trip = { ...holiday, key: 'trip', title: 'Trip', endDate: '2026-10-30' };
    const more = [1, 2, 3].map((n) => ({ ...holiday, key: `x${n}`, title: `Extra ${n}` }));
    const { onOpen, onSelect } = await renderGrid({ items: [trip, ...more] });
    const user = userEvent.setup();
    const toggle = screen.getByRole('button', { name: /^All day/ });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByText('Trip')).toBeInTheDocument();
    expect(screen.queryByText('Extra 1')).not.toBeInTheDocument();

    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.queryByText(/more$/)).not.toBeInTheDocument();
    await user.click(screen.getByText('Extra 3'));
    expect(onOpen).toHaveBeenCalledWith(more[2], '2026-10-28');

    await user.click(toggle);
    expect(screen.queryByText('Extra 3')).not.toBeInTheDocument();
    await user.click(screen.getByText('+3 more'));
    expect(screen.getByText('Extra 3')).toBeInTheDocument();
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('shows guests on a block with room for them, without those who declined', async () => {
    const guest = (n: number, firstName: string, response: 'accepted' | 'declined') => ({
      employee: { id: `g${n}`, firstName, lastName: 'Test' },
      response,
    });
    const event = {
      attendees: [guest(1, 'Ada', 'accepted'), guest(2, 'Bob', 'declined')],
    } as unknown as CalendarItem['event'];
    const { unmount } = await renderGrid({ items: [{ ...meeting, endTime: '11:00', event }] });
    expect(screen.getByText('AT')).toBeInTheDocument();
    expect(screen.queryByText('BT')).not.toBeInTheDocument();
    unmount();
    await renderGrid({ items: [{ ...meeting, endTime: '09:30', event }] });
    expect(screen.queryByText('AT')).not.toBeInTheDocument();
  });

  it('leaves the day tiles out for a single day, which the page header already names', async () => {
    await renderGrid({ days: ['2026-10-27'] });
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.getByText('Standup')).toBeInTheDocument();
  });

  it('shows no time line when today is not in view', async () => {
    const { container } = await renderGrid({ today: '2026-11-05' });
    expect(container.querySelector('.bg-danger')).toBeNull();
    expect(screen.queryByText('08:24')).not.toBeInTheDocument();
  });
});

describe('minutesIn', () => {
  it('reads the time of day in a zone', () => {
    const instant = new Date('2026-10-27T07:24:00Z');
    expect(minutesIn('UTC', instant)).toBe(7 * 60 + 24);
    expect(minutesIn('Europe/Sofia', instant)).toBe(9 * 60 + 24);
  });

  it('opens an item on click without selecting its day', async () => {
    const { onSelect, onOpen } = await renderGrid();
    const block = screen.getByText('Standup', { selector: 'p' });
    block.click();
    expect(onOpen).toHaveBeenCalledWith(meeting, '2026-10-27');
    expect(onSelect).not.toHaveBeenCalled();
  });
});
