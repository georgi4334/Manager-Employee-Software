import type { Task } from '@intime/contracts';
import { Link } from 'react-router';
import { useTaskLink } from '../hooks/use-task-link';

/**
 * The title of a card. Its link covers the whole card, which needs `relative`; whatever else can be pressed there lies
 * above it with `relative z-10`. A card that can be dragged is picked up by it as well (`data-drag-through`).
 */
export function TaskTitle({ task }: { task: Task }) {
  const link = useTaskLink();
  return (
    <Link
      {...link(task.id)}
      aria-haspopup="dialog"
      draggable={false}
      data-drag-through
      className="block break-words text-base font-semibold leading-snug after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:outline-ring"
    >
      {task.title}
    </Link>
  );
}
