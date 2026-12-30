import { create } from 'zustand';

/**
 * "Remind me when my day is done" (ADR 0009): kept in this browser only, so every open tab of InTime can watch it.
 * Holds the open record it belongs to and the moment; nothing reaches the server.
 */
export const REMINDER_STORAGE_KEY = 'intime.workdayReminder';

export interface WorkdayReminder {
  recordId: string;
  /** ISO instant the target is reached. */
  at: string;
  /** When the 8 hours are done on the workspace clock, `HH:MM`, for the texts. */
  time: string;
  /** Minutes before that moment the reminder goes off (0 = at the moment). */
  lead: number;
}

/** Choices offered besides a custom number; a custom lead is 1 to `MAX_LEAD` minutes. */
export const LEAD_CHOICES = [0, 10, 15, 30] as const;
export const MAX_LEAD = 240;
const LEAD_STORAGE_KEY = 'intime.workdayReminderLead';
const validLead = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= MAX_LEAD;

function readReminder(): WorkdayReminder | null {
  try {
    const raw = window.localStorage.getItem(REMINDER_STORAGE_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as Partial<WorkdayReminder>;
    if (
      typeof value.recordId === 'string' &&
      typeof value.at === 'string' &&
      Number.isFinite(Date.parse(value.at)) &&
      typeof value.time === 'string' &&
      /^\d{2}:\d{2}$/.test(value.time)
    ) {
      return {
        recordId: value.recordId,
        at: value.at,
        time: value.time,
        lead: validLead(value.lead) ? value.lead : 0,
      };
    }
  } catch {
    // unreadable or blocked storage: no reminder
  }
  return null;
}

function writeReminder(reminder: WorkdayReminder | null): void {
  try {
    if (reminder) window.localStorage.setItem(REMINDER_STORAGE_KEY, JSON.stringify(reminder));
    else window.localStorage.removeItem(REMINDER_STORAGE_KEY);
  } catch {
    // Storage can be blocked (private mode); the reminder then lasts while this tab is open.
  }
}

function readLead(): number {
  try {
    const value = Number(window.localStorage.getItem(LEAD_STORAGE_KEY) ?? 0);
    return validLead(value) ? value : 0;
  } catch {
    return 0;
  }
}

interface ReminderState {
  reminder: WorkdayReminder | null;
  /** How long before the end the next reminder goes off: the last choice, kept in this browser. */
  lead: number;
  setLead: (lead: number) => void;
  /** A reminder that has just gone off, shown until dismissed. */
  due: { time: string; lead: number } | null;
  arm: (reminder: WorkdayReminder) => void;
  cancel: () => void;
  fire: () => void;
  dismiss: () => void;
}

export const useReminderStore = create<ReminderState>((set, get) => ({
  reminder: readReminder(),
  lead: readLead(),
  setLead: (lead) => {
    if (!validLead(lead)) return;
    try {
      window.localStorage.setItem(LEAD_STORAGE_KEY, String(lead));
    } catch {
      // blocked storage: the choice lasts for this tab
    }
    set({ lead });
  },
  due: null,
  arm: (reminder) => {
    writeReminder(reminder);
    set({ reminder });
  },
  cancel: () => {
    writeReminder(null);
    set({ reminder: null });
  },
  fire: () => {
    const { reminder } = get();
    if (!reminder) return;
    writeReminder(null);
    set({ reminder: null, due: { time: reminder.time, lead: reminder.lead } });
  },
  dismiss: () => set({ due: null }),
}));

/** Reads the stored reminder again: another tab changed it, or tests reset storage between cases. */
export function reloadReminderState(): void {
  useReminderStore.setState({ reminder: readReminder(), lead: readLead() });
}
