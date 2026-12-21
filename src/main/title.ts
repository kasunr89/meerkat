import type { Session } from '../shared/types';

export function trayTitle(sessions: Session[], connected: boolean): string {
	const count = sessions.filter((session) => session.status === 'needs-you').length;

	if (!connected || count === 0) {
		return '';
	}

	return count === 1 ? '1 needs you' : `${count} need you`;
}
