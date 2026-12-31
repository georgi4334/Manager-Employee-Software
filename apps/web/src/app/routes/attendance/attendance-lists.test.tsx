import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import { LEVEL_STYLE } from '@/features/attendance/components/day-progress';
import { OTHER, presenceItem, record, serve, signInAs } from '@/testing/attendance-fixtures';
import { ME, uuid } from '@/testing/person-fixtures';
import { API, errorResponse, server } from '@/testing/server';
import { renderApp } from '@/testing/utils';

describe('history', () => {
  it('asks for your own days of the period ten at a time and sums up the period', async () => {
    const calls = serve({
      records: [record(1), record(2, { date: '2026-10-19', minutes: 60, endTime: '10:00' })],
    });
    await renderApp('/attendance?tab=history');
    const summary = await screen.findByRole('region', { name: 'Period summary' });
    expect(within(summary).getByText('Recorded').nextSibling).toHaveTextContent('9 h 30 min');
    expect(within(summary).getByText('Days').nextSibling).toHaveTextContent('2');
    expect(within(summary).getByText('Average day').nextSibling).toHaveTextContent('4 h 45 min');
    const query = calls.days.at(-1)!.searchParams;
    expect(query.get('employeeId')).toBe(ME);
    expect(query.get('from')! < query.get('to')!).toBe(true);
    expect(query.get('skip')).toBe('0');
    expect(query.get('take')).toBe('10');
    expect(query.get('sort')).toBe('newest');
    expect(screen.getByText('All 2 days shown')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Load more days' })).not.toBeInTheDocument();
  });

  it('loads the next ten days on request, shows that it is loading and says when all are shown', async () => {
    let release!: () => void;
    const daysDelay = new Promise<void>((done) => (release = done));
    // 23 weekdays and weekends back from 23 October, one record each
    const records = Array.from({ length: 23 }, (_, i) =>
      record(i + 10, {
        id: uuid(300 + i),
        date: `2026-10-${String(23 - i).padStart(2, '0')}`,
      }),
    );
    const calls = serve({ records, daysDelay });
    await renderApp('/attendance?tab=history');
    const user = userEvent.setup();
    const list = await screen.findByRole('list', { name: 'Your records' });
    expect(within(list).getAllByRole('article')).toHaveLength(10);
    expect(screen.getByText('10 of 23 days shown')).toBeInTheDocument();
    // the summary covers the whole period, not only the loaded days
    expect(screen.getByRole('region', { name: 'Period summary' })).toHaveTextContent('23');

    await user.click(screen.getByRole('button', { name: 'Load more days' }));
    expect(await screen.findByText('Loading more days…')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Load more days' })).toBeDisabled();
    release();
    await waitFor(() => expect(within(list).getAllByRole('article')).toHaveLength(20));
    expect(calls.days.at(-1)!.searchParams.get('skip')).toBe('10');
    expect(screen.queryByText('Loading more days…')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Load more days' }));
    await waitFor(() => expect(within(list).getAllByRole('article')).toHaveLength(23));
    expect(calls.days.at(-1)!.searchParams.get('skip')).toBe('20');
    expect(screen.getByText('All 23 days shown')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Load more days' })).not.toBeInTheDocument();
  });

  it('loads the next page by itself when the end of the list scrolls into view', async () => {
    const observers: { cb: IntersectionObserverCallback; node?: Element }[] = [];
    class FakeObserver {
      entry: { cb: IntersectionObserverCallback; node?: Element };
      constructor(cb: IntersectionObserverCallback) {
        this.entry = { cb };
        observers.push(this.entry);
      }
      observe(node: Element) {
        this.entry.node = node;
      }
      disconnect() {}
    }
    vi.stubGlobal('IntersectionObserver', FakeObserver);
    try {
      const records = Array.from({ length: 12 }, (_, i) =>
        record(i + 10, { id: uuid(300 + i), date: `2026-10-${String(23 - i).padStart(2, '0')}` }),
      );
      const calls = serve({ records });
      await renderApp('/attendance?tab=history');
      const list = await screen.findByRole('list', { name: 'Your records' });
      await waitFor(() => expect(observers.some((o) => o.node)).toBe(true));
      const watching = observers.filter((o) => o.node).at(-1)!;
      act(() =>
        watching.cb(
          [{ isIntersecting: true } as IntersectionObserverEntry],
          {} as IntersectionObserver,
        ),
      );
      await waitFor(() => expect(within(list).getAllByRole('article')).toHaveLength(12));
      expect(calls.days.at(-1)!.searchParams.get('skip')).toBe('10');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('groups a split day into one card with its total, an 8-hour line and the status in words', async () => {
    serve({
      records: [
        record(1, { date: '2026-10-21', minutes: 300, startTime: '09:00', endTime: '14:00' }),
        record(2, {
          date: '2026-10-21',
          minutes: 180,
          startTime: '15:00',
          endTime: '18:00',
          checkInAt: '2026-10-21T13:00:00.000Z',
        }),
        record(3, { date: '2026-10-20', minutes: 360, endTime: '15:00' }),
        record(4, { date: '2026-10-19', minutes: 600, endTime: '19:00' }),
      ],
    });
    await renderApp('/attendance?tab=history');
    const list = await screen.findByRole('list', { name: 'Your records' });
    const days = within(list).getAllByRole('article');
    expect(days).toHaveLength(3);
    // newest first; the split day adds up to 8 h and is complete
    expect(days[0]).toHaveTextContent('8 h 0 min');
    expect(days[0]).toHaveTextContent('Complete');
    expect(within(days[0]!).getAllByRole('button', { name: 'Edit' })).toHaveLength(2);
    expect(days[1]).toHaveTextContent('Short');
    expect(days[1]).toHaveTextContent('Still to go2 h');
    expect(days[2]).toHaveTextContent('Overtime');
    expect(days[2]).toHaveTextContent('Over target+2 h');
    const summary = screen.getByRole('list', { name: 'Days by status' });
    expect(summary).toHaveTextContent('1Complete');
    expect(summary).toHaveTextContent('1Short');
    expect(summary).toHaveTextContent('1Overtime');
    expect(summary).not.toHaveTextContent('Almost there');
  });

  it('gives every status its own colour, and the summary tiles a filled icon circle in it', async () => {
    const fills = Object.values(LEVEL_STYLE).map((style) => style.fill);
    expect(new Set(fills).size).toBe(fills.length);
    serve({
      records: [
        record(1, { date: '2026-10-21', minutes: 480 }),
        record(2, { date: '2026-10-20', minutes: 600, endTime: '19:00' }),
      ],
    });
    await renderApp('/attendance?tab=history');
    const tiles = within(await screen.findByRole('list', { name: 'Days by status' })).getAllByRole(
      'listitem',
    );
    const circle = (tile: HTMLElement) => tile.querySelector('[aria-hidden="true"]');
    expect(circle(tiles[0]!)).toHaveClass('bg-success', 'text-success-foreground');
    expect(circle(tiles[1]!)).toHaveClass('bg-overtime', 'text-overtime-foreground');
  });

  it('treats a weekend as a day off: recorded time there is extra, never short', async () => {
    serve({ records: [record(1, { date: '2026-10-24', minutes: 180, endTime: '12:00' })] });
    await renderApp('/attendance?tab=history');
    const list = await screen.findByRole('list', { name: 'Your records' });
    const [day] = within(list).getAllByRole('article');
    expect(day).toHaveTextContent('Day off3 hrecorded');
    expect(day).toHaveTextContent('Overtime');
    expect(day).not.toHaveTextContent('Short');
  });

  it('sorts the days by hours, date or what needs attention, on the server', async () => {
    const calls = serve({
      records: [
        record(1, { date: '2026-10-21', minutes: 480 }),
        record(2, { date: '2026-10-20', minutes: 200 }),
        record(3, { date: '2026-10-19', minutes: 600 }),
      ],
    });
    await renderApp('/attendance?tab=history');
    const user = userEvent.setup();
    const list = await screen.findByRole('list', { name: 'Your records' });
    const firstDay = () => within(list).getAllByRole('article')[0]!;
    expect(firstDay()).toHaveTextContent('8 h 0 min');
    const sorted = async (option: string, first: string) => {
      await user.selectOptions(screen.getByLabelText('Sort by'), option);
      await waitFor(() => expect(firstDay()).toHaveTextContent(first));
    };
    await sorted('Fewest hours', '3 h 20 min');
    expect(calls.days.at(-1)!.searchParams.get('sort')).toBe('fewest');
    await sorted('Most hours', '10 h 0 min');
    await sorted('Oldest first', '10 h 0 min');
    expect(calls.days.at(-1)!.searchParams.get('sort')).toBe('oldest');
    await sorted('Needs attention first', 'Short');
    expect(calls.days.at(-1)!.searchParams.get('skip')).toBe('0');
  });

  it('refuses an invalid period without asking the server', async () => {
    const calls = serve();
    await renderApp('/attendance?tab=history');
    const user = userEvent.setup();
    await screen.findByText('No records in this period.');
    const before = calls.days.length;
    const to = screen.getByLabelText('To');
    await user.clear(to);
    await user.type(to, '2000-01-01');
    expect(await screen.findByText('Choose a valid period.')).toBeInTheDocument();
    expect(calls.days.length).toBe(before);
  });

  it('shows the error of a page that fails to load and keeps the days already shown', async () => {
    const records = Array.from({ length: 12 }, (_, i) =>
      record(i + 10, { id: uuid(300 + i), date: `2026-10-${String(23 - i).padStart(2, '0')}` }),
    );
    serve({ records });
    await renderApp('/attendance?tab=history');
    const user = userEvent.setup();
    const list = await screen.findByRole('list', { name: 'Your records' });
    server.use(http.get(`${API}/attendance/days`, () => errorResponse('INTERNAL_ERROR', 500)));
    await user.click(screen.getByRole('button', { name: 'Load more days' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(within(list).getAllByRole('article')).toHaveLength(10);
  });

  it('explains a missing employee record', async () => {
    serve({ employee: 'none' });
    await renderApp('/attendance?tab=history');
    expect(await screen.findByText(/no employee record for your account/)).toBeInTheDocument();
  });
});

describe('team', () => {
  it('shows who is working, done, on leave or not recorded', async () => {
    signInAs('manager');
    serve({
      presence: [
        presenceItem(1, { state: 'working', mode: 'remote', since: '08:30' }),
        presenceItem(2, { state: 'done', minutes: 480 }),
        presenceItem(3, { state: 'leave' }),
        presenceItem(4),
      ],
    });
    await renderApp('/attendance?tab=team');
    const list = await screen.findByRole('list', { name: 'Today' });
    const rows = within(list).getAllByRole('listitem');
    expect(rows).toHaveLength(4);
    expect(rows[0]).toHaveTextContent('Person1 Test');
    expect(rows[0]).toHaveTextContent('Remote · since 08:30');
    expect(rows[0]).toHaveTextContent('Working');
    expect(within(rows[0]!).getByText('Working')).toHaveClass('bg-info', 'text-info-foreground');
    expect(within(rows[2]!).getByText('On leave')).not.toHaveClass('bg-info');
    expect(rows[1]).toHaveTextContent('8 h 0 min');
    expect(rows[2]).toHaveTextContent('On leave');
    expect(rows[3]).toHaveTextContent('Not recorded');
  });

  it('counts everybody per state and loads the cards ten at a time', async () => {
    signInAs('manager');
    const calls = serve({
      presence: Array.from({ length: 12 }, (_, i) =>
        presenceItem(i + 1, i < 3 ? { state: 'working', since: '08:00', mode: 'office' } : {}),
      ),
    });
    await renderApp('/attendance?tab=team');
    const user = userEvent.setup();
    const list = await screen.findByRole('list', { name: 'Today' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(10);
    const counts = screen.getByRole('list', { name: 'People by state' });
    expect(counts).toHaveTextContent('3Working');
    expect(counts).toHaveTextContent('9Not recorded');
    expect(screen.getByText('10 of 12 people shown')).toBeInTheDocument();
    expect(calls.people.at(-1)!.searchParams.get('take')).toBe('10');
    await user.click(screen.getByRole('button', { name: 'Load more people' }));
    await waitFor(() => expect(within(list).getAllByRole('listitem')).toHaveLength(12));
    expect(calls.people.at(-1)!.searchParams.get('skip')).toBe('10');
    expect(screen.getByText('All 12 people shown')).toBeInTheDocument();
  });

  it('shows the hours large on a recorded card, the share of the 8 hours and what is left or over in words', async () => {
    signInAs('manager');
    serve({
      presence: [
        presenceItem(1, { state: 'done', minutes: 300, mode: 'remote' }),
        presenceItem(2, { state: 'done', minutes: 540, mode: 'office' }),
        presenceItem(3, { state: 'leave' }),
      ],
    });
    await renderApp('/attendance?tab=team');
    const list = await screen.findByRole('list', { name: 'Today' });
    const [short, over, leave] = within(list).getAllByRole('listitem');
    expect(short).toHaveTextContent('5 h 0 min of 8 h 0 min');
    expect(short).toHaveTextContent('63 %');
    expect(short).toHaveTextContent('Short');
    expect(short).toHaveTextContent('Remote');
    expect(over).toHaveTextContent('113 %');
    expect(over).toHaveTextContent('Overtime');
    expect(leave).toHaveTextContent('On leave today');
    expect(within(leave!).queryByTestId('target-bar')).not.toBeInTheDocument();
  });

  it('sorts who is in today by name or hours, and shows the 8-hour line for recorded days', async () => {
    signInAs('manager');
    serve({
      presence: [
        presenceItem(1, { state: 'done', minutes: 300 }),
        presenceItem(2, { state: 'done', minutes: 480 }),
        presenceItem(3, { state: 'working', since: '08:00', mode: 'office', minutes: 60 }),
      ],
    });
    await renderApp('/attendance?tab=team');
    const user = userEvent.setup();
    const list = await screen.findByRole('list', { name: 'Today' });
    const names = () =>
      within(list)
        .getAllByRole('listitem')
        .map((li) => li.textContent?.match(/Person\d/)?.[0]);
    expect(names()).toEqual(['Person3', 'Person1', 'Person2']);
    const rows = within(list).getAllByRole('listitem');
    expect(rows[0]).toHaveTextContent('1 h 0 min of 8 h 0 min');
    expect(rows[1]).toHaveTextContent('Short');
    expect(rows[2]).toHaveTextContent('Complete');
    const sortToday = screen.getAllByLabelText('Sort by')[0]!;
    await user.selectOptions(sortToday, 'Most hours');
    expect(names()).toEqual(['Person2', 'Person1', 'Person3']);
    await user.selectOptions(sortToday, 'Name (A–Z)');
    expect(names()).toEqual(['Person1', 'Person2', 'Person3']);
  });

  it('groups team records per person and day and sorts them by name', async () => {
    signInAs('manager');
    serve({
      records: [
        record(1, { employee: { id: OTHER, firstName: 'Dan', lastName: 'Zlatev' } }),
        record(2, { date: '2026-10-19' }),
      ],
    });
    await renderApp('/attendance?tab=team');
    const user = userEvent.setup();
    const list = await screen.findByRole('list', { name: 'Records' });
    const first = () => within(list).getAllByRole('article')[0]!;
    expect(first()).toHaveAccessibleName(/^Dan Zlatev/);
    const sorts = screen.getAllByLabelText('Sort by');
    await user.selectOptions(sorts.at(-1)!, 'Name (A–Z)');
    await waitFor(() => expect(first()).toHaveAccessibleName(/^Maria Ivanova/));
  });

  it('pages the team days ten at a time over everybody in scope', async () => {
    signInAs('manager');
    const records = Array.from({ length: 14 }, (_, i) =>
      record(i + 10, {
        id: uuid(300 + i),
        date: `2026-10-${String(20 - (i % 7)).padStart(2, '0')}`,
        employee:
          i < 7
            ? { id: OTHER, firstName: 'Dan', lastName: 'Zlatev' }
            : { id: ME, firstName: 'Maria', lastName: 'Ivanova' },
      }),
    );
    const calls = serve({ records });
    await renderApp('/attendance?tab=team');
    const user = userEvent.setup();
    const list = await screen.findByRole('list', { name: 'Records' });
    expect(within(list).getAllByRole('article')).toHaveLength(10);
    const query = calls.days.at(-1)!.searchParams;
    expect(query.get('employeeId')).toBeNull();
    expect(query.get('take')).toBe('10');
    expect(screen.getByText('10 of 14 days shown')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Load more days' }));
    await waitFor(() => expect(within(list).getAllByRole('article')).toHaveLength(14));
    expect(calls.days.at(-1)!.searchParams.get('skip')).toBe('10');
    expect(screen.getByText('All 14 days shown')).toBeInTheDocument();
  });

  it('lists the records of the people the server returns, with names', async () => {
    signInAs('manager');
    serve({
      records: [record(1, { employee: { id: OTHER, firstName: 'Dan', lastName: 'Dimitrov' } })],
    });
    await renderApp('/attendance?tab=team');
    expect(await screen.findByText('Dan Dimitrov')).toBeInTheDocument();
  });

  it('puts "Add a record for someone" next to the Records heading, the form right under it', async () => {
    signInAs('manager');
    serve({ presence: [presenceItem(1)] });
    await renderApp('/attendance?tab=team');
    const heading = await screen.findByRole('heading', { name: 'Records' });
    const user = userEvent.setup();
    const button = screen.getByRole('button', { name: 'Add a record for someone' });
    expect(heading.parentElement).toContainElement(button); // in the heading row
    await user.click(button);
    const form = screen.getByRole('form', { name: 'Add a period' });
    // the form card follows the heading row, before the period fields and the list
    expect(heading.parentElement!.nextElementSibling).toContainElement(form);
    expect(
      screen.queryByRole('button', { name: 'Add a record for someone' }),
    ).not.toBeInTheDocument();
  });

  it('gives employees no way to add records for anybody', async () => {
    serve();
    await renderApp('/attendance');
    await screen.findByRole('heading', { name: "Today's records" });
    expect(
      screen.queryByRole('button', { name: 'Add a record for someone' }),
    ).not.toBeInTheDocument();
  });

  it('lets people who can correct add a record for somebody', async () => {
    signInAs('hr');
    serve({ presence: [presenceItem(1)] });
    const bodies: unknown[] = [];
    server.use(
      http.post(`${API}/attendance/records`, async ({ request: r }) => {
        bodies.push(await r.json());
        return HttpResponse.json(record(1), { status: 201 });
      }),
    );
    const { unmount } = await renderApp('/attendance?tab=team');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Add a record for someone' }));
    const form = within(screen.getByRole('form', { name: 'Add a period' }));
    await user.selectOptions(form.getByLabelText('Person'), 'Person1 Test');
    await user.clear(form.getByLabelText('Date'));
    await user.type(form.getByLabelText('Date'), '2026-10-01');
    await user.type(form.getByLabelText('From'), '09:00');
    await user.type(form.getByLabelText('To'), '17:00');
    await user.click(form.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(bodies).toEqual([
        {
          employeeId: uuid(61),
          date: '2026-10-01',
          startTime: '09:00',
          endTime: '17:00',
          mode: 'office',
        },
      ]),
    );
    unmount();
  });

  it('shows an empty state and API errors', async () => {
    signInAs('manager');
    serve();
    server.use(http.get(`${API}/attendance/today/people`, () => errorResponse('FORBIDDEN', 403)));
    await renderApp('/attendance?tab=team');
    expect(await screen.findByText('You are not allowed to do this.')).toBeInTheDocument();
  });
});
