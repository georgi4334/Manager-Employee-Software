import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/button';

interface YearNavProps {
  year: number;
  onChange: (year: number) => void;
  label: string;
  previousLabel: string;
  nextLabel: string;
  className?: string;
}

/** The years the API accepts. */
export const FIRST_YEAR = 2000;
export const LAST_YEAR = 2100;

/** One year at a time: arrows at both ends, the year between them. */
export function YearNav({
  year,
  onChange,
  label,
  previousLabel,
  nextLabel,
  className,
}: YearNavProps) {
  return (
    <div
      className={cn('flex items-center rounded-lg border border-border', className)}
      role="group"
      aria-label={label}
    >
      <Button
        variant="ghost"
        size="icon"
        aria-label={previousLabel}
        disabled={year <= FIRST_YEAR}
        onClick={() => onChange(year - 1)}
      >
        <ChevronLeft className="size-5" aria-hidden="true" />
      </Button>
      <span className="min-w-12 text-center text-sm font-semibold tabular-nums" aria-live="polite">
        {year}
      </span>
      <Button
        variant="ghost"
        size="icon"
        aria-label={nextLabel}
        disabled={year >= LAST_YEAR}
        onClick={() => onChange(year + 1)}
      >
        <ChevronRight className="size-5" aria-hidden="true" />
      </Button>
    </div>
  );
}
