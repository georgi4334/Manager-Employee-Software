import { useEffect, useState } from 'react';

/** H:MM:SS since the timer started; ticks every second while shown. */
export function Elapsed({ startedAt, className }: { startedAt: string; className?: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const seconds = Math.max(0, Math.floor((now - new Date(startedAt).getTime()) / 1000));
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return (
    <time className={className} dateTime={`PT${h}H${m}M${s}S`}>
      {h}:{String(m).padStart(2, '0')}:{String(s).padStart(2, '0')}
    </time>
  );
}
