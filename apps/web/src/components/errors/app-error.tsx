import { CrashMessage } from './crash-message';

/** The last resort: the whole app failed, so there is no menu around the message. */
export function AppError() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-background p-4 text-foreground">
      <CrashMessage />
    </main>
  );
}
