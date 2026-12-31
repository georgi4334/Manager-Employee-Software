import type { Holiday } from '@intime/contracts';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { serveSettings, signInAs } from '@/testing/leave-fixtures';
import { uuid } from '@/testing/person-fixtures';
import { API, errorResponse, server } from '@/testing/server';
import { expectDialogLocked, holdRequest, renderApp } from '@/testing/utils';

describe('settings (HR)', () => {
  const holidayGroup = () => screen.findByRole('group', { name: 'Public holidays' });

  it('shows holidays by month with translated names, for the workspace country', async () => {
    signInAs('hr');
    const queries = serveSettings();
    server.use(
      http.get(`${API}/leave/settings`, () =>
        HttpResponse.json({ hideSickTypeFromTeam: false, defaultCountry: 'DE' }),
      ),
    );
    await renderApp('/leave?tab=settings');
    const group = await holidayGroup();
    expect(
      within(group)
        .getAllByRole('heading')
        .map((h) => h.textContent),
    ).toEqual(['January', 'May', 'December']);
    expect(within(group).getByText("New Year's Day")).toBeInTheDocument();
    expect(
      within(group).getByText('Day off for Day of Bulgarian Education and Culture'),
    ).toBeInTheDocument();
    expect(within(group).getByText('Office party').closest('li')).toHaveTextContent(
      'Company day, Half day',
    );
    expect(within(group).getByText('2 public holidays')).toBeInTheDocument();
    expect(within(group).getByText('1 company day')).toBeInTheDocument();
    // the workspace's country from the first request on, never a hard-coded one
    expect(queries.map((q) => q.searchParams.get('country'))).toEqual(['DE']);
    expect(queries[0]?.searchParams.get('year')).toMatch(/^\d{4}$/);
    expect(screen.getByLabelText('Country')).toHaveValue('DE');
  });

  it('keeps the days of a month under its heading and counts them when there are several', async () => {
    signInAs('hr');
    serveSettings();
    const day = (n: number, date: string, name: string): Holiday => ({
      id: uuid(n),
      date,
      key: null,
      name,
      compensates: null,
      country: null,
      halfDay: false,
    });
    server.use(
      http.get(`${API}/leave/holidays`, () =>
        HttpResponse.json([
          day(301, '2026-04-10', 'First'),
          day(302, '2026-04-13', 'Second'),
          day(303, '2026-06-01', 'Third'),
        ]),
      ),
    );
    await renderApp('/leave?tab=settings');
    const group = await holidayGroup();
    const month = (name: string) =>
      within(within(group).getByRole('heading', { name }).closest('section')!);
    expect(month('April').getAllByRole('listitem')).toHaveLength(2);
    expect(month('April').getByText('Second')).toBeInTheDocument();
    expect(month('April').getByText('2 days')).toBeInTheDocument();
    expect(month('June').getAllByRole('listitem')).toHaveLength(1);
    expect(month('June').queryByText('1 day')).not.toBeInTheDocument();
  });

  it('asks for the chosen country and year, and for other countries by their code', async () => {
    signInAs('hr');
    const queries = serveSettings();
    await renderApp('/leave?tab=settings');
    const user = userEvent.setup();
    await holidayGroup();
    const year = Number(queries[0]!.searchParams.get('year'));
    const asked = () => {
      const q = queries.at(-1)!.searchParams;
      return [q.get('country'), q.get('year')];
    };
    // the first of the page: "Adjust a balance" has a year of its own
    const stepper = screen.getAllByRole('group', { name: 'Year' })[0]!;
    await user.click(within(stepper).getByRole('button', { name: 'Next year' }));
    await waitFor(() => expect(asked()).toEqual(['BG', String(year + 1)]));
    const country = screen.getByLabelText('Country');
    await user.selectOptions(country, 'Germany');
    await waitFor(() => expect(asked()).toEqual(['DE', String(year + 1)]));
    const before = queries.length;
    await user.selectOptions(country, 'Other country');
    await user.type(screen.getByLabelText('Country code'), 'F1');
    expect(await screen.findByText('Use a two-letter country code.')).toBeInTheDocument();
    expect(queries).toHaveLength(before); // nothing is asked for an unfinished code
    expect(screen.queryByRole('group', { name: 'Public holidays' })).not.toBeInTheDocument();
    await user.clear(screen.getByLabelText('Country code'));
    await user.type(screen.getByLabelText('Country code'), 'fr');
    await waitFor(() => expect(asked()).toEqual(['FR', String(year + 1)]));
    expect(
      await screen.findByText(/no built-in holidays for this country \(France\)/),
    ).toBeInTheDocument();
  });

  it('adds a company day in a dialog and shows its year', async () => {
    signInAs('hr');
    const queries = serveSettings();
    const bodies: unknown[] = [];
    server.use(
      http.post(`${API}/leave/holidays`, async ({ request: r }) => {
        bodies.push(await r.json());
        return HttpResponse.json({}, { status: 201 });
      }),
    );
    await renderApp('/leave?tab=settings');
    const user = userEvent.setup();
    await holidayGroup();
    await user.click(screen.getByRole('button', { name: 'Add company day' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add company day' });
    const add = within(dialog).getByRole('button', { name: 'Add' });
    await user.click(add);
    expect(await within(dialog).findAllByText('This field is required.')).toHaveLength(2);
    await user.type(within(dialog).getByLabelText('Date'), '2030-12-24');
    await user.type(within(dialog).getByLabelText('Name'), 'Office closed');
    // "Other country" without a code must not quietly become "everyone"
    await user.selectOptions(within(dialog).getByLabelText('Applies to'), 'Other country');
    await user.click(add);
    expect(await within(dialog).findByText('This field is required.')).toBeInTheDocument();
    expect(bodies).toEqual([]);
    await user.selectOptions(within(dialog).getByLabelText('Applies to'), 'Everyone');
    await user.click(add);
    await waitFor(() =>
      expect(bodies).toEqual([
        { date: '2030-12-24', name: 'Office closed', country: null, halfDay: false },
      ]),
    );
    expect(await screen.findByText('Company day added.')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(queries.at(-1)?.searchParams.get('year')).toBe('2030'));
    expect(queries.at(-1)?.searchParams.get('country')).toBe('BG');
  });

  it('sends a half day for one country and moves the list to that country', async () => {
    signInAs('hr');
    const queries = serveSettings();
    const bodies: unknown[] = [];
    server.use(
      http.post(`${API}/leave/holidays`, async ({ request: r }) => {
        bodies.push(await r.json());
        return HttpResponse.json({}, { status: 201 });
      }),
    );
    await renderApp('/leave?tab=settings');
    const user = userEvent.setup();
    await holidayGroup();
    await user.click(screen.getByRole('button', { name: 'Add company day' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add company day' });
    await user.type(within(dialog).getByLabelText('Date'), '2030-07-14');
    await user.type(within(dialog).getByLabelText('Name'), 'Bastille Day');
    await user.selectOptions(within(dialog).getByLabelText('Applies to'), 'Other country');
    await user.type(within(dialog).getByLabelText('Country code'), 'fr');
    await user.click(within(dialog).getByRole('switch', { name: 'Half day' }));
    await user.click(within(dialog).getByRole('button', { name: 'Add' }));
    await waitFor(() =>
      expect(bodies).toEqual([
        { date: '2030-07-14', name: 'Bastille Day', country: 'FR', halfDay: true },
      ]),
    );
    await waitFor(() => expect(queries.at(-1)?.searchParams.get('country')).toBe('FR'));
    expect(screen.getByLabelText('Country')).toHaveDisplayValue('France');
  });

  it('keeps the dialog and what was typed when the date is taken', async () => {
    signInAs('hr');
    serveSettings();
    server.use(
      http.post(`${API}/leave/holidays`, () =>
        errorResponse('CONFLICT', 409, { params: { field: 'date' } }),
      ),
    );
    await renderApp('/leave?tab=settings');
    const user = userEvent.setup();
    await holidayGroup();
    await user.click(screen.getByRole('button', { name: 'Add company day' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add company day' });
    await user.type(within(dialog).getByLabelText('Date'), '2030-12-24');
    await user.type(within(dialog).getByLabelText('Name'), 'Dup');
    await user.click(within(dialog).getByRole('button', { name: 'Add' }));
    expect(
      await within(dialog).findByText('A holiday already exists on this date.'),
    ).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Name')).toHaveValue('Dup');
  });

  it('deletes a company day only after a question; built-in days cannot be deleted', async () => {
    signInAs('hr');
    serveSettings();
    const deleted: string[] = [];
    server.use(
      http.delete(`${API}/leave/holidays/:id`, ({ params }) => {
        deleted.push(String(params.id));
        return new HttpResponse(null, { status: 204 });
      }),
    );
    await renderApp('/leave?tab=settings');
    const user = userEvent.setup();
    const group = await holidayGroup();
    expect(within(group).getAllByRole('button')).toHaveLength(1); // only the company day
    const bin = within(group).getByRole('button', { name: 'Delete Office party' });
    await user.click(bin);
    let dialog = await screen.findByRole('dialog', { name: 'Delete Office party?' });
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(deleted).toEqual([]);
    await user.click(bin);
    dialog = await screen.findByRole('dialog', { name: 'Delete Office party?' });
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
    expect(await screen.findByText('Company day deleted.')).toBeInTheDocument();
    expect(deleted).toEqual([uuid(300)]);
  });

  it('keeps its dialogs open while a company day is being added or deleted', async () => {
    signInAs('hr');
    serveSettings();
    const adding = holdRequest();
    const deleting = holdRequest();
    server.use(
      http.post(`${API}/leave/holidays`, async () => {
        await adding.held;
        return errorResponse('CONFLICT', 409, { params: { field: 'date' } });
      }),
      http.delete(`${API}/leave/holidays/:id`, async () => {
        await deleting.held;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    await renderApp('/leave?tab=settings');
    const user = userEvent.setup();
    const group = await holidayGroup();
    await user.click(screen.getByRole('button', { name: 'Add company day' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add company day' });
    await user.type(within(dialog).getByLabelText('Date'), '2030-12-24');
    await user.type(within(dialog).getByLabelText('Name'), 'Dup');
    await user.click(within(dialog).getByRole('button', { name: 'Add' }));
    await expectDialogLocked(user, 'Cancel');
    adding.release();
    await within(dialog).findByText('A holiday already exists on this date.');
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    await user.click(within(group).getByRole('button', { name: 'Delete Office party' }));
    const question = await screen.findByRole('dialog', { name: 'Delete Office party?' });
    await user.click(within(question).getByRole('button', { name: 'Delete' }));
    await expectDialogLocked(user, 'Cancel');
    deleting.release();
    expect(await screen.findByText('Company day deleted.')).toBeInTheDocument();
  });

  it('says so when the holidays cannot be loaded, and tries again', async () => {
    signInAs('hr');
    serveSettings();
    let broken = true;
    server.use(
      http.get(`${API}/leave/holidays`, () =>
        broken ? errorResponse('INTERNAL', 500) : HttpResponse.json([]),
      ),
    );
    await renderApp('/leave?tab=settings');
    const retry = await screen.findByRole('button', { name: 'Try again' });
    broken = false;
    await userEvent.setup().click(retry);
    expect(await holidayGroup()).toBeInTheDocument();
  });
});
