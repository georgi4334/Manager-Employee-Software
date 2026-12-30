const KEY = 'intime.reloadedAt';
const PAUSE_MS = 60_000;

export function reloadPage(): void {
  window.location.reload();
}

/** Whether the page may reload itself: online, and not again within a minute, so it can never go round in circles. */
export function mayReloadItself(now = Date.now()): boolean {
  if (!navigator.onLine) return false;
  try {
    return now - Number(window.sessionStorage.getItem(KEY) ?? 0) > PAUSE_MS;
  } catch {
    return false; // without storage nothing would stop a loop
  }
}

export function reloadItself(now = Date.now()): void {
  window.sessionStorage.setItem(KEY, String(now));
  reloadPage();
}
