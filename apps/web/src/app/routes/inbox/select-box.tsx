import { useRef, useEffect } from 'react';
import { useTranslation } from 'react-i18next';

export function SelectBox({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: () => void;
}) {
  return (
    <label className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-lg">
      <input
        type="checkbox"
        aria-label={label}
        checked={checked}
        onChange={onChange}
        className="size-5 cursor-pointer accent-[var(--primary)]"
      />
    </label>
  );
}

/** Ticks every row of a section at once; partly ticked shows as mixed. Lined up with the rows' own boxes. */
export function SelectAllBox({
  label,
  ticked,
  total,
  onToggle,
}: {
  label: string;
  ticked: number;
  total: number;
  onToggle: () => void;
}) {
  const { t } = useTranslation('inbox');
  const ref = useRef<HTMLInputElement>(null);
  const some = ticked > 0 && ticked < total;
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = some;
  }, [some]);
  return (
    <div className="flex flex-wrap items-center gap-x-3 border-b border-border px-3.5 py-1 sm:px-4">
      <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-medium">
        <span className="grid size-11 shrink-0 place-items-center">
          <input
            ref={ref}
            type="checkbox"
            aria-label={label}
            checked={total > 0 && ticked === total}
            onChange={onToggle}
            className="size-5 cursor-pointer accent-[var(--primary)]"
          />
        </span>
        {t('selectAll.text')}
      </label>
      {ticked > 0 && (
        <span className="text-sm text-muted-foreground">
          {t('selectAll.some', { count: ticked, total })}
        </span>
      )}
    </div>
  );
}
