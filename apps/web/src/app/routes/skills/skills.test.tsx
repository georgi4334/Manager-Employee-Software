import type { PersonSkills, SkillCatalog, SkillPeople } from '@intime/contracts';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { initTestI18n } from '@/testing/i18n';
import {
  API,
  errorResponse,
  server,
  signedInHandlers,
  userWithPermissions,
  userWithRole,
} from '@/testing/server';
import {
  catalog,
  DAN,
  DOCKER,
  managed,
  ME,
  OLD,
  person,
  rating,
  REACT,
  uuid,
} from '@/testing/skills-fixtures';
import { expectDialogLocked, holdRequest, renderApp } from '@/testing/utils';

function serve(opts: { cat?: SkillCatalog; mine?: PersonSkills; people?: SkillPeople } = {}) {
  const calls = {
    people: [] as URL[],
    put: [] as unknown[],
    del: [] as string[],
  };
  let mine = opts.mine ?? person();
  const without = (skillId: string) => mine.ratings.filter((r) => r.skillId !== skillId);
  server.use(
    http.get(`${API}/employees/me`, () =>
      HttpResponse.json({ id: ME.id, firstName: 'Maria', lastName: 'Mine' }),
    ),
    http.get(`${API}/skills/catalog`, () => HttpResponse.json(opts.cat ?? catalog())),
    http.get(`${API}/skills/employees/:id`, ({ params }) =>
      HttpResponse.json(params.id === ME.id ? mine : person({ employee: DAN })),
    ),
    http.put(`${API}/skills/employees/:id/ratings/:skillId`, async ({ request, params }) => {
      const { level } = (await request.json()) as { level: number };
      const skillId = String(params.skillId);
      calls.put.push({ skillId, level });
      mine = { ...mine, ratings: [...without(skillId), rating(skillId, level)] };
      return HttpResponse.json(mine);
    }),
    http.delete(`${API}/skills/employees/:id/ratings/:skillId`, ({ params }) => {
      calls.del.push(String(params.skillId));
      mine = { ...mine, ratings: without(String(params.skillId)) };
      return HttpResponse.json(mine);
    }),
    http.get(`${API}/skills/people`, ({ request }) => {
      calls.people.push(new URL(request.url));
      return HttpResponse.json(
        opts.people ?? {
          items: [
            { employee: DAN, ratings: [rating(REACT, 4, { selfAssessed: false })], canEdit: true },
          ],
          total: 1,
          page: 1,
          pageSize: 25,
        },
      );
    }),
  );
  return calls;
}
/** The five parts of a skill's level bar, by what a screen reader hears. */
const steps = (skill: string) => screen.getByRole('radiogroup', { name: `Level of ${skill}` });
const step = (skill: string, name: string) => within(steps(skill)).getByRole('radio', { name });
const chosen = (skill: string) =>
  within(steps(skill))
    .queryAllByRole<HTMLInputElement>('radio')
    .filter((radio) => radio.checked)
    .map((radio) => radio.getAttribute('aria-label'));
const row = (skill: string) => within(screen.getByText(skill).closest('li')!);
const plus = (skill: string) => screen.getByRole('button', { name: `Add ${skill}` });

const as = (role: 'employee' | 'manager' | 'hr') =>
  server.use(...signedInHandlers(userWithRole(role)));
describe('access and structure', () => {
  it('is not for people without the permission', async () => {
    server.use(
      ...signedInHandlers(userWithPermissions({ 'notification.manage_own_prefs': 'own' })),
    );
    await renderApp('/skills');
    expect(await screen.findByText('No access')).toBeInTheDocument();
  });

  it('shows the catalog tab to catalog managers only', async () => {
    as('employee');
    serve();
    const { unmount } = await renderApp('/skills');
    await screen.findByRole('heading', { name: 'Skills' });
    const tabs = within(screen.getByRole('group', { name: 'Show skills' }));
    await waitFor(() =>
      expect(tabs.getAllByRole('button').map((b) => b.textContent)).toEqual([
        'My skills',
        'People',
      ]),
    );
    unmount();
    as('hr');
    serve({ cat: managed() });
    await renderApp('/skills');
    const hrTabs = within(await screen.findByRole('group', { name: 'Show skills' }));
    await waitFor(() =>
      expect(hrTabs.getAllByRole('button').map((b) => b.textContent)).toEqual([
        'My skills',
        'People',
        'Catalog',
      ]),
    );
  });

  it('is in German and Bulgarian', async () => {
    as('employee');
    serve();
    await initTestI18n('de');
    const { unmount } = await renderApp('/skills');
    expect(await screen.findByRole('button', { name: 'Meine Skills' })).toBeInTheDocument();
    unmount();
    await initTestI18n('bg');
    await renderApp('/skills');
    expect(await screen.findByRole('button', { name: 'Моите умения' })).toBeInTheDocument();
  });
});

