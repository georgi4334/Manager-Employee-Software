import { Check } from 'lucide-react';
import { cn } from '@/shared/lib/cn';

/** A checkbox as a row of the filter menu: the colour dot of the layer, its name and a tick box at the end. */
export function LayerToggle({
  checked,
  onChange,
  label,
  dot,
  className,
}: {
  checked: boolean;
  onChange: () => void;
  label: string;
  dot?: string;
  className?: string;
}) {
  return (
    <label
      className={cn(
        'menu-item relative cursor-pointer has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ring',
        className,
      )}
    >
      <input type="checkbox" className="peer sr-only" checked={checked} onChange={onChange} />
      {dot && <span className={cn('size-2.5 shrink-0 rounded-full', dot)} aria-hidden="true" />}
      <span className="min-w-0 flex-1">{label}</span>
      <span
        aria-hidden="true"
        className={cn(
          'grid size-5 shrink-0 place-items-center rounded border',
          checked ? 'border-primary bg-primary text-primary-foreground' : 'border-muted-foreground',
        )}
      >
        {checked && <Check className="size-3.5" />}
      </span>
    </label>
  );
}
