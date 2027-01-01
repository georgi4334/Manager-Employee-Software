import type { Skill, SkillCatalog } from '@intime/contracts';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { API, errorResponse, server, signedInHandlers, userWithRole } from '@/testing/server';
import { catalog, managed, uuid } from '@/testing/skills-fixtures';
import { expectDialogLocked, holdRequest, renderApp } from '@/testing/utils';

interface Options {
  cat?: SkillCatalog;
  /** A name the server refuses although the catalog on the screen does not have it. */
  taken?: string;
}

/** A server that remembers the changes; `calls` are the changes in order. */
function serve({ cat = managed(), taken }: Options = {}) {
  const calls: string[] = [];
  const state = structuredClone(cat);
  const { categories } = state;
  const conflict = () => errorResponse('CONFLICT', 409, { params: { field: 'name' } });
  const homeOf = (id: unknown) => categories.find(({ skills }) => skills.some((s) => s.id === id))!;
  let next = 300;
  server.use(
    ...signedInHandlers(userWithRole('hr')),
    http.get(`${API}/skills/catalog`, () => HttpResponse.json(state)),
    http.post(`${API}/skills/categories`, async ({ request }) => {
      const { name } = (await request.json()) as { name: string };
      calls.push(`category ${name}`);
      if (name === taken) return conflict();
      categories.push({ id: uuid(next++), name, canDelete: true, skills: [] });
      return HttpResponse.json(state, { status: 201 });
    }),
    http.patch(`${API}/skills/categories/:id`, async ({ request, params }) => {
      const { name } = (await request.json()) as { name: string };
      calls.push(`rename ${name}`);
      if (name === taken) return conflict();
      categories.find(({ id }) => id === params.id)!.name = name;
      return HttpResponse.json(state);
    }),
    http.delete(`${API}/skills/categories/:id`, ({ params }) => {
      const at = categories.findIndex(({ id }) => id === params.id);
      calls.push(`delete category ${categories[at]!.name}`);
      categories.splice(at, 1);
      return new HttpResponse(null, { status: 204 });
    }),
    http.post(`${API}/skills`, async ({ request }) => {
      const body = (await request.json()) as { categoryId: string; name: string };
      const home = categories.find(({ id }) => id === body.categoryId)!;
      calls.push(`skill ${body.name} in ${home.name}`);
      if (body.name === taken) return conflict();
      home.skills.push({
        id: uuid(next++),
        name: body.name,
        description: null,
        archived: false,
        canDelete: true,
      });
      return HttpResponse.json(state, { status: 201 });
    }),
    http.patch(`${API}/skills/:id`, async ({ request, params }) => {
      const { categoryId, ...change } = (await request.json()) as Partial<Skill> & {
        categoryId?: string;
      };
      const home = homeOf(params.id);
      const skill = home.skills.find(({ id }) => id === params.id)!;
      calls.push(`change ${skill.name} ${JSON.stringify({ categoryId, ...change })}`);
      if (change.name && change.name === taken) return conflict();
      Object.assign(skill, change);
      if (categoryId) {
        home.skills.splice(home.skills.indexOf(skill), 1);
        categories.find(({ id }) => id === categoryId)!.skills.push(skill);
      }
      return HttpResponse.json(state);
    }),
    http.delete(`${API}/skills/:id`, ({ params }) => {
      const home = homeOf(params.id);
      const at = home.skills.findIndex(({ id }) => id === params.id);
      calls.push(`delete ${home.skills[at]!.name}`);
      home.skills.splice(at, 1);
      return new HttpResponse(null, { status: 204 });
    }),
  );
  return calls;
}

async function start(options?: Options) {
  const calls = serve(options);
  await renderApp('/skills?tab=catalog');
  const user = userEvent.setup();
  await screen.findByRole('button', { name: 'Add to catalog' });
  return { calls, user };
}
const card = (name: string) => within(screen.getByRole('region', { name }));
const names = (name: string) =>
  within(screen.getByRole('list', { name }))
    .getAllByRole('button', { name: /^Edit/ })
    .map((button) => button.textContent);
const dialog = () => within(screen.getByRole('dialog'));
const press = (name: string) => dialog().getByRole('button', { name });
const box = () => dialog().getByLabelText('Skills');

