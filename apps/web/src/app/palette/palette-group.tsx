import { CornerDownLeft } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Crumbs } from '@/components/ui/path-link';
import { Highlight } from './highlight';
import type { PaletteGroup as Group, PaletteOption } from './palette-options';

/** One heading of the list with its options; the picked one is marked and says that Enter opens it. */
export function PaletteGroup({
  id,
  group: { group, items },
  query,
  current,
  optionId,
  onPoint,
  onChoose,
}: {
  id: string;
  group: Group;
  query: string;
  /** The position of the picked option in the whole list. */
  current: number;
  optionId: (index: number) => string;
  onPoint: (index: number) => void;
  onChoose: (option: PaletteOption) => void;
}) {
  const { t } = useTranslation('palette');
  return (
    <div role="group" aria-labelledby={id} className="pb-1">
      <div
        id={id}
        role="presentation"
        className="px-3 pb-1 pt-2 text-xs font-semibold text-muted-foreground"
      >
        {t(`groups.${group}`)}
      </div>
      {items.map(({ option, index }) => {
        const Icon = option.icon;
        const selected = index === current;
        return (
          <div
            key={option.id}
            id={optionId(index)}
            role="option"
            aria-selected={selected}
            onMouseMove={() => onPoint(index)}
            onClick={() => onChoose(option)}
            className="menu-item flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-3 py-2"
            data-active={selected ? 'true' : undefined}
          >
            <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span className="min-w-0 flex-1">
              {option.crumbs ? (
                <Crumbs parts={option.crumbs} className="font-medium" />
              ) : (
                <span className="block truncate font-medium">
                  <Highlight text={option.label} query={query} />
                </span>
              )}
              {option.detail && (
                <span className="block truncate text-xs text-muted-foreground">
                  {option.detail}
                </span>
              )}
            </span>
            <span className="sr-only">{t(`kinds.${group}`)}</span>
            {selected && (
              <CornerDownLeft
                className="size-4 shrink-0 text-muted-foreground"
                aria-hidden="true"
              />
            )}
          </div>
        );
      })}
    </div>
  );
}
