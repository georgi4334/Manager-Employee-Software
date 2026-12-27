import { TASK_STATUSES, type Task, type TaskStatus } from '@intime/contracts';
import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { cn } from '@/shared/lib/cn';
import { useFlipMotion } from '@/shared/lib/flip-motion';
import { useDrag } from '@/shared/lib/use-drag';
import { Alert } from '@/shared/ui/alert';
import { useMoveTask } from './hooks';
import { TaskCard } from './TaskCard';
import { useTaskErrors } from './use-task-errors';

const COLUMN_DOT: Record<TaskStatus, string> = {
  todo: 'bg-muted-foreground',
  in_progress: 'bg-info',
  review: 'bg-warning',
  done: 'bg-success',
};

/**
 * The board: one column per status. With a mouse a card the user may move (`canMove`) can be dragged to another column,
 * where it takes the place the automatic order gives it while the others make room; dropping sends the same request as
 * the card's status select, which stays for keyboard, touch and screen readers (docs/adr/0014-tasks.md). While saving,
 * the card already sits in its new column; on an error it slides back.
 */
export function Board({ items }: { items: readonly Task[] }) {
  const { t } = useTranslation('tasks');
  const errors = useTaskErrors();
  const move = useMoveTask();
  const frame = useRef<HTMLDivElement>(null);
  /** The column a dragged card is held over. */
  const [held, setHeld] = useState<{ id: string; status: TaskStatus } | null>(null);
  /** Cards whose move is being saved. */
  const [moving, setMoving] = useState<Readonly<Record<string, TaskStatus>>>({});
  const [said, setSaid] = useState('');

  const savedStatus = (task: Task) => moving[task.id] ?? task.status;
  const statusOf = (task: Task) => (held?.id === task.id ? held.status : savedStatus(task));
  const columns = TASK_STATUSES.map((status) => ({
    status,
    tasks: items.filter((task) => statusOf(task) === status),
  }));
  const capture = useFlipMotion(
    frame,
    columns.map((column) => column.tasks.map((task) => task.id).join()).join('|'),
  );

  const save = async (task: Task, status: TaskStatus) => {
    setMoving((all) => ({ ...all, [task.id]: status }));
    const settled = () =>
      setMoving((all) => Object.fromEntries(Object.entries(all).filter(([id]) => id !== task.id)));
    try {
      await move.mutateAsync({ id: task.id, status });
      setSaid(t('board.moved', { key: task.key, status: t(`status.${status}`) }));
      settled();
    } catch {
      // refused: measured in its new column, it slides back; the error shows above the board
      capture(null);
      flushSync(settled);
    }
  };

  const { dragging, press } = useDrag<TaskStatus>({
    place: (id) => frame.current?.querySelector(`[data-flip="${id}"]`) ?? null,
    onStart: () => undefined,
    locate: ({ x, y }) => {
      for (const el of frame.current?.querySelectorAll<HTMLElement>('[data-column]') ?? []) {
        const box = el.getBoundingClientRect();
        if (x >= box.left && x < box.right && y >= box.top && y < box.bottom)
          return el.dataset.column as TaskStatus;
      }
      return null;
    },
    preview: (status, id) => {
      const task = items.find((item) => item.id === id);
      if (!task || statusOf(task) === status) return;
      capture(null, { skip: id });
      setHeld({ id, status });
    },
    onDrop: (id) => {
      const task = items.find((item) => item.id === id);
      setHeld(null);
      if (task && held && savedStatus(task) !== held.status) void save(task, held.status);
    },
    onCancel: (id) => {
      capture(null, { skip: id });
      setHeld(null);
    },
  });

  return (
    <div className="space-y-3">
      <p className="hidden text-sm text-muted-foreground md:block">{t('board.hint')}</p>
      {move.isError && <Alert tone="danger">{errors.apiError(move.error)}</Alert>}
      <p className="sr-only" role="status" aria-live="polite">
        {said}
      </p>
      <div ref={frame} className="relative grid items-start gap-4 md:grid-cols-2 xl:grid-cols-4">
        {columns.map(({ status: s, tasks }) => (
          <section
            key={s}
            aria-labelledby={`board-${s}`}
            data-column={s}
            data-flip-layer
            className={cn(
              'relative space-y-3 rounded-2xl glass p-3 transition-[outline-color] duration-200',
              'outline-2 outline-offset-2 outline-dashed',
              dragging && held?.status === s ? 'outline-primary/60' : 'outline-transparent',
            )}
          >
            <h2 id={`board-${s}`} className="flex items-center gap-2 px-1 text-sm font-semibold">
              <span aria-hidden="true" className={`size-2.5 rounded-full ${COLUMN_DOT[s]}`} />
              {t(`status.${s}`)} ({tasks.length})
            </h2>
            <ul className="space-y-3" aria-labelledby={`board-${s}`}>
              {tasks.map((task) => (
                <TaskCard
                  key={task.id}
                  task={{ ...task, status: s }}
                  variant="board"
                  drag={{
                    dragging: dragging === task.id,
                    onPress: (event) => press(event, task.id, event.currentTarget),
                  }}
                />
              ))}
            </ul>
            {tasks.length === 0 && (
              <p className="rounded-xl border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
                {t('board.empty')}
              </p>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}