describe('the catalog', () => {
  it('shows each category with its skills, and keeps archived ones folded away', async () => {
    const { user } = await start();
    expect(screen.getByText('2 skills')).toBeInTheDocument();
    expect(names('Languages')).toEqual(['React']);
    expect(card('Languages').getByText('1 skill')).toBeInTheDocument();
    expect(card('Languages').getByText('UI library')).toBeInTheDocument();
    expect(screen.queryByText('Flash')).not.toBeInTheDocument();
    await user.click(card('Languages').getByRole('button', { name: 'Archived (1)' }));
    expect(names('Archived in Languages')).toEqual(['Flash']);
    expect(card('Tools').queryByRole('button', { name: /^Archived/ })).not.toBeInTheDocument();
  });

  it('says so when it is empty, and starts with a new category', async () => {
    const { calls, user } = await start({ cat: catalog({ canManage: true, categories: [] }) });
    expect(screen.getByText('No skills yet')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Add to catalog' }));
    expect(press('New category')).toHaveAttribute('aria-pressed', 'true');
    await waitFor(() => expect(dialog().getByLabelText('Category name')).toHaveFocus());
    await user.keyboard('Methods{Enter}');
    expect(await screen.findByText('Methods added')).toBeInTheDocument();
    expect(card('Methods').getByText('No skills yet')).toBeInTheDocument();
    expect(calls).toEqual(['category Methods']);
  });

  it('offers another try when loading fails', async () => {
    serve();
    let fail = true;
    server.use(
      http.get(`${API}/skills/catalog`, () =>
        fail ? errorResponse('INTERNAL', 500) : HttpResponse.json(managed()),
      ),
    );
    await renderApp('/skills?tab=catalog');
    const again = await screen.findByRole('button', { name: 'Try again' });
    fail = false;
    await userEvent.setup().click(again);
    expect(await screen.findByRole('region', { name: 'Languages' })).toBeInTheDocument();
  });

  it('is not shown to people who cannot manage it', async () => {
    serve({ cat: catalog() });
    server.use(...signedInHandlers(userWithRole('employee')));
    await renderApp('/skills?tab=catalog');
    await screen.findByRole('heading', { name: 'Skills' });
    expect(screen.queryByRole('button', { name: 'Add to catalog' })).not.toBeInTheDocument();
  });
});

describe('adding', () => {
  it('adds several skills and the last one still in the box to the category it was opened from', async () => {
    const { calls, user } = await start();
    await user.click(screen.getByRole('button', { name: 'Add to Tools' }));
    expect(press('Tools')).toHaveAttribute('aria-pressed', 'true');
    await waitFor(() => expect(box()).toHaveFocus());
    await user.keyboard('Figma{Enter}');
    expect(box()).toHaveValue('');
    await user.keyboard('Jira,');
    await user.keyboard('Miro');
    await user.click(press('Put it on the list'));
    expect(box()).toHaveFocus();
    await user.click(press('Remove Jira'));
    await user.keyboard('Kafka');
    await user.click(press('Add 3 skills'));
    expect(await screen.findByText('3 skills added to Tools')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(calls).toEqual(['skill Figma in Tools', 'skill Miro in Tools', 'skill Kafka in Tools']);
    expect(names('Tools')).toEqual(['Docker', 'Figma', 'Miro', 'Kafka']);
  });

  it('adds a category together with its first skill', async () => {
    const { calls, user } = await start();
    await user.click(screen.getByRole('button', { name: 'Add to catalog' }));
    await user.click(press('New category'));
    expect(press('Add category')).toBeInTheDocument();
    await user.keyboard(' Methods ');
    await user.type(box(), 'Kanban');
    await user.click(press('Add 1 skill'));
    expect(await screen.findByText('1 skill added to Methods')).toBeInTheDocument();
    expect(calls).toEqual(['category Methods', 'skill Kanban in Methods']);
  });

  it('asks for what is missing before anything is sent', async () => {
    const { calls, user } = await start();
    await user.click(screen.getByRole('button', { name: 'Add to catalog' }));
    await user.type(box(), 'Kanban');
    await user.click(press('Add 1 skill'));
    expect(await dialog().findByRole('group', { name: 'Category' })).toHaveAccessibleDescription(
      'This field is required.',
    );
    await user.click(press('New category'));
    await user.click(press('Add 1 skill'));
    expect(dialog().getByLabelText('Category name')).toHaveAccessibleDescription(
      'This field is required.',
    );
    await user.click(press('Remove Kanban'));
    await user.click(press('Tools'));
    await user.click(press('Add skills'));
    expect(box()).toBeInvalid();
    expect(box()).toHaveFocus();
    expect(calls).toEqual([]);
  });

  it('leaves out what the catalog has and says so, archived skills too', async () => {
    const { calls, user } = await start();
    await user.click(screen.getByRole('button', { name: 'Add to Tools' }));
    // a list copied from a spreadsheet
    fireEvent.paste(box(), { clipboardData: { getData: () => 'react\nFLASH\nGo\n' } });
    expect(press('Remove Go')).toBeInTheDocument();
    expect(dialog().getByText('Already in the catalog: React and Flash (archived)')).toBeVisible();
    // pressing the button says it as well instead of sending
    await user.type(box(), 'docker');
    await user.click(press('Add 1 skill'));
    expect(dialog().getByText('Already in the catalog: Docker')).toBeVisible();
    expect(calls).toEqual([]);
    await user.click(press('Add 1 skill'));
    expect(await screen.findByText('1 skill added to Tools')).toBeInTheDocument();
    expect(calls).toEqual(['skill Go in Tools']);
  });

  it('keeps a name that is too long in the box', async () => {
    const { user } = await start();
    await user.click(screen.getByRole('button', { name: 'Add to Tools' }));
    fireEvent.change(box(), { target: { value: 'x'.repeat(61) } });
    await user.click(press('Put it on the list'));
    expect(box()).toHaveValue('x'.repeat(61));
    expect(box()).toBeInvalid();
    await user.type(box(), '{Backspace}');
    expect(box()).toBeValid();
    await user.click(press('Put it on the list'));
    expect(press(`Remove ${'x'.repeat(60)}`)).toBeInTheDocument();
  });

  it('keeps only what was not saved when the server refuses a skill', async () => {
    const { calls, user } = await start({ taken: 'Jira' });
    await user.click(screen.getByRole('button', { name: 'Add to catalog' }));
    await user.click(press('New category'));
    await user.keyboard('Planning');
    await user.type(box(), 'Trello,Jira,Asana');
    await user.click(press('Add 3 skills'));
    expect(
      await dialog().findByText('“Jira” was not added. This name is already in use.'),
    ).toBeInTheDocument();
    // the category exists now and is the picked one
    expect(press('Planning')).toHaveAttribute('aria-pressed', 'true');
    expect(dialog().queryByRole('button', { name: 'Remove Trello' })).not.toBeInTheDocument();
    await user.click(press('Remove Jira'));
    await user.click(press('Add 1 skill'));
    expect(await screen.findByText('1 skill added to Planning')).toBeInTheDocument();
    expect(calls).toEqual([
      'category Planning',
      'skill Trello in Planning',
      'skill Jira in Planning',
      'skill Asana in Planning',
    ]);
  });

  it('says when the category name is taken, and stays open while it is sending', async () => {
    const { user } = await start({ taken: 'Planning' });
    await user.click(screen.getByRole('button', { name: 'Add to catalog' }));
    await user.click(press('New category'));
    await user.keyboard('Planning{Enter}');
    expect(await dialog().findByText('This name is already in use.')).toBeInTheDocument();

    const { held, release } = holdRequest();
    server.use(
      http.post(`${API}/skills/categories`, async () => {
        await held;
        return errorResponse('INTERNAL', 500);
      }),
    );
    await user.click(press('Add category'));
    await expectDialogLocked(user, 'Cancel');
    release();
    await waitFor(() => expect(press('Cancel')).toBeEnabled());
  });
});

describe('archiving', () => {
  it('takes one tap, and one more brings the skill back', async () => {
    const { calls, user } = await start();
    await user.click(screen.getByRole('button', { name: 'Archive React' }));
    expect(await screen.findByText('React archived')).toBeInTheDocument();
    expect(card('Languages').getByText('No skills yet')).toBeInTheDocument();
    // its row is gone, so the keyboard goes on to what is left
    expect(screen.getByRole('button', { name: 'Add to Languages' })).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(await screen.findByText('React restored')).toBeInTheDocument();
    expect(names('Languages')).toEqual(['React']);

    await user.click(card('Languages').getByRole('button', { name: 'Archived (1)' }));
    await user.click(screen.getByRole('button', { name: 'Restore Flash' }));
    expect(await screen.findByText('Flash restored')).toBeInTheDocument();
    expect(names('Languages')).toEqual(['React', 'Flash']);
    expect(calls).toEqual([
      'change React {"archived":true}',
      'change React {"archived":false}',
      'change Flash {"archived":false}',
    ]);
  });

  it('says in the category what the server refused', async () => {
    const { user } = await start();
    server.use(http.patch(`${API}/skills/:id`, () => errorResponse('FORBIDDEN', 403)));
    await user.click(screen.getByRole('button', { name: 'Archive Docker' }));
    expect(await card('Tools').findByRole('alert')).toBeInTheDocument();
    expect(card('Languages').queryByRole('alert')).not.toBeInTheDocument();
    expect(names('Tools')).toEqual(['Docker']);
    expect(screen.getByRole('button', { name: 'Archive Docker' })).toBeEnabled();
  });
});

describe('editing', () => {
  it('sends only what changed of a skill, and nothing when nothing did', async () => {
    const { calls, user } = await start();
    await user.click(screen.getByRole('button', { name: 'Edit React' }));
    await user.click(press('Save'));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await user.click(screen.getByRole('button', { name: 'Edit React' }));
    await user.clear(dialog().getByLabelText('Description (optional)'));
    await user.selectOptions(dialog().getByLabelText('Category'), 'Tools');
    await user.click(press('Save'));
    expect(await screen.findByText('React saved')).toBeInTheDocument();
    expect(names('Tools')).toEqual(['Docker', 'React']);
    expect(calls).toEqual([`change React {"categoryId":"${uuid(102)}","description":null}`]);
  });

  it('renames a category, and says what is wrong with the name', async () => {
    const { calls, user } = await start({ taken: 'Tools' });
    await user.click(screen.getByRole('button', { name: 'Edit category Languages' }));
    const field = dialog().getByLabelText('Category name');
    await user.clear(field);
    await user.click(press('Save'));
    expect(await dialog().findByText('This field is required.')).toBeInTheDocument();
    await user.type(field, 'Tools');
    await user.click(press('Save'));
    expect(await dialog().findByText('This name is already in use.')).toBeInTheDocument();
    await user.clear(field);
    await user.type(field, ' Programming ');
    await user.click(press('Save'));
    expect(await screen.findByText('Programming saved')).toBeInTheDocument();
    expect(names('Programming')).toEqual(['React']);
    expect(calls).toEqual(['rename Tools', 'rename Programming']);
  });
});

describe('deleting', () => {
  it('is offered for a skill nobody has, and asks first', async () => {
    const { calls, user } = await start();
    await user.click(screen.getByRole('button', { name: 'Edit React' }));
    expect(dialog().queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
    await user.click(press('Cancel'));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    await user.click(screen.getByRole('button', { name: 'Edit Docker' }));
    await user.click(press('Delete'));
    const question = within(await screen.findByRole('dialog', { name: 'Delete Docker?' }));
    expect(calls).toEqual([]);
    await user.click(question.getByRole('button', { name: 'Delete' }));
    expect(await screen.findByText('Docker deleted')).toBeInTheDocument();
    expect(card('Tools').getByText('No skills yet')).toBeInTheDocument();
    expect(calls).toEqual(['delete Docker']);
  });

  it('is offered for a category only while it is empty', async () => {
    const empty = { id: uuid(103), name: 'Empty', canDelete: true, skills: [] };
    const { calls, user } = await start({
      cat: { canManage: true, categories: [...managed().categories, empty] },
    });
    await user.click(screen.getByRole('button', { name: 'Edit category Tools' }));
    expect(dialog().queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
    await user.click(press('Cancel'));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await user.click(screen.getByRole('button', { name: 'Edit category Empty' }));
    await user.click(press('Delete'));
    const question = within(await screen.findByRole('dialog', { name: 'Delete Empty?' }));
    await user.click(question.getByRole('button', { name: 'Delete' }));
    expect(await screen.findByText('Empty deleted')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Empty' })).not.toBeInTheDocument();
    expect(calls).toEqual(['delete category Empty']);
  });

  it('says so when somebody has rated the skill in the meantime', async () => {
    const { user } = await start();
    server.use(
      http.delete(`${API}/skills/:id`, () =>
        errorResponse('CONFLICT', 409, { params: { field: 'in_use' } }),
      ),
    );
    await user.click(screen.getByRole('button', { name: 'Edit Docker' }));
    await user.click(press('Delete'));
    const question = within(await screen.findByRole('dialog', { name: 'Delete Docker?' }));
    await user.click(question.getByRole('button', { name: 'Delete' }));
    expect(await question.findByText(/still in use/)).toBeInTheDocument();
  });
});
