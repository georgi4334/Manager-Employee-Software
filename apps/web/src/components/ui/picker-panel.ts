/** What the calendar and the clock of a `PickerInput` share. */
export interface PanelProps {
  value: string;
  onPick: (text: string) => void;
  onDone: () => void;
}

export const chip =
  'inline-flex min-h-11 items-center justify-center rounded-md px-3 text-sm font-medium hover:bg-surface-muted';
