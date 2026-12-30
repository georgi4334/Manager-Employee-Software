import { create } from 'zustand';

interface OwnUnreadState {
  /** How often this person marked something unread here. */
  marked: number;
  add: (change: 1 | -1) => void;
}

/** Marking something unread raises the unread count too; the bell and the toast must not take that for news. */
export const useOwnUnreadStore = create<OwnUnreadState>((set) => ({
  marked: 0,
  add: (change) => set((state) => ({ marked: state.marked + change })),
}));
