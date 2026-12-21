import { ApprovalList } from './components/ApprovalList';
import { ConnectBar } from './components/ConnectBar';
import { SessionList } from './components/SessionList';
import { useConnection } from './hooks/useConnection';
import { useSessions } from './hooks/useSessions';

function dotStatus(sessions: ReturnType<typeof useSessions>) {
	if (sessions?.some((s) => s.status === 'needs-you')) {
		return 'needs-you';
	}

	return sessions?.some((s) => s.status === 'working') ? 'working' : 'idle';
}

export default function App() {
	const [connection, setConnection] = useConnection();
	const sessions = useSessions();
	const connected = connection?.connected === true;

	return (
		<main>
			<header>
				<span className={`dot ${connected ? dotStatus(sessions) : ''}`} />
				<h1>Meerkat</h1>
				{connected && sessions && sessions.length > 0 && <span className="count">{sessions.length}</span>}
			</header>
			{!window.meerkat && <p className="note">Open this from the menu bar app to see sessions.</p>}
			{connection && !connected && <ConnectBar connection={connection} onChange={setConnection} />}
			{connection && connected && (
				<>
					<ApprovalList />
					<SessionList sessions={sessions} />
					<ConnectBar connection={connection} onChange={setConnection} />
				</>
			)}
		</main>
	);
}
