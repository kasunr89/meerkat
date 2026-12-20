import type { Session } from '../../shared/types';

// Scans again and again, and reports the list when it differs from last time.
export function watchSessions(
  find: () => Promise<Session[]>,
  onChange: (sessions: Session[]) => void,
  intervalMs: number,
): { current(): Session[] | undefined; stop(): void } {
  let sessions: Session[] | undefined;
  let timer: NodeJS.Timeout | undefined;
  let stopped = false;

  async function scan() {
    try {
      const found = await find();
      if (!stopped && JSON.stringify(found) !== JSON.stringify(sessions)) {
        sessions = found;
        onChange(found);
      }
    } catch (error) {
      console.error('Could not list sessions:', error);
    }
    // The next scan is booked only after this one ends, so they never overlap.
    if (!stopped) {
      timer = setTimeout(scan, intervalMs);
    }
  }
  void scan();

  return {
    current: () => sessions,
    stop: () => {
      stopped = true;
      clearTimeout(timer);
    },
  };
}
