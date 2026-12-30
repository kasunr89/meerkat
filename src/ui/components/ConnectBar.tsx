import { useState } from 'react';
import type { Connection } from '../../shared/types';

export function ConnectBar({ connection, onChange }: { connection: Connection; onChange: (connection: Connection) => void }) {
	const [confirming, setConfirming] = useState(false);
	const [busy, setBusy] = useState(false);

	async function change(action: () => Promise<Connection>) {
		setBusy(true);
		setConfirming(false);
		onChange(await action());
		setBusy(false);
	}

	let controls;

	if (connection.connected) {
		controls = (
			<>
				<span>Connected to Claude Code</span>
				<button disabled={busy} onClick={() => change(window.meerkat!.disconnect)}>
					Disconnect
				</button>
			</>
		);
	} else if (confirming) {
		controls = (
			<>
				<p>Install the Meerkat plugin in Claude Code?</p>
				<div className="buttons">
					<button disabled={busy} onClick={() => change(window.meerkat!.connect)}>Install</button>
					<button disabled={busy} onClick={() => setConfirming(false)}>Cancel</button>
				</div>
			</>
		);
	} else {
		controls = (
			<>
				<h2>Connect to Claude Code</h2>
				<p>
					Meerkat needs a small plugin to see what your sessions are doing. It only reports session activity, and your
					Claude settings are never edited.
				</p>
				<button disabled={busy} onClick={() => setConfirming(true)}>
					{busy ? 'Working…' : 'Connect'}
				</button>
			</>
		);
	}

	return (
		<div className={connection.connected ? 'connection' : 'connection panel'}>
			{controls}
			{connection.error && <p className="error">{connection.error}</p>}
		</div>
	);
}
