import { X } from 'lucide-react';

/** Something that was picked: a tap takes it away again. */
export function RemovablePill({
  text,
  label,
  onRemove,
}: {
  text: string;
  /** What the tap does, with the text in it: "Remove React". */
  label: string;
  onRemove: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onRemove}
      className="flex min-h-11 min-w-0 max-w-full items-center gap-2 rounded-full bg-accent px-4 text-left text-sm font-semibold text-accent-foreground"
    >
      <span className="min-w-0 break-words">{text}</span>
      <X className="size-4 shrink-0" aria-hidden="true" />
    </button>
  );
}
