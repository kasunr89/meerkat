import type { Session } from '../../shared/types';

// Scans again and again, and reports the list when it differs from last time.
export function watchSessions(
  find: () => Promise<Session[]>,
  onChange: (sessions: Session[]) => void,
  intervalMs: number,
): { current(): Session[] | undefined; refresh(): void; stop(): void } {
  let sessions: Session[] | undefined;
  let timer: NodeJS.Timeout | undefined;
  let stopped = false;
  let scanning = false;
  // Set when a refresh arrives during a scan, which may already be out of date.
  let again = false;

  async function scan() {
    clearTimeout(timer);
    scanning = true;
    try {
      const found = await find();
      if (!stopped && JSON.stringify(found) !== JSON.stringify(sessions)) {
        sessions = found;
        onChange(found);
      }
    } catch (error) {
      console.error('Could not list sessions:', error);
    }
    scanning = false;
    // The next scan is booked only after this one ends, so they never overlap.
    if (!stopped) {
      timer = setTimeout(scan, again ? 0 : intervalMs);
      again = false;
    }
  }
  void scan();

  return {
    current: () => sessions,
    refresh: () => {
      if (scanning) {
        again = true;
      } else if (!stopped) {
        void scan();
      }
    },
    stop: () => {
      stopped = true;
      clearTimeout(timer);
    },
  };
}
