import { TASK_STATUSES, type Task, type TaskStatus } from '@intime/contracts';
import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { useDrag } from '@/hooks/use-drag';
import { useFlipMotion } from '@/hooks/use-flip-motion';
import { cn } from '@/utils/cn';
import { useMoveTask } from '../api/update-task';
import { useTaskErrors } from '../hooks/use-task-errors';
import { STAGE } from '../utils/stages';
import { BoardCard } from './board-card';

/**
 * The board: one column per status. With a mouse a card the user may move (`canMove`) can be dragged to another column,
 * where it takes the place the automatic order gives it while the others make room; dropping sends the same request as
 * the card's status select, which stays for keyboard, touch and screen readers (docs/adr/0014-tasks.md). While saving,
 * the card already sits in its new column; on an error it slides back. Let go outside the board, it stays where it was.
 */
export function Board({
  items,
  onEdit,
  onDelete,
}: {
  items: readonly Task[];
  onEdit: (task: Task) => void;
  onDelete: (task: Task) => void;
}) {
  const { t } = useTranslation('tasks');
  const errors = useTaskErrors();
  const move = useMoveTask();
  const frame = useRef<HTMLDivElement>(null);
  /** The column a dragged card is held over. */
  const [held, setHeld] = useState<{ id: string; status: TaskStatus } | null>(null);
  /** Cards whose move is being saved. */
  const [moving, setMoving] = useState<Readonly<Record<string, TaskStatus>>>({});
  /** The same for `save`: where each of them should end up, also when it is moved again meanwhile. */
  const wanted = useRef(new Map<string, TaskStatus>());
  const [error, setError] = useState<unknown>(null);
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
    setError(null);
    const saving = wanted.current.has(task.id);
    wanted.current.set(task.id, status);
    // one request at a time per card, so the last move is also the last one the server gets
    if (saving) return;
    const settled = () =>
      setMoving((all) => Object.fromEntries(Object.entries(all).filter(([id]) => id !== task.id)));
    for (;;) {
      const next = wanted.current.get(task.id)!;
      let refused: unknown = null;
      try {
        await move.mutateAsync({ id: task.id, status: next });
      } catch (reason) {
        refused = reason;
      }
      if (wanted.current.get(task.id) !== next) continue;
      wanted.current.delete(task.id);
      if (refused === null) {
        setSaid(t('board.moved', { key: task.key, status: t(`status.${next}`) }));
        settled();
      } else {
        // measured in its new column, it slides back
        capture(null);
        flushSync(() => {
          setError(refused);
          settled();
        });
      }
      return;
    }
  };

  const { dragging, press } = useDrag<TaskStatus>({
    place: (id) => frame.current?.querySelector(`[data-flip="${id}"]`) ?? null,
    onStart: () => undefined,
    locate: ({ x, y }, id) => {
      for (const el of frame.current?.querySelectorAll<HTMLElement>('[data-column]') ?? []) {
        const box = el.getBoundingClientRect();
        if (x >= box.left && x < box.right && y >= box.top && y < box.bottom)
          return el.dataset.column as TaskStatus;
      }
      // between two columns the card stays where it is held; outside the board it goes home
      const board = frame.current?.getBoundingClientRect();
      const inside =
        board && x >= board.left && x < board.right && y >= board.top && y < board.bottom;
      const task = items.find((item) => item.id === id);
      return inside || !task ? null : savedStatus(task);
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
      {error !== null && <Alert tone="danger">{errors.apiError(error)}</Alert>}
      <p className="sr-only" role="status" aria-live="polite">
        {said}
      </p>
      <div
        ref={frame}
        className="relative grid grid-cols-1 items-start gap-4 md:grid-cols-2 xl:grid-cols-4"
      >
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
              <span aria-hidden="true" className={`size-2.5 rounded-full ${STAGE[s].bar}`} />
              {t(`status.${s}`)} ({tasks.length})
            </h2>
            <ul className="space-y-3" aria-labelledby={`board-${s}`}>
              {tasks.map((task) => (
                <BoardCard
                  key={task.id}
                  task={{ ...task, status: s }}
                  onEdit={() => onEdit(task)}
                  onDelete={() => onDelete(task)}
                  drag={{
                    dragging: dragging === task.id,
                    saving: task.id in moving,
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
