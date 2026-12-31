import { initials } from '@/components/ui/tiles';
import { cn } from '@/utils/cn';
import { KIND_EVENT } from '../utils/kinds';
import { HOUR_PX, type Segment } from '../utils/time-grid';

/** Guests drawn on a block; one when it shares a week's column. */
const FACES = 3;

/** A timed event: a tinted block with a bar at its edge, the title, the time and, with room for it, the guests. */
export function EventBlock({
  segment,
  narrow,
  time,
  onOpen,
}: {
  segment: Segment;
  narrow: boolean;
  time: string;
  onOpen: () => void;
}) {
  const { item, start, end, lane, lanes } = segment;
  const height = Math.max(((end - start) / 60) * HOUR_PX - 2, 20);
  const guests = (item.event?.attendees ?? []).filter((guest) => guest.response !== 'declined');
  const faces = narrow ? 1 : FACES;
  const short = height < 40;
  const withGuests = guests.length > 0 && height >= 72;
  return (
    <div
      onClick={(event) => {
        event.stopPropagation();
        onOpen();
      }}
      className={cn(
        'event-tint absolute flex cursor-pointer flex-col overflow-hidden rounded-md pl-3 pr-1.5 hover:brightness-95',
        short ? 'justify-center' : 'py-1.5',
        KIND_EVENT[item.kind],
      )}
      style={{
        top: (start / 60) * HOUR_PX + 1,
        height,
        left: `calc(${(lane / lanes) * 100}% + 2px)`,
        width: `calc(${100 / lanes}% - 4px)`,
      }}
    >
      <span className="absolute inset-y-0 left-0 w-1 bg-[var(--event)]" />
      <p
        className={cn(
          'shrink-0 font-semibold',
          short ? 'text-xs' : 'text-sm leading-tight',
          height >= (withGuests ? 104 : 76) ? 'line-clamp-2' : 'truncate',
        )}
      >
        {item.title}
      </p>
      {!short && <p className="shrink-0 truncate text-xs leading-4 tabular-nums">{time}</p>}
      {withGuests && (
        <span className="mt-auto flex items-center gap-1">
          {guests.slice(0, faces).map(({ employee }) => (
            <span
              key={employee.id}
              className="grid size-6 shrink-0 place-items-center rounded-full bg-surface text-[0.625rem] font-semibold ring-1 ring-[var(--event)]"
            >
              {initials(employee.firstName, employee.lastName)}
            </span>
          ))}
          {guests.length > faces && (
            <span className="text-xs font-semibold">+{guests.length - faces}</span>
          )}
        </span>
      )}
    </div>
  );
}
