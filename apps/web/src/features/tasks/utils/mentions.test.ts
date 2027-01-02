import { mentionToken } from '@intime/contracts';
import { describe, expect, it } from 'vitest';
import { matchingPeople, mentionables, mentionQuery, withNames, withTokens } from './mentions';

const id = (n: number) => `0192f5a0-0000-7000-8000-${String(n).padStart(12, '0')}`;
const person = (n: number, firstName: string, lastName: string) => ({
  id: id(n),
  firstName,
  lastName,
});
const mia = person(1, 'Mia', 'Manager');
const eva = person(2, 'Éva', 'Employee');
const ana = person(3, 'Ana Maria', 'von Berg');
const people = mentionables([mia, eva, ana]);
const names = (query: string, list = people) => matchingPeople(list, query).map((p) => p.label);

describe('people with their names', () => {
  it('lists everybody once and tells the same names apart', () => {
    const other = person(4, 'Mia', 'Manager');
    expect(mentionables([mia, eva], [mia, other]).map((p) => p.label)).toEqual([
      'Mia Manager',
      'Éva Employee',
      'Mia Manager 2',
    ]);
  });
});

describe('what is being typed', () => {
  it.each([
    ['@', 1, 0, ''],
    ['@Mi', 3, 0, 'Mi'],
    ['Ask @Mia Ma', 11, 4, 'Mia Ma'],
    ['(@mi', 4, 1, 'mi'],
    ['@Mia and @e', 11, 9, 'e'],
    ['@Mia rest', 3, 0, 'Mi'], // the caret stands inside
  ])('%s at %i', (text, caret, start, query) => {
    expect(mentionQuery(text, caret)).toEqual({ start, query });
  });

  it.each([
    ['no at', 5],
    ['mia@acme.eu', 11],
    ['@Mia\nnext', 9],
    ['@Mia', 0],
    [`@${'x'.repeat(61)}`, 62],
  ])('nobody in %j', (text, caret) => {
    expect(mentionQuery(text, caret)).toBeNull();
  });
});

describe('who is offered', () => {
  it('finds first and last names without accents and capitals', () => {
    expect(names('')).toEqual(['Mia Manager', 'Éva Employee', 'Ana Maria von Berg']);
    expect(names('ev')).toEqual(['Éva Employee']);
    expect(names('m')).toEqual(['Mia Manager', 'Ana Maria von Berg']);
    expect(names('mia ma')).toEqual(['Mia Manager']);
    expect(names('berg')).toEqual(['Ana Maria von Berg']);
  });

  it('offers nobody for other words, a space or a name that is complete', () => {
    for (const query of ['zoe', 'anager', ' ', 'Mia Manager', 'Mia Manager ', 'Mia Manager, and'])
      expect(names(query), query).toEqual([]);
  });

  it('still offers the longer of two names, until the shorter one is finished', () => {
    const two = mentionables([mia, person(5, 'Mia', 'Managerson')]);
    expect(names('Mia Manager', two)).toEqual(['Mia Managerson']);
    expect(names('Mia Manager ', two)).toEqual([]);
  });

  it('shows five at most', () => {
    const many = mentionables(Array.from({ length: 9 }, (_, n) => person(n + 10, 'Same', `N${n}`)));
    expect(names('same', many)).toHaveLength(5);
  });
});

describe('between the box and what is stored', () => {
  const text = 'Hi @Mia Manager, ask @Ana Maria von Berg!\n@Éva Employee';
  const stored = `Hi ${mentionToken(mia.id)}, ask ${mentionToken(ana.id)}!\n${mentionToken(eva.id)}`;

  it('goes both ways', () => {
    expect(withTokens(text, people)).toBe(stored);
    expect(withNames(stored, people)).toBe(text);
  });

  it('only whole names after an @ count', () => {
    for (const plain of [
      'Mia Manager',
      '@Mia',
      '@Mia Managers',
      'x@Mia Manager',
      '@ Mia Manager',
      '@mia manager',
    ]) {
      expect(withTokens(plain, people), plain).toBe(plain);
    }
  });

  it('takes the longer name when one is the beginning of the other', () => {
    const same = mentionables([mia, person(4, 'Mia', 'Manager')]);
    expect(withTokens('@Mia Manager 2 and @Mia Manager', same)).toBe(
      `${mentionToken(id(4))} and ${mentionToken(mia.id)}`,
    );
  });

  it('keeps a mention of somebody it does not know as it is', () => {
    const unknown = mentionToken(id(99));
    expect(withNames(unknown, people)).toBe(unknown);
    expect(withTokens(unknown, people)).toBe(unknown);
  });
});
