import { addDays } from '@intime/contracts';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it } from 'vitest';
import { wideScreen } from '@/testing/calendar-fixtures';
import { API, errorResponse, server, signedInHandlers, userWithRole } from '@/testing/server';
import { person, serveTeamWeek, THIS_WEEK, withTeamWeek } from '@/testing/team-week-fixtures';
import { expectDialogLocked, holdRequest, renderApp } from '@/testing/utils';

/* Who is in, who is away (docs/adr/0056-who-is-in.md). */

const PAGE = '/attendance?tab=week';
const main = () => within(screen.getByRole('main'));
const mine = () => within(screen.getByRole('list', { name: 'My week' }));
const dialog = () => within(screen.getByRole('dialog'));
const gone = () => waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

let restore: (() => void) | undefined;
afterEach(() => {
  restore?.();
  restore = undefined;
});

describe('the switch', () => {
  it('off: no tab, and the address falls back to the page', async () => {
    const asked: string[] = [];
    server.use(
      ...signedInHandlers(userWithRole('employee')),
      http.get(`${API}/team-week`, () => {
        asked.push('x');
        return errorResponse('NOT_FOUND', 404);
      }),
    );
    await renderApp(PAGE);
    expect(main().queryByRole('tab', { name: 'Who is in' })).not.toBeInTheDocument();
    expect(main().queryByText('My week')).not.toBeInTheDocument();
    expect(asked).toEqual([]);
  });

  it('on: the tab is there and says who sees my week', async () => {
    serveTeamWeek();
    await renderApp(PAGE);
    expect(main().getByRole('tab', { name: 'Who is in' })).toHaveAttribute('aria-selected', 'true');
    expect(
      main().getByText('Your managers, your team, HR and administrators see this.'),
    ).toBeInTheDocument();
  });
});

