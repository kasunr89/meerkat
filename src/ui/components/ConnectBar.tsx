import { useEffect, useState } from 'react';
import type { Connection } from '../../shared/types';

export function ConnectBar() {
  const [connection, setConnection] = useState<Connection>();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    window.meerkat?.getConnection().then(setConnection);
  }, []);

  if (!connection) {
    return null;
  }

  async function change(action: () => Promise<Connection>) {
    setBusy(true);
    setConfirming(false);
    setConnection(await action());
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
        <span>Install the Meerkat plugin in Claude Code?</span>
        <button onClick={() => change(window.meerkat!.connect)}>Install</button>
        <button onClick={() => setConfirming(false)}>Cancel</button>
      </>
    );
  } else {
    controls = (
      <>
        <span>Connect to see which sessions need you</span>
        <button disabled={busy} onClick={() => setConfirming(true)}>
          {busy ? 'Working…' : 'Connect'}
        </button>
      </>
    );
  }

  return (
    <div className="connection">
      {controls}
      {connection.error && <p className="error">{connection.error}</p>}
    </div>
  );
}
