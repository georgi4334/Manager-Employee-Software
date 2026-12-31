import type { Task } from '@intime/contracts';

/** What most tasks do without; each opens with its button. */
export type TaskExtra = 'description' | 'milestone' | 'estimate' | 'type' | 'status';

/** The optional fields that are open from the start: none for a new task. */
export const usedExtras = (task?: Task): TaskExtra[] =>
  task
    ? [
        ...(task.description ? (['description'] as const) : []),
        ...(task.milestone ? (['milestone'] as const) : []),
        ...(task.estimateHours !== null ? (['estimate'] as const) : []),
        'type',
        'status',
      ]
    : [];
