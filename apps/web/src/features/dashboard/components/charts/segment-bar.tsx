import { cn } from '@/utils/cn';
import { SLOT_BG } from './colors';

export interface Segment {
  key: string;
  value: number;
  slot: number;
  /** Name and value for the hover title. */
  title: string;
}

/**
 * One whole split into parts (`thin`: 8px beside its figures; `tall`: 28px standing alone). Parts at zero draw nothing;
 * touching parts are separated by a 2px gap. Pair it with a `Legend`.
 */
export function SegmentBar({
  segments,
  size = 'thin',
}: {
  segments: Segment[];
  size?: 'thin' | 'tall';
}) {
  const shown = segments.filter((s) => s.value > 0);
  const total = shown.reduce((sum, s) => sum + s.value, 0);
  return (
    <div
      aria-hidden="true"
      className={cn(
        'flex w-full gap-[2px]',
        size === 'thin' ? 'h-2 overflow-hidden rounded-full' : 'h-7',
        total === 0 && 'rounded-full bg-surface-muted',
      )}
    >
      {shown.map((s) => (
        <span
          key={s.key}
          title={s.title}
          className={cn(
            'motion-grow-x block h-full min-w-[3px]',
            SLOT_BG[s.slot],
            size === 'tall' && 'rounded-[4px]',
          )}
          style={{ flexGrow: s.value, flexBasis: 0 }}
        />
      ))}
    </div>
  );
}
