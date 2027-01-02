import type { Task } from '@intime/contracts';
import { useState } from 'react';

/** What the dialogs of the task page show. A task stays in its dialog while that closes. */
export function useTaskDialogs() {
  // The stamp gives every opening a fresh form.
  const [form, setForm] = useState<{ open: boolean; task?: Task; stamp: number }>({
    open: false,
    stamp: 0,
  });
  const [deleting, setDeleting] = useState<{ open: boolean; task?: Task }>({ open: false });
  const [toast, setToast] = useState<{ text: string; stamp: number } | null>(null);
  /** Comments that were typed and not sent, by task, until the person leaves the page. */
  const [drafts, setDrafts] = useState<Readonly<Record<string, string>>>({});
  return {
    form,
    showForm: (task?: Task) => setForm({ open: true, task, stamp: Date.now() }),
    closeForm: () => setForm((current) => ({ ...current, open: false })),
    deleting,
    askDelete: (task: Task) => setDeleting({ open: true, task }),
    closeDelete: () => setDeleting((current) => ({ ...current, open: false })),
    toast,
    say: (text: string) => setToast({ text, stamp: Date.now() }),
    closeToast: () => setToast(null),
    draftOf: (taskId: string | null) => (taskId ? (drafts[taskId] ?? '') : ''),
    setDraft: (taskId: string, text: string) =>
      setDrafts((current) => ({ ...current, [taskId]: text })),
    /** It was sent. What was typed since then stays. */
    clearDraft: (taskId: string, sent: string) =>
      setDrafts((current) => (current[taskId] === sent ? { ...current, [taskId]: '' } : current)),
  };
}