describe('my skills', () => {
  it('shows the catalog by category with my levels, and who rated me only when it was not me', async () => {
    as('employee');
    serve({
      mine: person({
        ratings: [rating(REACT, 3), rating(DOCKER, 2, { selfAssessed: false, assessedBy: DAN })],
      }),
    });
    await renderApp('/skills');
    const languages = within(await screen.findByRole('region', { name: 'Languages' }));
    expect(languages.getByText('1 skill')).toBeInTheDocument();
    expect(languages.getByText('UI library')).toBeInTheDocument();
    expect(chosen('React')).toEqual(['Proficient']);
    expect(row('React').getByText('Proficient')).toBeInTheDocument();
    expect(row('React').queryByText(/Rated by/)).not.toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Tools' })).toBeInTheDocument();
    expect(chosen('Docker')).toEqual(['Basic']);
    expect(row('Docker').getByText('Rated by Dan Dev on 20 Oct 2026')).toBeInTheDocument();
    expect(row('Docker').getByText('Dan Dev, 20 Oct 2026')).toBeInTheDocument();
    // an archived skill without a level is not offered
    expect(screen.queryByText('Flash')).not.toBeInTheDocument();
  });

  it('says how many skills I have and what I am best at', async () => {
    as('employee');
    serve({ mine: person({ ratings: [rating(REACT, 4)] }) });
    await renderApp('/skills');
    expect(await screen.findByRole('heading', { name: 'You have 1 skill' })).toBeInTheDocument();
    const best = within(screen.getByRole('list', { name: 'Strongest' })).getAllByRole('listitem');
    expect(best.map((item) => item.textContent)).toEqual(['React · Advanced']);
    expect(screen.queryByText(/choose your level/)).not.toBeInTheDocument();
  });

  it('offers every skill to add when I have none yet', async () => {
    as('employee');
    serve();
    await renderApp('/skills');
    expect(
      await screen.findByRole('heading', { name: 'Add your first skill' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/choose your level/)).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Strongest' })).not.toBeInTheDocument();
    const tools = screen.getByRole('list', { name: 'Add to Tools' });
    expect(within(tools).getByRole('button', { name: 'Add Docker' })).toBeInTheDocument();
    expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Remove/ })).not.toBeInTheDocument();
  });

  it('adds a skill, sets and changes its level with one tap each, and removes it', async () => {
    as('employee');
    const calls = serve();
    await renderApp('/skills');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Add React' }));
    // nothing is saved yet; the keyboard is at the level
    expect(row('React').getByText('Choose a level')).toBeInTheDocument();
    expect(step('React', 'Beginner')).toHaveFocus();
    expect(chosen('React')).toEqual([]);
    expect(calls.put).toEqual([]);
    await user.click(step('React', 'Advanced'));
    await waitFor(() => expect(calls.put).toEqual([{ skillId: REACT, level: 4 }]));
    expect(await screen.findByText('Saved: React, Advanced')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'You have 1 skill' })).toBeInTheDocument();
    await user.click(step('React', 'Beginner'));
    await waitFor(() => expect(calls.put).toHaveLength(2));
    await waitFor(() => expect(chosen('React')).toEqual(['Beginner']));
    await user.click(screen.getByRole('button', { name: 'Remove React' }));
    // it is a pill again, and the keyboard goes along
    await waitFor(() => expect(plus('React')).toHaveFocus());
    expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument();
    await waitFor(() => expect(calls.del).toEqual([REACT]));
    expect(await screen.findByText('Removed: React')).toBeInTheDocument();
  });

  it('puts an added skill back without asking the server when it has no level yet', async () => {
    as('employee');
    const calls = serve();
    await renderApp('/skills');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Add React' }));
    await user.click(screen.getByRole('button', { name: 'Remove React' }));
    expect(plus('React')).toHaveFocus();
    expect([calls.put, calls.del]).toEqual([[], []]);
  });

  it('writes the name of the level under the mouse, and goes back to mine', async () => {
    as('employee');
    const calls = serve({ mine: person({ ratings: [rating(REACT, 4)] }) });
    await renderApp('/skills');
    await screen.findByText('React');
    const user = userEvent.setup();
    await user.hover(step('React', 'Basic').closest('label')!);
    // the word and its colour follow the mouse, the level itself does not
    expect(row('React').getByText('Basic')).toHaveClass('text-level-2');
    expect(chosen('React')).toEqual(['Advanced']);
    await user.unhover(steps('React'));
    expect(row('React').getByText('Advanced')).toHaveClass('text-level-4');
    expect(calls.put).toEqual([]);
  });

  it('shows a tap at once, locks nothing meanwhile and sends quick taps in their order', async () => {
    as('employee');
    const calls = serve({ mine: person({ ratings: [rating(REACT, 1), rating(DOCKER, 1)] }) });
    const request = holdRequest();
    const arrived: number[] = [];
    server.use(
      http.put(`${API}/skills/employees/:id/ratings/:skillId`, async ({ request: put }) => {
        arrived.push(((await put.clone().json()) as { level: number }).level);
        await request.held;
        return undefined; // on to the handler of serve()
      }),
    );
    await renderApp('/skills');
    const user = userEvent.setup();
    await user.click(step('React', 'Basic'));
    await waitFor(() => expect(chosen('React')).toEqual(['Basic']));
    await user.click(step('React', 'Expert'));
    await waitFor(() => expect(chosen('React')).toEqual(['Expert']));
    expect(step('Docker', 'Expert')).toBeEnabled();
    expect(arrived).toEqual([2]);
    request.release();
    await waitFor(() => expect(calls.put).toHaveLength(2));
    expect(arrived).toEqual([2, 5]);
    expect(await screen.findByText('Saved: React, Expert')).toBeInTheDocument();
    expect(chosen('React')).toEqual(['Expert']);
  });

  it('goes back to the old level and says why, at that skill, when the server refuses', async () => {
    as('employee');
    serve({ mine: person({ ratings: [rating(REACT, 3)] }) });
    server.use(
      http.put(`${API}/skills/employees/:id/ratings/:skillId`, () =>
        errorResponse('VALIDATION_FAILED', 400, {
          details: [{ path: 'skillId', code: 'skill_archived', message: 'x' }],
        }),
      ),
    );
    await renderApp('/skills');
    const user = userEvent.setup();
    await user.click(step('React', 'Expert'));
    expect(await row('React').findByRole('alert')).toHaveTextContent(
      'This skill is archived and can no longer be rated.',
    );
    expect(chosen('React')).toEqual(['Proficient']);
    expect(screen.getAllByRole('alert')).toHaveLength(1);
    // the next tap starts afresh
    await user.click(screen.getByRole('button', { name: 'Remove React' }));
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
  });

  it('only lets me remove the level of an archived skill', async () => {
    as('employee');
    const calls = serve({ mine: person({ ratings: [rating(OLD, 5)] }) });
    await renderApp('/skills');
    expect(await screen.findByText('Flash')).toBeInTheDocument();
    expect(row('Flash').getByText('archived')).toBeInTheDocument();
    expect(row('Flash').getByText('Expert')).toBeInTheDocument();
    expect(screen.queryByRole('radiogroup', { name: 'Level of Flash' })).not.toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Remove Flash' }));
    await waitFor(() => expect(calls.del).toEqual([OLD]));
    expect(screen.queryByText('Flash')).not.toBeInTheDocument();
  });

  it('cannot be changed when the server says so', async () => {
    as('employee');
    serve({ mine: person({ canEdit: false, ratings: [rating(REACT, 4)] }) });
    await renderApp('/skills');
    expect(await screen.findByText('React')).toBeInTheDocument();
    expect(row('React').getByText('Advanced')).toBeInTheDocument();
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Remove/ })).not.toBeInTheDocument();
  });

  it('offers nothing to add either, and says when there is nothing to show', async () => {
    as('employee');
    serve({ mine: person({ canEdit: false }) });
    await renderApp('/skills');
    expect(await screen.findByText('No skills rated yet.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Add/ })).not.toBeInTheDocument();
  });

  it('keeps a new skill in its place with the reason when the server refuses its level', async () => {
    as('employee');
    serve();
    server.use(
      http.put(`${API}/skills/employees/:id/ratings/:skillId`, () =>
        errorResponse('INTERNAL_ERROR', 500),
      ),
    );
    await renderApp('/skills');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Add React' }));
    await user.click(step('React', 'Basic'));
    expect(await row('React').findByRole('alert')).toBeInTheDocument();
    expect(row('React').getByText('Choose a level')).toBeInTheDocument();
    expect(chosen('React')).toEqual([]);
  });

  it('searches names, descriptions and categories', async () => {
    as('employee');
    serve();
    await renderApp('/skills');
    const user = userEvent.setup();
    const search = await screen.findByRole('searchbox', { name: 'Search skills' });
    await user.type(search, 'LIBRARY');
    expect(screen.getByText('React')).toBeInTheDocument();
    expect(screen.queryByText('Docker')).not.toBeInTheDocument();
    await user.clear(search);
    await user.type(search, 'tools');
    expect(screen.getByText('Docker')).toBeInTheDocument();
    await user.type(search, 'x');
    expect(screen.getByText('No skill matches your search.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(screen.getByText('React')).toBeInTheDocument();
  });

  it('explains what the levels mean', async () => {
    as('employee');
    serve();
    await renderApp('/skills');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'What the levels mean' }));
    const guide = within(screen.getByRole('dialog', { name: 'What the levels mean' }));
    expect(guide.getAllByRole('listitem')).toHaveLength(5);
    expect(guide.getByText('Works alone on usual tasks.')).toBeInTheDocument();
    await user.click(guide.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('explains an empty catalog and a missing employee record', async () => {
    as('employee');
    serve({ cat: catalog({ categories: [] }) });
    const { unmount } = await renderApp('/skills');
    expect(await screen.findByText(/There are no skills yet/)).toBeInTheDocument();
    unmount();
    server.use(http.get(`${API}/employees/me`, () => errorResponse('NOT_FOUND', 404)));
    await renderApp('/skills');
    expect(await screen.findByText(/You have no employee record/)).toBeInTheDocument();
  });

  it('offers another try when loading fails', async () => {
    as('employee');
    serve();
    server.use(http.get(`${API}/skills/catalog`, () => errorResponse('INTERNAL_ERROR', 500)));
    await renderApp('/skills');
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    serve();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('React')).toBeInTheDocument();
  });
});

describe('people', () => {
  const box = () => screen.findByRole('combobox', { name: 'Search a name or a skill' });
  const option = (name: RegExp) => screen.findByRole('option', { name });
  const list = async () =>
    within(await within(screen.getByRole('main')).findByRole('list', { name: 'People' }));
  const last = (calls: { people: URL[] }) => calls.people.at(-1)!.searchParams;
  const EVA = { id: uuid(71), firstName: 'Eva', lastName: 'Employee' };
  const two: SkillPeople = {
    items: [
      { employee: DAN, ratings: [rating(REACT, 4), rating(DOCKER, 2)], canEdit: true },
      { employee: EVA, ratings: [], canEdit: false },
    ],
    total: 2,
    page: 1,
    pageSize: 24,
  };

  it('shows a small card per person with the best skills in words', async () => {
    as('manager');
    serve({ people: two });
    await renderApp('/skills?tab=people');
    const people = await list();
    const skills = within(people.getByRole('list', { name: 'Skills of Dan Dev' }));
    expect(skills.getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'ReactAdvanced',
      'DockerBasic',
    ]);
    expect(people.getByText('2 skills')).toBeInTheDocument();
    expect(people.getByText('No skills yet')).toBeInTheDocument();
    expect(people.queryByRole('list', { name: 'Skills of Eva Employee' })).not.toBeInTheDocument();
    expect(screen.getByText('2 people')).toBeInTheDocument();
  });

  it('opens the skills of a person, where a level is set with one tap', async () => {
    as('manager');
    const calls = serve({ people: two });
    await renderApp('/skills?tab=people');
    const user = userEvent.setup();
    const card = (await list()).getByRole('button', { name: 'Dan Dev' });
    await user.click(card);
    const dialog = within(await screen.findByRole('dialog', { name: 'Dan Dev' }));
    await user.click(await dialog.findByRole('button', { name: 'Add React' }));
    await user.click(step('React', 'Proficient'));
    await waitFor(() => expect(calls.put).toEqual([{ skillId: REACT, level: 3 }]));
    expect(await dialog.findByText('Saved: React, Proficient')).toBeInTheDocument();
    await user.click(dialog.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(card).toHaveFocus();
  });

  it('keeps the dialog open while a level is being saved', async () => {
    as('manager');
    serve({ people: two });
    const request = holdRequest();
    server.use(
      http.put(`${API}/skills/employees/:id/ratings/:skillId`, async () => {
        await request.held;
        return undefined; // on to the handler of serve()
      }),
    );
    await renderApp('/skills?tab=people');
    const user = userEvent.setup();
    await user.click((await list()).getByRole('button', { name: 'Dan Dev' }));
    await user.click(await screen.findByRole('button', { name: 'Add React' }));
    await user.click(step('React', 'Proficient'));
    await expectDialogLocked(user);
    request.release();
    const close = screen.getByRole('button', { name: 'Close' });
    await waitFor(() => expect(close).toBeEnabled());
  });

  it('only shows the levels when the server says the person cannot be rated', async () => {
    as('manager');
    serve({ people: two });
    server.use(
      http.get(`${API}/skills/employees/:id`, () =>
        HttpResponse.json(person({ employee: DAN, ratings: [rating(REACT, 4)], canEdit: false })),
      ),
    );
    await renderApp('/skills?tab=people');
    const user = userEvent.setup();
    await user.click((await list()).getByRole('button', { name: 'Dan Dev' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Dan Dev' }));
    expect(await dialog.findByText('Advanced')).toBeInTheDocument();
    expect(dialog.queryByRole('radiogroup')).not.toBeInTheDocument();
    expect(dialog.queryByRole('button', { name: /^(Add|Remove)/ })).not.toBeInTheDocument();
    // without buttons the keyboard still reaches the text, to scroll it
    await user.tab();
    await user.tab();
    expect(dialog.getByRole('group', { name: 'Skills of Dan Dev' })).toHaveFocus();
  });

  it('finds who knows a skill from a level on, and drops the level with the skill', async () => {
    as('hr');
    const calls = serve({ people: two });
    await renderApp('/skills?tab=people');
    const user = userEvent.setup();
    expect(screen.queryByRole('button', { name: /^Level/ })).not.toBeInTheDocument();
    await user.type(await box(), 'rea');
    await user.click(await option(/React/));
    // what was typed became the filter
    expect(await box()).toHaveValue('');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    await waitFor(() => expect(last(calls).get('skillId')).toBe(REACT));
    expect(last(calls).get('q')).toBeNull();
    const skills = within((await list()).getByRole('list', { name: 'Skills of Dan Dev' }));
    expect(skills.getAllByRole('listitem')).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: 'Level: Any level' }));
    await user.click(screen.getByRole('menuitemradio', { name: 'From Proficient' }));
    await waitFor(() => expect(last(calls).get('minLevel')).toBe('3'));
    // a name narrows it further
    await user.type(await box(), 'dan');
    await waitFor(() => expect(last(calls).get('q')).toBe('dan'));
    expect([last(calls).get('skillId'), last(calls).get('minLevel')]).toEqual([REACT, '3']);
    await user.click(screen.getByRole('button', { name: 'Remove the filter React' }));
    expect(await box()).toHaveFocus();
    await waitFor(() => expect(last(calls).get('skillId')).toBeNull());
    expect([last(calls).get('minLevel'), last(calls).get('q')]).toEqual([null, 'dan']);
    expect(screen.queryByRole('button', { name: /^Level/ })).not.toBeInTheDocument();
  });

  it('filters by a category, which has no level', async () => {
    as('hr');
    const calls = serve({ people: two });
    await renderApp('/skills?tab=people');
    const user = userEvent.setup();
    await user.type(await box(), 'tool');
    await user.click(await option(/^Tools/));
    await waitFor(() => expect(last(calls).get('categoryId')).toBe(uuid(102)));
    expect(last(calls).get('skillId')).toBeNull();
    expect(screen.getByRole('button', { name: 'Remove the filter Tools' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Level/ })).not.toBeInTheDocument();
    const skills = within((await list()).getByRole('list', { name: 'Skills of Dan Dev' }));
    expect(skills.getAllByRole('listitem').map((li) => li.textContent)).toEqual(['DockerBasic']);
  });

  it('works with the keyboard: arrows move, Enter picks, Escape closes and then empties', async () => {
    as('hr');
    serve({ people: two });
    await renderApp('/skills?tab=people');
    const user = userEvent.setup();
    const input = await box();
    await screen.findByText('2 people');
    await user.type(input, 'd');
    const options = await screen.findAllByRole('option');
    // Docker, then Dan
    expect(options).toHaveLength(2);
    expect(input).toHaveAttribute('aria-activedescendant', options[0]!.id);
    await user.keyboard('{ArrowDown}');
    expect(input).toHaveAttribute('aria-activedescendant', options[1]!.id);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(input).toHaveValue('d');
    await user.keyboard('{ArrowDown}');
    expect(screen.getByRole('listbox', { name: 'Suggestions' })).toBeInTheDocument();
    await user.keyboard('{Enter}');
    expect(await screen.findByRole('dialog', { name: 'Dan Dev' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(input).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(input).toHaveValue('');
  });

  it('offers the skill when nobody has the typed name', async () => {
    as('hr');
    const calls = serve({ people: { items: [], total: 0, page: 1, pageSize: 24 } });
    await renderApp('/skills?tab=people');
    expect(await screen.findByText('Nobody matches.')).toBeInTheDocument();
    const user = userEvent.setup();
    await user.type(await box(), 'docker');
    expect(await screen.findByText('Nobody is called “docker”.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Docker' }));
    await waitFor(() => expect(last(calls).get('skillId')).toBe(DOCKER));
  });

  it('forgets the typed name at once when the box is emptied', async () => {
    as('hr');
    serve({ people: { items: [], total: 0, page: 1, pageSize: 24 } });
    await renderApp('/skills?tab=people');
    await screen.findByText('Nobody matches.');
    const user = userEvent.setup();
    await user.type(await box(), 'docker');
    await screen.findByText('Nobody is called “docker”.');
    await user.clear(await box());
    // no waiting here: the list of everybody is already known
    expect(screen.getByText('Nobody matches.')).toBeInTheDocument();
  });

  it('pages, and goes back when the last page is gone', async () => {
    as('hr');
    const calls = serve({ people: { ...two, total: 25 } });
    await renderApp('/skills?tab=people');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Next' }));
    await waitFor(() => expect(last(calls).get('page')).toBe('2'));
    expect(last(calls).get('pageSize')).toBe('24');
    expect(await screen.findByText('Page 2 of 2')).toBeInTheDocument();
    // somebody no longer matches: only one page is left
    serve({ people: two });
    await user.click((await list()).getByRole('button', { name: 'Dan Dev' }));
    await user.click(await screen.findByRole('button', { name: 'Add React' }));
    await user.click(step('React', 'Basic'));
    expect(await screen.findByText('2 people')).toBeInTheDocument();
    expect(screen.queryByText(/^Page/)).not.toBeInTheDocument();
  });

  it('offers another try when loading fails', async () => {
    as('hr');
    serve({ people: two });
    server.use(http.get(`${API}/skills/people`, () => errorResponse('INTERNAL_ERROR', 500)));
    await renderApp('/skills?tab=people');
    const again = await screen.findByRole('button', { name: 'Try again' });
    serve({ people: two });
    await userEvent.setup().click(again);
    expect((await list()).getByText('Dan Dev')).toBeInTheDocument();
  });
});
