import { describe, expect, it } from 'vitest';
import {
  JOIN_MOVES_MINUTES,
  MAX_COMMENT_MENTIONS,
  MAX_COMMENT_TEXT,
  commentParts,
  commentRequestSchema,
  joinMoves,
  mentionToken,
  mentionedIds,
  type LastTaskActivity,
} from './task-activity.js';

const id = (n: number) => `0192f5a0-0000-7000-8000-${String(n).padStart(12, '0')}`;
const MIA = id(1);
const EVA = id(2);

describe('mentions in a comment', () => {
  it('finds each person once, in the order of the text', () => {
    const text = `${mentionToken(EVA)} and ${mentionToken(MIA)}, or ${mentionToken(EVA)}?`;
    expect(mentionedIds(text)).toEqual([EVA, MIA]);
  });

  it('reads an id in capitals as the same person', () => {
    expect(mentionedIds(`@[${MIA.toUpperCase()}] ${mentionToken(MIA)}`)).toEqual([MIA]);
  });

  it('leaves everything that is not a whole mention as text', () => {
    for (const text of [
      'mail mia@acme.eu',
      '@Mia',
      '@[]',
      '@[not-an-id]',
      `@[${MIA}`,
      `[${MIA}]`,
      `@[${MIA.slice(1)}]`,
    ]) {
      expect(mentionedIds(text), text).toEqual([]);
      expect(commentParts(text), text).toEqual([{ text }]);
    }
  });

  it('splits a comment into text and mentions', () => {
    expect(commentParts(`Ask ${mentionToken(MIA)}${mentionToken(EVA)}!`)).toEqual([
      { text: 'Ask ' },
      { mention: MIA },
      { mention: EVA },
      { text: '!' },
    ]);
    expect(commentParts(mentionToken(MIA))).toEqual([{ mention: MIA }]);
    expect(commentParts('')).toEqual([]);
  });
});

describe('writing a comment', () => {
  const field = (text: unknown) => {
    const result = commentRequestSchema.safeParse({ text });
    return result.success ? result.data.text : result.error.issues[0]!.message;
  };

  it('trims, and keeps line breaks inside', () => {
    expect(field('  one\n\ntwo \n')).toBe('one\n\ntwo');
  });

  it('refuses an empty or a too long one', () => {
    expect(field(' \n ')).toBe('required');
    expect(field('x'.repeat(MAX_COMMENT_TEXT))).toHaveLength(MAX_COMMENT_TEXT);
    expect(field('x'.repeat(MAX_COMMENT_TEXT + 1))).toBe('tooLong');
  });

  it('takes ten people, not eleven; the same one twice counts once', () => {
    const people = (count: number) =>
      Array.from({ length: count }, (_, n) => mentionToken(id(n + 1))).join(' ');
    expect(field(people(MAX_COMMENT_MENTIONS))).toBe(people(MAX_COMMENT_MENTIONS));
    expect(field(`${people(MAX_COMMENT_MENTIONS)} ${mentionToken(MIA)}`)).toContain(MIA);
    expect(field(people(MAX_COMMENT_MENTIONS + 1))).toBe('too_many_mentions');
  });

  it('takes nothing but the text', () => {
    expect(commentRequestSchema.safeParse({ text: 'x', authorEmployeeId: MIA }).success).toBe(
      false,
    );
    expect(commentRequestSchema.safeParse({}).success).toBe(false);
  });
});

describe('joining moves', () => {
  const start = new Date('2027-01-04T09:00:00Z');
  const later = (minutes: number, ms = 0) => new Date(start.getTime() + minutes * 60_000 + ms);
  const last: LastTaskActivity = {
    kind: 'status',
    authorEmployeeId: EVA,
    fromStatus: 'todo',
    toStatus: 'in_progress',
    createdAt: start,
  };
  const move = { authorEmployeeId: EVA, from: 'in_progress', to: 'review', at: later(1) } as const;

  it('writes the first move, and one after a comment', () => {
    expect(joinMoves(null, move)).toBe('add');
    expect(joinMoves({ ...last, kind: 'comment', fromStatus: null, toStatus: null }, move)).toBe(
      'add',
    );
  });

  it('joins two moves of the same person within five minutes', () => {
    expect(joinMoves(last, move)).toBe('extend');
    expect(joinMoves(last, { ...move, at: later(JOIN_MOVES_MINUTES) })).toBe('extend');
    expect(joinMoves(last, { ...move, at: later(JOIN_MOVES_MINUTES, 1) })).toBe('add');
  });

  it('leaves nothing when it goes straight back, and a line when that takes longer', () => {
    expect(joinMoves(last, { ...move, to: 'todo' })).toBe('drop');
    expect(joinMoves(last, { ...move, to: 'todo', at: later(6) })).toBe('add');
  });

  it('never joins the moves of two people, or of people without an employee record', () => {
    expect(joinMoves(last, { ...move, authorEmployeeId: MIA })).toBe('add');
    expect(joinMoves(last, { ...move, authorEmployeeId: null })).toBe('add');
    expect(
      joinMoves({ ...last, authorEmployeeId: null }, { ...move, authorEmployeeId: null }),
    ).toBe('add');
  });

  it('does not join over a move that was not written down', () => {
    expect(joinMoves(last, { ...move, from: 'review', to: 'done' })).toBe('add');
  });
});
