import { useEffect, useState } from 'react';
import type { Session } from '../../shared/types';

export function useSessions() {
  const [sessions, setSessions] = useState<Session[]>();

  useEffect(() => {
    // Listen first, so a change during the first request is not missed.
    const stopListening = window.radar?.onSessions(setSessions);
    window.radar?.getSessions().then((current) => {
      if (current) {
        setSessions(current);
      }
    });
    return stopListening;
  }, []);

  return sessions;
}
