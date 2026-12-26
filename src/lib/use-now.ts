import { useSyncExternalStore } from 'react';
import { DEMO_MINUTE, DEMO_TODAY } from '@/data/demo-copy';
import { localIsoDate } from './trip-helpers';

/** The public demo's clock stands still at a wall-clock date and minute, the
 *  same in every time zone, so its invented trips keep their seasons and its
 *  pictures and tests do not move (ADR-018). Read from the env here, not from
 *  `build-mode.ts`, so the build folds it to a literal and drops the timer. */
const clockFrozen = import.meta.env.VITE_DEMO_BUILD === '1';

// One clock for the whole page, so the today view, the day list and the nav
// agree on what today is. Readers subscribe to the part they need as a
// primitive: `useSyncExternalStore` compares snapshots with `Object.is`, so the
// page re-renders when the date changes, and every minute only today's line
// and timeline do.
let isoDate = localIsoDate();
let minutes = minuteOfDay(new Date());
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | undefined;

function minuteOfDay(date: Date): number {
  return date.getHours() * 60 + date.getMinutes();
}

function refresh(): void {
  // A hidden tab catches up when it is shown again (`onVisibility`).
  if (document.visibilityState === 'hidden') return;
  const now = new Date();
  const nextDate = localIsoDate(now);
  const nextMinutes = minuteOfDay(now);
  if (nextDate === isoDate && nextMinutes === minutes) return;
  isoDate = nextDate;
  minutes = nextMinutes;
  for (const listener of listeners) listener();
}

function onVisibility(): void {
  refresh();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  if (timer === undefined) {
    timer = setInterval(refresh, 60_000);
    document.addEventListener('visibilitychange', onVisibility);
  }
  // The module may have loaded minutes before this page mounted.
  setTimeout(refresh, 0);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && timer !== undefined) {
      clearInterval(timer);
      timer = undefined;
      document.removeEventListener('visibilitychange', onVisibility);
    }
  };
}

/** The demo's clock never ticks, so nothing subscribes to a timer. */
const stillClock = (): (() => void) => () => undefined;
const todaySnapshot = (): string => (clockFrozen ? DEMO_TODAY : isoDate);
const minuteSnapshot = (): number => (clockFrozen ? DEMO_MINUTE : minutes);

/** Today as an ISO date on the device, refreshed every minute and whenever the
 *  page comes back into view, so a phone left on the page overnight wakes up on
 *  the new day. */
export function useToday(): string {
  return useSyncExternalStore(clockFrozen ? stillClock : subscribe, todaySnapshot, todaySnapshot);
}

/** Minutes past midnight on the device's clock. */
export function useMinutes(): number {
  return useSyncExternalStore(clockFrozen ? stillClock : subscribe, minuteSnapshot, minuteSnapshot);
}
