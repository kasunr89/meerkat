import { useEffect, useState } from 'react';
import type { Connection } from '../../shared/types';

export function useConnection() {
	const [connection, setConnection] = useState<Connection>();

	useEffect(() => {
		const refresh = () => window.meerkat?.getConnection().then(setConnection);

		refresh();
		// The plugin can be removed from Claude Code while the window is hidden.
		window.addEventListener('focus', refresh);

		return () => window.removeEventListener('focus', refresh);
	}, []);

	return [connection, setConnection] as const;
}
