import { useEffect, useState } from 'react';
import type { Session } from '../../shared/types';

export function useSessions() {
	const [sessions, setSessions] = useState<Session[]>();

	useEffect(() => {
		const stopListening = window.meerkat?.onSessions(setSessions);

		window.meerkat?.getSessions().then((current) => {
			if (current) {
				setSessions(current);
			}
		});

		return stopListening;
	}, []);

	return sessions;
}
