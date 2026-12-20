import { useNow } from '../hooks/useNow';
import { useSessions } from '../hooks/useSessions';
import { SessionRow } from './SessionRow';

export function SessionList() {
  const sessions = useSessions();
  const now = useNow();

  if (!window.meerkat) {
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
        <SessionRow key={session.pid} session={session} now={now} />
      ))}
    </ul>
  );
}
