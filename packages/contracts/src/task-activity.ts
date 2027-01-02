import { z } from 'zod';
import { TASK_STATUSES, type TaskStatus } from './tasks.js';

/** Comments on a task and its moves from status to status (docs/adr/0053-comments-on-tasks.md). */
export const TASK_ACTIVITY_KINDS = ['comment', 'status'] as const;
export type TaskActivityKind = (typeof TASK_ACTIVITY_KINDS)[number];

export const MAX_COMMENT_TEXT = 2000;
export const MAX_COMMENT_MENTIONS = 10;
export const TASK_ACTIVITY_PAGE = 20;
/** Moves of one person this close together count as one. */
export const JOIN_MOVES_MINUTES = 5;

// ----- mentions ------------------------------------------------------------------------------------

const MENTION = /@\[([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\]/gi;

/** How a mention is stored inside a comment: the person, never the name. */
export const mentionToken = (employeeId: string): string => `@[${employeeId}]`;

/** The people a comment mentions, each once, in the order of the text. */
export const mentionedIds = (text: string): string[] => [
  ...new Set([...text.matchAll(MENTION)].map((match) => match[1]!.toLowerCase())),
];

export type CommentPart = { text: string } | { mention: string };

/** A comment as the plain text and the mentions it is made of. */
export function commentParts(text: string): CommentPart[] {
  const parts: CommentPart[] = [];
  let from = 0;
  for (const match of text.matchAll(MENTION)) {
    if (match.index > from) parts.push({ text: text.slice(from, match.index) });
    parts.push({ mention: match[1]!.toLowerCase() });
    from = match.index + match[0].length;
  }
  if (from < text.length) parts.push({ text: text.slice(from) });
  return parts;
}

// ----- moves ---------------------------------------------------------------------------------------

export interface LastTaskActivity {
  kind: TaskActivityKind;
  authorEmployeeId: string | null;
  fromStatus: TaskStatus | null;
  toStatus: TaskStatus | null;
  createdAt: Date;
}

export interface TaskMove {
  authorEmployeeId: string | null;
  from: TaskStatus;
  to: TaskStatus;
  at: Date;
}

/**
 * What a move does to the history whose newest entry is `last`: a new line, a change of that line's target, or nothing
 * left of it (moved straight back). People without an employee record cannot be told apart, so theirs are never joined.
 */
export function joinMoves(
  last: LastTaskActivity | null,
  move: TaskMove,
): 'add' | 'extend' | 'drop' {
  const goesOn =
    last?.kind === 'status' &&
    move.authorEmployeeId !== null &&
    last.authorEmployeeId === move.authorEmployeeId &&
    last.toStatus === move.from &&
    move.at.getTime() - last.createdAt.getTime() <= JOIN_MOVES_MINUTES * 60_000;
  if (!goesOn) return 'add';
  return last.fromStatus === move.to ? 'drop' : 'extend';
}

// ----- API -----------------------------------------------------------------------------------------

export const commentRequestSchema = z
  .object({
    text: z
      .string()
      .trim()
      .min(1, { error: 'required' })
      .max(MAX_COMMENT_TEXT, { error: 'tooLong' })
      .refine((text) => mentionedIds(text).length <= MAX_COMMENT_MENTIONS, {
        error: 'too_many_mentions',
      }),
  })
  .strict();
export type CommentRequest = z.infer<typeof commentRequestSchema>;

export const taskActivityQuerySchema = z.object({ before: z.uuid().optional() });
export type TaskActivityQuery = z.infer<typeof taskActivityQuerySchema>;

export const taskPersonSchema = z.object({
  id: z.uuid(),
  firstName: z.string(),
  lastName: z.string(),
});
export type TaskPerson = z.infer<typeof taskPersonSchema>;

export const taskCommentSchema = z.object({
  kind: z.literal('comment'),
  id: z.uuid(),
  author: taskPersonSchema.nullable(),
  createdAt: z.string(),
  editedAt: z.string().nullable(),
  /** With mentions as tokens; `mentions` has the names they have now. */
  text: z.string(),
  mentions: z.array(taskPersonSchema),
  canEdit: z.boolean(),
  canDelete: z.boolean(),
});
export type TaskComment = z.infer<typeof taskCommentSchema>;

export const taskMoveSchema = z.object({
  kind: z.literal('status'),
  id: z.uuid(),
  /** Nobody when the account had no employee record, or the person was erased. */
  author: taskPersonSchema.nullable(),
  createdAt: z.string(),
  fromStatus: z.enum(TASK_STATUSES),
  toStatus: z.enum(TASK_STATUSES),
});

export const taskActivitySchema = z.discriminatedUnion('kind', [taskCommentSchema, taskMoveSchema]);
export type TaskActivity = z.infer<typeof taskActivitySchema>;

export const taskActivityListSchema = z.object({
  /** Newest first. */
  items: z.array(taskActivitySchema),
  /** Pass as `before` to get earlier entries; null when there are none. */
  nextCursor: z.uuid().nullable(),
  /** Writing needs an active employee record. */
  canComment: z.boolean(),
});
export type TaskActivityList = z.infer<typeof taskActivityListSchema>;

/** Who can be mentioned on a task, by name. */
export const taskPeopleSchema = z.object({ items: z.array(taskPersonSchema) });
export type TaskPeople = z.infer<typeof taskPeopleSchema>;
