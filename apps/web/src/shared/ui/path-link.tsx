import { ArrowRight, ChevronRight } from 'lucide-react';
import { Fragment } from 'react';
import { Link } from 'react-router';
import { cn } from '@/shared/lib/cn';

/**
 * A "Page › Section" path (ADR 0033): earlier parts muted, the last one emphasised, chevrons between them. Screen
 * readers get the path as one text ("Open Leave › Approvals", with the optional `lead`), the same as a native option
 * reads; the drawn parts are hidden from them, so no separator or space can get lost between elements.
 */
export function Crumbs({
  parts,
  lead,
  className,
}: {
  parts: readonly string[];
  lead?: string;
  className?: string;
}) {
  const spoken = parts.join(' › ');
  return (
    <span className={cn('inline-flex min-w-0 items-center', className)}>
      <span className="sr-only">{lead ? `${lead} ${spoken}` : spoken}</span>
      <span aria-hidden="true" className="inline-flex min-w-0 flex-wrap items-center gap-x-1">
        {parts.map((part, index) => {
          const last = index === parts.length - 1;
          return (
            <Fragment key={`${index}-${part}`}>
              {index > 0 && <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" />}
              <span
                className={cn(
                  'min-w-0 break-words',
                  last ? 'font-semibold text-foreground' : 'text-muted-foreground',
                )}
              >
                {part}
              </span>
            </Fragment>
          );
        })}
      </span>
    </span>
  );
}

/**
 * The way forward to a page or a section of it: the twin of `BackLink` (same glass pill), with the path inside and an
 * arrow at the end. `lead` ("Open") is read out before the path but not shown.
 */
export function PathLink({
  to,
  lead,
  parts,
  className,
}: {
  to: string;
  lead: string;
  parts: readonly string[];
  className?: string;
}) {
  return (
    <Link
      to={to}
      className={cn(
        'group inline-flex min-h-11 max-w-full items-center gap-2 rounded-full glass py-1 pl-4 pr-1 text-sm transition-[background-color,border-color,transform] duration-200 ease-[var(--ease-standard)] hover:border-primary/40 hover:bg-accent active:scale-[0.97]',
        className,
      )}
    >
      <Crumbs parts={parts} lead={lead} />
      <span
        aria-hidden="true"
        className="grid size-8 shrink-0 place-items-center rounded-full bg-accent text-accent-foreground transition-transform duration-200 ease-[var(--ease-standard)] group-hover:translate-x-0.5"
      >
        <ArrowRight className="size-4" />
      </span>
    </Link>
  );
}
