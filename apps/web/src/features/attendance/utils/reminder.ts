/** Whether this browser can show system notifications at all. */
export const canNotify = () => typeof Notification !== 'undefined';

/** Asks once, from the click that sets the reminder; a refusal or no support leaves the in-app reminder. */
export async function askToNotify(): Promise<void> {
  if (!canNotify() || Notification.permission !== 'default') return;
  try {
    await Notification.requestPermission();
  } catch {
    // older browsers only take a callback; the in-app reminder still works
  }
}

/** `HH:MM` minus whole minutes on the workspace clock (the reminder's own time on the card). */
export function earlier(time: string, minutes: number): string {
  const [h = 0, m = 0] = time.split(':').map(Number);
  const total = (((h * 60 + m - minutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}
