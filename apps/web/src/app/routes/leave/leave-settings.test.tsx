import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import {
  ANNUAL,
  balances,
  leaveType,
  serve,
  serveSettings,
  signInAs,
  TYPES,
} from '@/testing/leave-fixtures';
import { uuid } from '@/testing/person-fixtures';
import { API, errorResponse, server } from '@/testing/server';
import { expectDialogLocked, holdRequest, renderApp } from '@/testing/utils';

describe('settings (HR)', () => {
  it('is only for people who manage leave', async () => {
    signInAs('manager');
    serve();
    await renderApp('/leave?tab=settings');
    await screen.findByText('Leave balance');
    expect(screen.queryByText('Leave types')).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Settings' })).not.toBeInTheDocument();
  });

  it('lists leave types, marking the built-in ones', async () => {
    signInAs('hr');
    serveSettings();
    await renderApp('/leave?tab=settings');
    const list = await screen.findByRole('list', { name: 'Leave types' });
    expect(within(list).getByText('Annual leave').closest('li')).toHaveTextContent('Built in');
    const fact = (name: string, term: string) =>
      within(within(list).getByText(name).closest('li')!).getByText(term).nextElementSibling;
    expect(fact('Annual leave', 'Per year')).toHaveTextContent('20 days');
    expect(fact('Annual leave', 'Carry-over')).toHaveTextContent('5 days');
    expect(fact('Annual leave', 'Approval')).toHaveTextContent('Needed');
    expect(fact('Sick leave', 'Per year')).toHaveTextContent('No limit');
    expect(fact('Sick leave', 'Carry-over')).toHaveTextContent('None');
    expect(fact('Sick leave', 'Approval')).toHaveTextContent('Automatic');
    expect(screen.queryByRole('heading', { name: 'Inactive' })).not.toBeInTheDocument();
    expect(within(list).getByText('Study leave').closest('li')).not.toHaveTextContent('Built in');
  });

  it('adds a custom type, sending the policy only when it counts against a balance', async () => {
    signInAs('hr');
    serveSettings();
    const bodies: unknown[] = [];
    server.use(
      http.post(
        `${API}/leave/types`,
        async ({ request: r }) => (
          bodies.push(await r.json()),
          HttpResponse.json(TYPES[3], { status: 201 })
        ),
      ),
    );
    await renderApp('/leave?tab=settings');
    const user = userEvent.setup();
    await screen.findByText('Leave types');
    await user.click(await screen.findByRole('button', { name: 'Add type' }));
    let form = await screen.findByRole('dialog', { name: 'Add leave type' });
    await user.click(within(form).getByRole('button', { name: 'Save' }));
    expect(await within(form).findByText('This field is required.')).toBeInTheDocument();
    expect(bodies).toEqual([]);
    await user.type(within(form).getByLabelText('Name'), 'Sabbatical');
    await user.click(within(form).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(await screen.findByText('Leave type saved.')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(bodies[0]).toEqual({
      name: 'Sabbatical',
      tracksBalance: false,
      requiresApproval: true,
      isSick: false,
      color: 'primary',
    });

    await user.click(await screen.findByRole('button', { name: 'Add type' }));
    form = await screen.findByRole('dialog', { name: 'Add leave type' });
    await user.type(within(form).getByLabelText('Name'), 'Extra days');
    expect(within(form).getByRole('radio', { name: 'Orange' })).toBeChecked();
    await user.click(within(form).getByRole('radio', { name: 'Blue' }));
    expect(within(form).queryByLabelText('Days per year')).not.toBeInTheDocument();
    await user.click(within(form).getByLabelText('Counts against a yearly allowance'));
    await user.clear(within(form).getByLabelText('Days per year'));
    await user.type(within(form).getByLabelText('Days per year'), '1.25');
    await user.click(within(form).getByRole('button', { name: 'Save' }));
    expect(await within(form).findByText('Use whole or half days.')).toBeInTheDocument();
    await user.clear(within(form).getByLabelText('Days per year'));
    await user.type(within(form).getByLabelText('Days per year'), '3.5');
    await user.click(within(form).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(bodies).toHaveLength(2));
    expect(bodies[1]).toMatchObject({
      name: 'Extra days',
      color: 'info',
      tracksBalance: true,
      allowanceDays: 3.5,
      carryOverMaxDays: 0,
    });
  });

  it('edits a built-in type without offering what defines it, and explains refusals', async () => {
    signInAs('hr');
    serveSettings();
    const bodies: unknown[] = [];
    server.use(
      http.patch(`${API}/leave/types/${ANNUAL}`, async ({ request: r }) => {
        bodies.push(await r.json());
        return errorResponse('CONFLICT', 409, { params: { field: 'in_use' } });
      }),
    );
    await renderApp('/leave?tab=settings');
    const user = userEvent.setup();
    const row = (await screen.findByText('Annual leave')).closest('li')!;
    await user.click(within(row).getByRole('button', { name: 'Edit Annual leave' }));
    const edit = await screen.findByRole('dialog', { name: 'Edit Annual leave' });
    expect(within(edit).queryByLabelText('Name')).not.toBeInTheDocument();
    expect(
      within(edit).queryByLabelText('Sick leave (no reason is stored)'),
    ).not.toBeInTheDocument();
    expect(
      within(edit).queryByLabelText('Counts against a yearly allowance'),
    ).not.toBeInTheDocument();
    expect(within(edit).getByLabelText('Days per year')).toHaveValue('20');
    await user.clear(within(edit).getByLabelText('Days per year'));
    await user.type(within(edit).getByLabelText('Days per year'), '25');
    await user.click(within(edit).getByRole('button', { name: 'Save' }));
    expect(await within(edit).findByText(/already has requests/)).toBeInTheDocument();
    expect(within(edit).getByLabelText('Days per year')).toHaveValue('25'); // nothing is lost
    expect(bodies[0]).toEqual({
      requiresApproval: true,
      color: 'success',
      allowanceDays: 25,
      carryOverMaxDays: 5,
      isActive: true,
    });
  });

  it('saves a type whose emptied allowance is hidden by the switch', async () => {
    signInAs('hr');
    serveSettings();
    const bodies: unknown[] = [];
    server.use(
      http.post(`${API}/leave/types`, async ({ request: r }) => {
        bodies.push(await r.json());
        return HttpResponse.json(TYPES[3], { status: 201 });
      }),
    );
    await renderApp('/leave?tab=settings');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Add type' }));
    const form = within(await screen.findByRole('dialog', { name: 'Add leave type' }));
    await user.type(form.getByLabelText('Name'), 'Extra days');
    const tracks = form.getByLabelText('Counts against a yearly allowance');
    await user.click(tracks);
    await user.clear(form.getByLabelText('Days per year'));
    await user.click(tracks);
    await user.click(form.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0]).toMatchObject({ name: 'Extra days', tracksBalance: false });
    expect(bodies[0]).not.toHaveProperty('allowanceDays');
  });

  it('keeps the dialog open while a type is being saved', async () => {
    signInAs('hr');
    serveSettings();
    const pending = holdRequest();
    server.use(
      http.patch(`${API}/leave/types/:id`, async () => {
        await pending.held;
        return HttpResponse.json(TYPES[0]);
      }),
    );
    await renderApp('/leave?tab=settings');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Edit Study leave' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit Study leave' });
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    await expectDialogLocked(user, 'Cancel');
    pending.release();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('sends nothing when the dialog is cancelled or closed with Escape', async () => {
    signInAs('hr');
    serveSettings();
    let sent = 0;
    server.use(
      http.patch(`${API}/leave/types/:id`, () => {
        sent += 1;
        return HttpResponse.json(TYPES[0]);
      }),
    );
    await renderApp('/leave?tab=settings');
    const user = userEvent.setup();
    const button = await screen.findByRole('button', { name: 'Edit Study leave' });
    await user.click(button);
    let dialog = await screen.findByRole('dialog', { name: 'Edit Study leave' });
    await user.type(within(dialog).getByLabelText('Name'), ' changed');
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await user.click(button);
    dialog = await screen.findByRole('dialog', { name: 'Edit Study leave' });
    expect(within(dialog).getByLabelText('Name')).toHaveValue('Study leave'); // starts afresh
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(sent).toBe(0);
  });

  it('lists inactive types apart and can switch one on again', async () => {
    signInAs('hr');
    serveSettings();
    const old = leaveType(uuid(5), { name: 'Old type', isActive: false });
    const bodies: unknown[] = [];
    server.use(
      http.get(`${API}/leave/types`, () => HttpResponse.json([...TYPES, old])),
      http.patch(`${API}/leave/types/${uuid(5)}`, async ({ request: r }) => {
        bodies.push(await r.json());
        return HttpResponse.json({ ...old, isActive: true });
      }),
    );
    await renderApp('/leave?tab=settings');
    const user = userEvent.setup();
    const inactive = await screen.findByRole('list', { name: 'Inactive' });
    expect(within(inactive).getAllByRole('listitem')).toHaveLength(1);
    const active = screen.getByRole('list', { name: 'Leave types' });
    expect(within(active).queryByText('Old type')).not.toBeInTheDocument();
    await user.click(within(inactive).getByRole('button', { name: 'Edit Old type' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit Old type' });
    const toggle = within(dialog).getByRole('switch', { name: 'Active' });
    expect(toggle).not.toBeChecked();
    await user.click(toggle);
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0]).toMatchObject({ name: 'Old type', isActive: true });
  });

  it('says so when the types cannot be loaded, and tries again', async () => {
    signInAs('hr');
    serveSettings();
    let broken = true;
    server.use(
      http.get(`${API}/leave/types`, () =>
        broken ? errorResponse('INTERNAL', 500) : HttpResponse.json(TYPES),
      ),
    );
    await renderApp('/leave?tab=settings');
    const retry = await screen.findByRole('button', { name: 'Try again' });
    expect(screen.queryByRole('list', { name: 'Leave types' })).not.toBeInTheDocument();
    broken = false;
    await userEvent.setup().click(retry);
    expect(await screen.findByRole('list', { name: 'Leave types' })).toBeInTheDocument();
  });

  const cardOf = async (title: string) =>
    (await screen.findByRole('heading', { name: title })).closest<HTMLElement>('.glass')!;

  it('saves the workspace settings and confirms at the bottom of the screen', async () => {
    signInAs('hr');
    serveSettings();
    const bodies: unknown[] = [];
    server.use(
      http.put(`${API}/leave/settings`, async ({ request: r }) => {
        const body = (await r.json()) as object;
        bodies.push(body);
        return HttpResponse.json(body);
      }),
    );
    await renderApp('/leave?tab=settings');
    const user = userEvent.setup();
    const card = within(await cardOf('Workspace settings'));
    const country = await card.findByLabelText('Default holiday country');
    expect(country).toHaveValue('BG');
    await user.click(card.getByRole('switch', { name: /Hide the type of sick leave/ }));
    await user.selectOptions(country, 'No default country');
    await user.click(card.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Workspace settings saved.')).toBeInTheDocument();
    expect(bodies).toEqual([{ hideSickTypeFromTeam: true, defaultCountry: null }]);

    // "Other country" without a code is unfinished, never "no default"
    await user.selectOptions(country, 'Other country');
    await user.click(card.getByRole('button', { name: 'Save' }));
    expect(await card.findByText('This field is required.')).toBeInTheDocument();
    await user.type(card.getByLabelText('Country code'), 'D1');
    await user.click(card.getByRole('button', { name: 'Save' }));
    expect(await card.findByText('Use a two-letter country code.')).toBeInTheDocument();
    expect(bodies).toHaveLength(1);
    await user.clear(card.getByLabelText('Country code'));
    await user.type(card.getByLabelText('Country code'), 'fr');
    await user.click(card.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(country).toHaveValue('FR'));
    expect(bodies[1]).toEqual({ hideSickTypeFromTeam: true, defaultCountry: 'FR' });
  });

  it('says when the workspace settings cannot be read and tries again', async () => {
    signInAs('hr');
    serveSettings();
    let broken = true;
    server.use(
      http.get(`${API}/leave/settings`, () =>
        broken
          ? errorResponse('INTERNAL', 500)
          : HttpResponse.json({ hideSickTypeFromTeam: true, defaultCountry: null }),
      ),
    );
    await renderApp('/leave?tab=settings');
    const card = within(await cardOf('Workspace settings'));
    const retry = await card.findByRole('button', { name: 'Try again' });
    broken = false;
    await userEvent.setup().click(retry);
    expect(await card.findByRole('switch')).toBeChecked();
    expect(card.getByLabelText('Default holiday country')).toHaveDisplayValue('No default country');
  });

  it('adjusts a balance, showing the days left before and after', async () => {
    signInAs('hr');
    serveSettings();
    const asked: URL[] = [];
    const bodies: { delta: number }[] = [];
    let remaining = 14.5;
    server.use(
      http.get(`${API}/leave/balances`, ({ request: r }) => {
        const url = new URL(r.url);
        if (url.searchParams.has('employeeId')) asked.push(url);
        return HttpResponse.json(balances({ remaining }));
      }),
      http.post(`${API}/leave/balances/adjustments`, async ({ request: r }) => {
        const body = (await r.json()) as { delta: number };
        bodies.push(body);
        remaining += body.delta;
        return HttpResponse.json(balances({ remaining }).balances[0], { status: 201 });
      }),
    );
    await renderApp('/leave?tab=settings');
    const user = userEvent.setup();
    const card = within(await cardOf('Adjust a balance'));
    const submit = card.getByRole('button', { name: 'Adjust balance' });
    await user.click(submit);
    expect(await card.findAllByText('This field is required.')).toHaveLength(2);
    expect(asked).toHaveLength(0);

    await card.findByRole('option', { name: 'Dan Test' }); // the people load after the card
    await user.selectOptions(card.getByLabelText('Employee'), 'Dan Test');
    expect((await card.findByText('Left now')).nextElementSibling).toHaveTextContent('14.5 days');
    expect(card.queryByText('After the change')).not.toBeInTheDocument();
    await user.click(card.getByRole('radio', { name: 'Remove' }));
    await user.type(card.getByLabelText('Days'), '2');
    expect(card.getByText('After the change').nextElementSibling).toHaveTextContent('12.5 days');
    await user.click(submit);
    expect(await screen.findByText('Balance adjusted: 12.5 days left.')).toBeInTheDocument();
    expect(bodies[0]).toMatchObject({ employeeId: uuid(70), leaveTypeId: ANNUAL, delta: -2 });
    expect(card.getByLabelText('Days')).toHaveValue('');
    await waitFor(() =>
      expect(card.getByText('Left now').nextElementSibling).toHaveTextContent('12.5 days'),
    );
  });

  it('never reads the balance of another year, which would create it', async () => {
    signInAs('hr');
    serveSettings();
    const years: (string | null)[] = [];
    server.use(
      http.get(`${API}/leave/balances`, ({ request: r }) => {
        const query = new URL(r.url).searchParams;
        if (query.has('employeeId')) years.push(query.get('year'));
        return HttpResponse.json(balances());
      }),
    );
    await renderApp('/leave?tab=settings');
    const user = userEvent.setup();
    const card = within(await cardOf('Adjust a balance'));
    await user.click(card.getByRole('button', { name: 'Next year' }));
    await card.findByRole('option', { name: 'Dan Test' }); // the people load after the card
    await user.selectOptions(card.getByLabelText('Employee'), 'Dan Test');
    expect(await card.findByText(/only shown for the current year/)).toBeInTheDocument();
    expect(card.queryByText('Left now')).not.toBeInTheDocument();
    expect(years).toEqual([]);
  });

  it('keeps the input and says why when an adjustment is refused', async () => {
    signInAs('hr');
    serveSettings();
    server.use(
      http.post(`${API}/leave/balances/adjustments`, () =>
        errorResponse('VALIDATION_FAILED', 400, {
          details: [{ path: 'delta', code: 'below_zero', message: 'x' }],
        }),
      ),
    );
    await renderApp('/leave?tab=settings');
    const user = userEvent.setup();
    const card = within(await cardOf('Adjust a balance'));
    await card.findByRole('option', { name: 'Dan Test' }); // the people load after the card
    await user.selectOptions(card.getByLabelText('Employee'), 'Dan Test');
    await user.click(card.getByRole('radio', { name: 'Remove' }));
    await user.type(card.getByLabelText('Days'), '60');
    await user.click(card.getByRole('button', { name: 'Adjust balance' }));
    expect(await card.findByText(/cannot go below zero/)).toBeInTheDocument();
    expect(card.getByLabelText('Days')).toHaveValue('60');
    await user.type(card.getByLabelText('Days'), '{Backspace}');
    expect(card.queryByText(/cannot go below zero/)).not.toBeInTheDocument();
  });
});