describe('my week', () => {
  it('changes one day with two taps, and back to usual', async () => {
    const { sent } = serveTeamWeek();
    await renderApp(PAGE);
    const user = userEvent.setup();
    await user.click(mine().getByRole('button', { name: /^Monday.*Office/ }));
    expect(dialog().getByRole('button', { name: 'Office' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(dialog().queryByRole('button', { name: /As usual/ })).not.toBeInTheDocument();
    await user.click(dialog().getByRole('button', { name: 'Remote' }));
    await gone();
    await user.click(await mine().findByRole('button', { name: /^Monday.*Remote/ }));
    await user.click(dialog().getByRole('button', { name: 'As usual (Office)' }));
    await gone();
    await mine().findByRole('button', { name: /^Monday.*Office/ });
    expect(sent).toEqual([
      { date: THIS_WEEK, place: 'remote' },
      { date: THIS_WEEK, place: null },
    ]);
  });

  it('sends nothing for the place that is already set', async () => {
    const { sent } = serveTeamWeek();
    await renderApp(PAGE);
    const user = userEvent.setup();
    await user.click(mine().getByRole('button', { name: /^Monday/ }));
    await user.click(dialog().getByRole('button', { name: 'Office' }));
    await gone();
    expect(sent).toEqual([]);
  });

  it('a day away is no button', async () => {
    serveTeamWeek();
    await renderApp(PAGE);
    expect(mine().getAllByRole('button')).toHaveLength(4);
    expect(mine().getByText('Away')).toBeInTheDocument();
  });

  it('a refused change stays open and says why', async () => {
    serveTeamWeek();
    server.use(
      http.put(`${API}/team-week/days/:date`, () =>
        errorResponse('VALIDATION_FAILED', 400, {
          details: [{ path: 'date', code: 'out_of_range', message: 'x' }],
        }),
      ),
    );
    await renderApp(PAGE);
    const user = userEvent.setup();
    await user.click(mine().getByRole('button', { name: /^Tuesday/ }));
    await user.click(dialog().getByRole('button', { name: 'Field work' }));
    expect(await dialog().findByRole('alert')).toHaveTextContent(
      'Only this week and the next four can be planned.',
    );
  });

  it('saves the usual week, one place per day, and locks the dialog while sending', async () => {
    const { sent } = serveTeamWeek();
    const hold = holdRequest();
    await renderApp(PAGE);
    const user = userEvent.setup();
    await user.click(main().getByRole('button', { name: 'My usual week' }));
    // a weekend day shows only for somebody who works then
    expect(dialog().getAllByRole('group')).toHaveLength(5);
    const wednesday = within(dialog().getByRole('group', { name: 'Wednesday' }));
    expect(wednesday.getByRole('radio', { name: 'Not set' })).toBeChecked();
    await user.click(wednesday.getByText('Field work'));
    await user.click(
      within(dialog().getByRole('group', { name: 'Monday' })).getByRole('radio', {
        name: 'Not set',
      }),
    );
    let waited = false;
    server.use(
      http.put(`${API}/team-week/usual`, async () => {
        if (!waited) {
          waited = true;
          await hold.held;
        }
        return undefined;
      }),
    );
    await user.click(dialog().getByRole('button', { name: 'Save' }));
    await expectDialogLocked(user, 'Cancel');
    hold.release();
    await gone();
    expect(sent).toEqual([{ places: [null, 'office', 'field', 'remote', 'remote', null, null] }]);
    expect(await mine().findByRole('button', { name: /^Wednesday.*Field work/ })).toBeVisible();
  });

  it('is left out for an account without an employee record', async () => {
    serveTeamWeek({ user: withTeamWeek(userWithRole('admin')), planning: false });
    await renderApp(PAGE);
    expect(main().queryByText('My week')).not.toBeInTheDocument();
    expect(main().getByRole('heading', { name: 'People' })).toBeInTheDocument();
  });
});

describe('my team', () => {
  it('on a phone: pick a day, one line per person', async () => {
    serveTeamWeek();
    await renderApp(PAGE);
    const user = userEvent.setup();
    expect(main().queryByRole('table')).not.toBeInTheDocument();
    await user.click(main().getByRole('radio', { name: /^Tuesday/ }));
    const [anna, ben] = within(main().getByRole('list', { name: 'My team' })).getAllByRole(
      'listitem',
    );
    expect(anna).toHaveTextContent('Anna Novak');
    expect(anna).toHaveTextContent('Office');
    expect(anna).toHaveTextContent('Half day');
    expect(ben).not.toHaveTextContent('Half day');
    expect(main().getByRole('list', { name: 'How many people are where' })).toHaveTextContent(
      '2 Office',
    );
    await user.click(main().getByRole('radio', { name: /^Thursday/ }));
    expect(
      within(main().getByRole('list', { name: 'My team' })).getAllByRole('listitem')[0],
    ).toHaveTextContent('Away');
  });

  it('on a computer: names and days side by side', async () => {
    restore = wideScreen();
    serveTeamWeek();
    await renderApp(PAGE);
    const table = within(main().getByRole('table', { name: 'My team' }));
    const row = within(table.getByRole('row', { name: /Ben Novak/ }));
    expect(row.getAllByRole('cell').map((c) => c.textContent)).toEqual([
      'Remote',
      'Office',
      'Field work',
      'Office',
      'Away',
    ]);
    const totals = within(table.getByRole('row', { name: /In the office/ }));
    expect(totals.getAllByRole('cell').map((c) => c.textContent)).toEqual([
      '1',
      '2',
      '0',
      '1',
      '0',
    ]);
  });

  it('moves between this week and four weeks ahead, no further', async () => {
    const { weeks } = serveTeamWeek();
    await renderApp(PAGE);
    const user = userEvent.setup();
    const next = main().getByRole('button', { name: 'Next week' });
    expect(main().getByRole('button', { name: 'Previous week' })).toBeDisabled();
    for (let i = 1; i <= 4; i++) {
      await user.click(next);
      await waitFor(() => expect(weeks).toContain(addDays(THIS_WEEK, 7 * i)));
    }
    expect(next).toBeDisabled();
    await user.click(main().getByRole('button', { name: 'This week' }));
    expect(next).toBeEnabled();
    expect(new Set(weeks).size).toBe(5);
  });

  it('loads more people with a button', async () => {
    const many = Array.from({ length: 5 }, (_, i) =>
      person(i + 1, `P${i}`, ['office', 'office', 'office', 'office', 'office']),
    );
    serveTeamWeek({ team: many, pageSize: 3 });
    await renderApp(PAGE);
    const rows = () =>
      within(main().getByRole('list', { name: 'My team' })).getAllByRole('listitem');
    expect(rows()).toHaveLength(3);
    expect(main().getByText('3 of 5')).toBeInTheDocument();
    await userEvent.click(main().getByRole('button', { name: 'Load more people' }));
    await waitFor(() => expect(rows()).toHaveLength(5));
    expect(main().queryByRole('button', { name: 'Load more people' })).not.toBeInTheDocument();
  });

  it('says so when there is nobody, and offers to try again after an error', async () => {
    serveTeamWeek({ team: [], failFirst: true });
    await renderApp(PAGE);
    await userEvent.click(main().getByRole('button', { name: 'Try again' }));
    expect(await main().findByText(/^Nobody to show yet/)).toBeInTheDocument();
  });
});

describe('the dashboard card', () => {
  const layout = () =>
    server.use(
      http.get(`${API}/dashboard/layout`, () =>
        HttpResponse.json({ widgets: ['stat_team_week'], spans: [2], canEdit: false }),
      ),
    );

  it('says how many are in the office today and where the others are', async () => {
    serveTeamWeek({
      team: [
        person(1, 'Anna', Array(5).fill('office')),
        person(2, 'Ben', Array(5).fill('remote')),
        person(3, 'Cem', Array(5).fill('away')),
      ],
    });
    layout();
    await renderApp('/');
    const card = main().getByRole('link', { name: /Who is in/ });
    expect(card).toHaveAttribute('href', '/attendance?tab=week');
    expect(card).toHaveAccessibleName(/of 3 people in the office today/);
  });

  it('is not there while the switch is off', async () => {
    server.use(...signedInHandlers(userWithRole('employee')));
    layout();
    await renderApp('/');
    expect(main().queryByText('Who is in')).not.toBeInTheDocument();
  });
});
