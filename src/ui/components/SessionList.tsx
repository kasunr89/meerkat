import type { Session } from '../../shared/types';
import { useNow } from '../hooks/useNow';
import { SessionRow } from './SessionRow';

export function SessionList({ sessions }: { sessions: Session[] | undefined }) {
	const now = useNow();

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
