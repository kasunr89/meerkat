import { useEffect, useState } from 'react';
import type { Session, Status } from '../types';
import { age, projectName } from './format';

const LABELS: Record<Status, string> = {
  working: 'working',
  idle: 'idle',
  running: 'running',
};

function useSessions() {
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

// The current time, updated every second so the ages keep counting.
function useNow() {
  const [now, setNow] = useState(Date.now);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  return now;
}

function SessionList() {
  const sessions = useSessions();
  const now = useNow();

  if (!window.radar) {
    return <p className="note">Open this from the menu bar app to see sessions.</p>;
  }
  if (!sessions) {
    return <p className="note">Looking for sessions…</p>;
  }
  if (sessions.length === 0) {
    return <p className="note">No Claude Code sessions are running.</p>;
  }
  return (
    <ul>
      {sessions.map((session) => (
        <li key={session.pid} className={session.status}>
          <span className="dot" />
          <span className="project" title={session.cwd}>
            {projectName(session.cwd)}
          </span>
          <span className="status">{LABELS[session.status]}</span>
          <span className="age">{age(session.statusUpdatedAt, now)}</span>
          {session.name && <span className="name">{session.name}</span>}
        </li>
      ))}
    </ul>
  );
}

export default function App() {
  return (
    <main>
      <h1>Session Radar</h1>
      <SessionList />
    </main>
  );
}
